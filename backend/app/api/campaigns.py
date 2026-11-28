import secrets
import string
import uuid

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import desc, func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth.dependencies import get_current_user, is_campaign_member
from app.database import get_db
from app.engine.dice import roll_expression
from app.models.campaign import Campaign, CampaignMember, DiceRoll
from app.models.character import Character
from app.models.user import User
from app.schemas.campaign import (
    CampaignCharacterSummary,
    CampaignCreateRequest,
    CampaignDetail,
    CampaignJoinRequest,
    CampaignMemberPublic,
    CampaignPublic,
    DiceRollPublic,
    RollRequest,
)
from app.ws.manager import ws_manager

router = APIRouter(prefix="/api/campaigns", tags=["campaigns"])


def _generate_invite_code() -> str:
    alphabet = string.ascii_uppercase + string.digits
    code = "".join(secrets.choice(alphabet) for _ in range(6))
    return f"MESA-{code}"


def _format_classes_summary(sheet_data: dict) -> str:
    classes = sheet_data.get("classes") or []
    if not classes:
        return "Sem classe"
    parts = []
    for c in classes:
        name = (c.get("class_name") or c.get("class_slug") or "Classe").split("-")[0].capitalize()
        parts.append(f"{name} {c.get('level', 1)}")
    return " / ".join(parts)


async def _build_campaign_public(db: AsyncSession, campaign: Campaign, current_user: User) -> CampaignPublic:
    dm_user = await db.get(User, campaign.dm_user_id)
    member_count = (
        await db.execute(select(func.count()).select_from(CampaignMember).where(CampaignMember.campaign_id == campaign.id))
    ).scalar_one()
    return CampaignPublic(
        id=campaign.id,
        name=campaign.name,
        description=campaign.description,
        invite_code=campaign.invite_code,
        dm_user_id=campaign.dm_user_id,
        dm_username=dm_user.username if dm_user else "Mestre",
        is_dm=(campaign.dm_user_id == current_user.id),
        member_count=member_count,
        created_at=campaign.created_at,
    )


@router.get("", response_model=list[CampaignPublic])
async def list_campaigns(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> list[CampaignPublic]:
    stmt = (
        select(Campaign)
        .outerjoin(CampaignMember, CampaignMember.campaign_id == Campaign.id)
        .where(or_(Campaign.dm_user_id == current_user.id, CampaignMember.user_id == current_user.id))
        .distinct()
        .order_by(desc(Campaign.created_at))
    )
    campaigns = (await db.execute(stmt)).scalars().all()
    return [await _build_campaign_public(db, c, current_user) for c in campaigns]


@router.post("", response_model=CampaignPublic, status_code=status.HTTP_201_CREATED)
async def create_campaign(
    payload: CampaignCreateRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> CampaignPublic:
    invite_code = _generate_invite_code()
    campaign = Campaign(
        name=payload.name.strip(),
        description=payload.description.strip(),
        invite_code=invite_code,
        dm_user_id=current_user.id,
    )
    db.add(campaign)
    await db.flush()
    db.add(CampaignMember(campaign_id=campaign.id, user_id=current_user.id))
    await db.commit()
    await db.refresh(campaign)
    return await _build_campaign_public(db, campaign, current_user)


@router.post("/join", response_model=CampaignPublic)
async def join_campaign(
    payload: CampaignJoinRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> CampaignPublic:
    code = payload.invite_code.strip().upper()
    campaign = (await db.execute(select(Campaign).where(Campaign.invite_code == code))).scalar_one_or_none()
    if not campaign:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Mesa não encontrada com este código")

    existing = (
        await db.execute(
            select(CampaignMember).where(
                CampaignMember.campaign_id == campaign.id,
                CampaignMember.user_id == current_user.id,
            )
        )
    ).scalar_one_or_none()
    if not existing:
        db.add(CampaignMember(campaign_id=campaign.id, user_id=current_user.id))
        await db.commit()

    return await _build_campaign_public(db, campaign, current_user)


@router.get("/{campaign_id}", response_model=CampaignDetail)
async def get_campaign_detail(
    campaign_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> CampaignDetail:
    campaign = await is_campaign_member(db, campaign_id, current_user.id)
    if not campaign:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Você não participa desta mesa")

    pub = await _build_campaign_public(db, campaign, current_user)

    member_rows = (
        await db.execute(
            select(CampaignMember, User)
            .join(User, User.id == CampaignMember.user_id)
            .where(CampaignMember.campaign_id == campaign_id)
            .order_by(CampaignMember.joined_at)
        )
    ).all()
    members = [
        CampaignMemberPublic(user_id=u.id, username=u.username, joined_at=m.joined_at)
        for m, u in member_rows
    ]

    char_rows = (
        await db.execute(
            select(Character, User)
            .join(User, User.id == Character.owner_id)
            .where(Character.campaign_id == campaign_id)
            .order_by(Character.name)
        )
    ).all()
    characters = [
        CampaignCharacterSummary(
            id=ch.id,
            name=ch.name,
            owner_id=ch.owner_id,
            owner_username=u.username,
            level_total=ch.level_total,
            classes_summary=_format_classes_summary(ch.sheet_data),
            updated_at=ch.updated_at,
        )
        for ch, u in char_rows
    ]

    rolls = (
        await db.execute(
            select(DiceRoll)
            .where(DiceRoll.campaign_id == campaign_id)
            .order_by(desc(DiceRoll.created_at))
            .limit(40)
        )
    ).scalars().all()

    return CampaignDetail(
        **pub.model_dump(),
        members=members,
        characters=characters,
        recent_rolls=[DiceRollPublic.model_validate(r) for r in rolls],
    )


@router.post("/{campaign_id}/roll", response_model=DiceRollPublic)
async def roll_in_campaign(
    campaign_id: uuid.UUID,
    payload: RollRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> DiceRollPublic:
    campaign = await is_campaign_member(db, campaign_id, current_user.id)
    if not campaign:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Você não participa desta mesa")

    try:
        evaluated = roll_expression(payload.expression, payload.advantage_mode)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc

    roll_record = DiceRoll(
        campaign_id=campaign.id,
        character_id=payload.character_id,
        user_id=current_user.id,
        character_name=payload.character_name.strip(),
        username=current_user.username,
        label=payload.label.strip(),
        expression=payload.expression.strip(),
        advantage_mode=payload.advantage_mode,
        rolls_detail=evaluated,
        total=evaluated["total"],
    )
    db.add(roll_record)
    await db.commit()
    await db.refresh(roll_record)

    public_roll = DiceRollPublic.model_validate(roll_record)
    await ws_manager.broadcast(str(campaign.id), "dice_roll", public_roll.model_dump(mode="json"))
    return public_roll
