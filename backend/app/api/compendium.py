from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth.dependencies import get_current_user
from app.database import get_db
from app.models.compendium import CompendiumEntry
from app.models.user import User

router = APIRouter(prefix="/api/compendium", tags=["compendium"])

VALID_KINDS = {"class", "subclass", "species", "background", "feat", "spell", "item", "condition"}


@router.get("/stats")
async def compendium_stats(
    _: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> dict[str, int]:
    rows = (
        await db.execute(
            select(CompendiumEntry.kind, func.count()).group_by(CompendiumEntry.kind)
        )
    ).all()
    counts = {k: 0 for k in sorted(VALID_KINDS)}
    for kind, cnt in rows:
        counts[kind] = cnt
    return counts


@router.get("/{kind}")
async def list_compendium(
    kind: str,
    q: str = Query(default="", max_length=100),
    class_name: str | None = Query(default=None),
    level: int | None = Query(default=None, ge=0, le=9),
    school: str | None = Query(default=None),
    category: str | None = Query(default=None),
    item_type: str | None = Query(default=None),
    limit: int = Query(default=50, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
    _: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> dict:
    if kind not in VALID_KINDS:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Categoria inválida no compêndio")

    stmt = select(CompendiumEntry).where(CompendiumEntry.kind == kind)
    if q.strip():
        stmt = stmt.where(CompendiumEntry.name.ilike(f"%{q.strip()}%"))

    stmt = stmt.order_by(CompendiumEntry.name)
    all_rows = (await db.execute(stmt)).scalars().all()

    # Apply metadata filters uniformly in Python so JSON queries work identically on PostgreSQL & SQLite
    filtered = []
    class_filter = class_name.lower().strip() if class_name else None
    for row in all_rows:
        meta = row.search_meta or {}
        if level is not None and meta.get("level") != level:
            continue
        if school and str(meta.get("school", "")).lower() != school.lower():
            continue
        if category and str(meta.get("category", "")).lower() != category.lower():
            continue
        if item_type and str(meta.get("type", "")).lower() != item_type.lower():
            continue
        if class_filter:
            classes_list = [c.lower() for c in meta.get("classes", [])]
            meta_cls = str(meta.get("class_name", "")).lower()
            if class_filter not in classes_list and class_filter != meta_cls:
                continue
        filtered.append(row)

    total = len(filtered)
    page = filtered[offset : offset + limit]
    return {
        "total": total,
        "items": [
            {
                "slug": r.slug,
                "name": r.name,
                "source": r.source,
                "edition": r.edition,
                "search_meta": r.search_meta,
                "raw_data": r.raw_data,
            }
            for r in page
        ],
    }


@router.get("/{kind}/{slug}")
async def get_compendium_item(
    kind: str,
    slug: str,
    _: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> dict:
    if kind not in VALID_KINDS:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Categoria inválida")
    entry = (
        await db.execute(
            select(CompendiumEntry).where(CompendiumEntry.kind == kind, CompendiumEntry.slug == slug)
        )
    ).scalar_one_or_none()
    if not entry:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Item não encontrado no compêndio")
    return {
        "slug": entry.slug,
        "name": entry.name,
        "source": entry.source,
        "edition": entry.edition,
        "search_meta": entry.search_meta,
        "raw_data": entry.raw_data,
    }
