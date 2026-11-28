import uuid

from fastapi import APIRouter, Depends, HTTPException, Response, status
from sqlalchemy import desc, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth.dependencies import assert_character_access, get_current_user, is_campaign_member
from app.database import get_db
from app.engine.calculator import compute_character_sheet
from app.engine.rest import apply_rest
from app.models.character import Character
from app.models.compendium import CompendiumEntry
from app.models.user import User
from app.schemas.character import (
    CharacterCreateRequest,
    CharacterResponse,
    CharacterSheetInput,
    CharacterSummary,
    CharacterUpdateRequest,
    ClassLevelEntry,
    LevelUpRequest,
    RestRequest,
)
from app.ws.manager import ws_manager

router = APIRouter(prefix="/api/characters", tags=["characters"])


async def _get_species_speed(db: AsyncSession, species_slug: str | None) -> int:
    if not species_slug:
        return 30
    entry = (
        await db.execute(
            select(CompendiumEntry).where(
                CompendiumEntry.kind == "species",
                CompendiumEntry.slug == species_slug,
            )
        )
    ).scalar_one_or_none()
    if entry and isinstance(entry.search_meta, dict):
        return int(entry.search_meta.get("speed") or 30)
    return 30


async def _build_response(db: AsyncSession, ch: Character, can_edit: bool) -> CharacterResponse:
    sheet = CharacterSheetInput.model_validate(ch.sheet_data)
    speed = await _get_species_speed(db, sheet.species_slug)
    computed = compute_character_sheet(sheet, species_speed=speed)
    return CharacterResponse(
        id=ch.id,
        owner_id=ch.owner_id,
        campaign_id=ch.campaign_id,
        name=ch.name,
        level_total=computed.level_total,
        version=ch.version,
        can_edit=can_edit,
        sheet_data=sheet,
        computed=computed,
        created_at=ch.created_at,
        updated_at=ch.updated_at,
    )


def _classes_summary(sheet: CharacterSheetInput) -> str:
    if not sheet.classes:
        return "Sem classe"
    return " / ".join(
        f"{(c.class_name or c.class_slug.split('-')[0]).title()} {c.level}" for c in sheet.classes
    )


@router.get("", response_model=list[CharacterSummary])
async def list_my_characters(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> list[CharacterSummary]:
    chars = (
        await db.execute(
            select(Character).where(Character.owner_id == current_user.id).order_by(desc(Character.updated_at))
        )
    ).scalars().all()
    summaries: list[CharacterSummary] = []
    for ch in chars:
        sheet = CharacterSheetInput.model_validate(ch.sheet_data)
        speed = await _get_species_speed(db, sheet.species_slug)
        computed = compute_character_sheet(sheet, species_speed=speed)
        summaries.append(
            CharacterSummary(
                id=ch.id,
                owner_id=ch.owner_id,
                campaign_id=ch.campaign_id,
                name=ch.name,
                level_total=computed.level_total,
                classes_summary=_classes_summary(sheet),
                species_name=sheet.species_name or (sheet.species_slug or ""),
                hp_current=sheet.hp_current,
                hp_max=computed.hp_max,
                armor_class=computed.armor_class,
                updated_at=ch.updated_at,
            )
        )
    return summaries


@router.post("", response_model=CharacterResponse, status_code=status.HTTP_201_CREATED)
async def create_character(
    payload: CharacterCreateRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> CharacterResponse:
    if payload.campaign_id:
        campaign = await is_campaign_member(db, payload.campaign_id, current_user.id)
        if not campaign:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Você não participa da mesa informada")

    speed = await _get_species_speed(db, payload.sheet_data.species_slug)
    computed = compute_character_sheet(payload.sheet_data, species_speed=speed)
    sheet_data = payload.sheet_data.model_copy(deep=True)
    if sheet_data.hp_current <= 0:
        sheet_data.hp_current = computed.hp_max

    ch = Character(
        owner_id=current_user.id,
        campaign_id=payload.campaign_id,
        name=payload.name.strip(),
        level_total=computed.level_total,
        version=1,
        sheet_data=sheet_data.model_dump(mode="json"),
    )
    db.add(ch)
    await db.commit()
    await db.refresh(ch)
    return await _build_response(db, ch, can_edit=True)


@router.get("/{character_id}", response_model=CharacterResponse)
async def get_character(
    character_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> CharacterResponse:
    ch, can_edit = await assert_character_access(db, character_id, current_user, require_write=False)
    return await _build_response(db, ch, can_edit=can_edit)


@router.put("/{character_id}", response_model=CharacterResponse)
async def update_character(
    character_id: uuid.UUID,
    payload: CharacterUpdateRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> CharacterResponse:
    ch, _ = await assert_character_access(db, character_id, current_user, require_write=True)
    if payload.version != ch.version:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="A ficha foi atualizada por outro usuário (possivelmente o Mestre). Recarregue antes de salvar.",
        )

    if payload.campaign_id is not None and payload.campaign_id != ch.campaign_id:
        campaign = await is_campaign_member(db, payload.campaign_id, current_user.id)
        if not campaign:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Você não participa da mesa informada")
        ch.campaign_id = payload.campaign_id
    elif "campaign_id" in payload.model_fields_set and payload.campaign_id is None:
        ch.campaign_id = None

    if payload.name is not None:
        ch.name = payload.name.strip()

    speed = await _get_species_speed(db, payload.sheet_data.species_slug)
    computed = compute_character_sheet(payload.sheet_data, species_speed=speed)
    ch.sheet_data = payload.sheet_data.model_dump(mode="json")
    ch.level_total = computed.level_total
    ch.version += 1

    await db.commit()
    await db.refresh(ch)

    if ch.campaign_id:
        await ws_manager.broadcast(
            str(ch.campaign_id),
            "character_updated",
            {"character_id": str(ch.id), "version": ch.version, "updated_by": current_user.username},
        )
    return await _build_response(db, ch, can_edit=True)


@router.delete("/{character_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_character(
    character_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> None:
    ch = await db.get(Character, character_id)
    if not ch:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Ficha não encontrada")
    if ch.owner_id != current_user.id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Apenas o dono pode excluir a ficha")
    await db.delete(ch)
    await db.commit()


@router.post("/{character_id}/level-up", response_model=CharacterResponse)
async def level_up_character(
    character_id: uuid.UUID,
    payload: LevelUpRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> CharacterResponse:
    ch, _ = await assert_character_access(db, character_id, current_user, require_write=True)
    sheet = CharacterSheetInput.model_validate(ch.sheet_data)
    speed = await _get_species_speed(db, sheet.species_slug)

    old_computed = compute_character_sheet(sheet, species_speed=speed)
    if old_computed.level_total >= 20:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Personagem já está no nível máximo (20)")

    target_cls = next((c for c in sheet.classes if c.class_slug == payload.class_slug), None)
    if target_cls:
        target_cls.level += 1
        if payload.subclass_slug:
            target_cls.subclass_slug = payload.subclass_slug
            target_cls.subclass_name = payload.subclass_name
        if payload.hp_roll is not None:
            while len(target_cls.hp_rolls) < target_cls.level - 1:
                target_cls.hp_rolls.append((target_cls.hit_die // 2) + 1)
            target_cls.hp_rolls.append(max(1, min(target_cls.hit_die, payload.hp_roll)))
    else:
        hp_rolls = [max(1, min(payload.hit_die, payload.hp_roll))] if payload.hp_roll is not None else []
        sheet.classes.append(
            ClassLevelEntry(
                class_slug=payload.class_slug,
                class_name=payload.class_name,
                subclass_slug=payload.subclass_slug,
                subclass_name=payload.subclass_name,
                level=1,
                hit_die=payload.hit_die,
                caster_progression=payload.caster_progression,
                spellcasting_ability=payload.spellcasting_ability,
                hp_rolls=hp_rolls,
            )
        )

    for ab, inc in payload.ability_score_increases.items():
        sheet.feat_ability_bonuses[ab] = sheet.feat_ability_bonuses.get(ab, 0) + inc

    if payload.feat_slug and payload.feat_slug not in sheet.feat_slugs:
        sheet.feat_slugs.append(payload.feat_slug)

    for wm in payload.new_weapon_masteries:
        if wm not in sheet.weapon_masteries:
            sheet.weapon_masteries.append(wm)

    new_computed = compute_character_sheet(sheet, species_speed=speed)
    hp_delta = max(0, new_computed.hp_max - old_computed.hp_max)
    sheet.hp_current = min(new_computed.hp_max, sheet.hp_current + hp_delta)

    ch.sheet_data = sheet.model_dump(mode="json")
    ch.level_total = new_computed.level_total
    ch.version += 1
    await db.commit()
    await db.refresh(ch)

    if ch.campaign_id:
        await ws_manager.broadcast(
            str(ch.campaign_id),
            "character_updated",
            {"character_id": str(ch.id), "version": ch.version, "updated_by": current_user.username},
        )
    return await _build_response(db, ch, can_edit=True)


@router.post("/{character_id}/rest", response_model=CharacterResponse)
async def rest_character(
    character_id: uuid.UUID,
    payload: RestRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> CharacterResponse:
    ch, _ = await assert_character_access(db, character_id, current_user, require_write=True)
    sheet = CharacterSheetInput.model_validate(ch.sheet_data)
    speed = await _get_species_speed(db, sheet.species_slug)

    updated_sheet = apply_rest(sheet, payload, species_speed=speed)
    ch.sheet_data = updated_sheet.model_dump(mode="json")
    ch.version += 1
    await db.commit()
    await db.refresh(ch)

    if ch.campaign_id:
        await ws_manager.broadcast(
            str(ch.campaign_id),
            "character_updated",
            {"character_id": str(ch.id), "version": ch.version, "updated_by": current_user.username},
        )
    return await _build_response(db, ch, can_edit=True)


@router.get("/{character_id}/export")
async def export_character(
    character_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> Response:
    ch, _ = await assert_character_access(db, character_id, current_user, require_write=False)
    payload = CharacterCreateRequest(name=ch.name, campaign_id=None, sheet_data=CharacterSheetInput.model_validate(ch.sheet_data))
    return Response(
        content=payload.model_dump_json(indent=2),
        media_type="application/json",
        headers={"Content-Disposition": f'attachment; filename="{ch.name.replace(" ", "_")}.json"'},
    )


@router.post("/import", response_model=CharacterResponse, status_code=status.HTTP_201_CREATED)
async def import_character(
    payload: CharacterCreateRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> CharacterResponse:
    return await create_character(payload=payload, current_user=current_user, db=db)
