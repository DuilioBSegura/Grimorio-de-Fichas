import uuid
from datetime import datetime, timezone

from fastapi import Cookie, Depends, HTTPException, WebSocket, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth.security import SESSION_COOKIE_NAME, hash_session_token
from app.database import get_db
from app.models.campaign import Campaign, CampaignMember
from app.models.character import Character
from app.models.user import User, UserSession


async def resolve_user_from_token(db: AsyncSession, raw_token: str | None) -> User | None:
    if not raw_token:
        return None
    token_hash = hash_session_token(raw_token)
    stmt = (
        select(UserSession, User)
        .join(User, User.id == UserSession.user_id)
        .where(UserSession.token_hash == token_hash)
    )
    row = (await db.execute(stmt)).first()
    if not row:
        return None
    session_obj, user = row
    expires_at = session_obj.expires_at
    if expires_at.tzinfo is None:
        expires_at = expires_at.replace(tzinfo=timezone.utc)
    if expires_at < datetime.now(timezone.utc):
        await db.delete(session_obj)
        await db.commit()
        return None
    return user


async def get_current_user(
    db: AsyncSession = Depends(get_db),
    session_token: str | None = Cookie(default=None, alias=SESSION_COOKIE_NAME),
) -> User:
    user = await resolve_user_from_token(db, session_token)
    if not user:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Autenticação necessária")
    return user


async def get_ws_user(websocket: WebSocket, db: AsyncSession) -> User | None:
    raw_token = websocket.cookies.get(SESSION_COOKIE_NAME)
    return await resolve_user_from_token(db, raw_token)


async def is_campaign_member(db: AsyncSession, campaign_id: uuid.UUID, user_id: uuid.UUID) -> Campaign | None:
    campaign = await db.get(Campaign, campaign_id)
    if not campaign:
        return None
    if campaign.dm_user_id == user_id:
        return campaign
    stmt = select(CampaignMember).where(
        CampaignMember.campaign_id == campaign_id,
        CampaignMember.user_id == user_id,
    )
    member = (await db.execute(stmt)).scalar_one_or_none()
    return campaign if member else None


async def assert_character_access(
    db: AsyncSession,
    character_id: uuid.UUID,
    user: User,
    require_write: bool = False,
) -> tuple[Character, bool]:
    """Returns (character, can_edit) or raises 403/404."""
    character = await db.get(Character, character_id)
    if not character:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Ficha não encontrada")

    if character.owner_id == user.id:
        return character, True

    if character.campaign_id:
        campaign = await db.get(Campaign, character.campaign_id)
        if campaign and campaign.dm_user_id == user.id:
            return character, True
        if not require_write and campaign:
            member = await is_campaign_member(db, campaign.id, user.id)
            if member:
                return character, False

    raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Sem permissão para acessar esta ficha")
