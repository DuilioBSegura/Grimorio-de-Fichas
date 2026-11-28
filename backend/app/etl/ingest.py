import argparse
import asyncio
import json
import tempfile
import uuid
from pathlib import Path

import httpx
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.dialects.sqlite import insert as sqlite_insert
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import settings
from app.database import AsyncSessionLocal
from app.etl.normalizer import (
    normalize_backgrounds_payload,
    normalize_classes_payload,
    normalize_conditions_payload,
    normalize_feats_payload,
    normalize_items_payload,
    normalize_species_payload,
    normalize_spells_payload,
)
from app.models.compendium import CompendiumEntry

GITHUB_RAW_BASE = "https://raw.githubusercontent.com/5etools-mirror-3/5etools-src/main/data"

CORE_FILES = [
    "races.json",
    "backgrounds.json",
    "feats.json",
    "items-base.json",
    "items.json",
    "conditionsdiseases.json",
    "spells/spells-xphb.json",
    "spells/sources.json",
    "class/index.json",
]


async def fetch_5etools_to_dir(target_dir: Path) -> None:
    target_dir.mkdir(parents=True, exist_ok=True)
    async with httpx.AsyncClient(timeout=30.0, follow_redirects=True) as client:
        for rel_path in CORE_FILES:
            dest = target_dir / rel_path
            dest.parent.mkdir(parents=True, exist_ok=True)
            url = f"{GITHUB_RAW_BASE}/{rel_path}"
            resp = await client.get(url)
            if resp.status_code == 200:
                dest.write_bytes(resp.content)

        # Fetch all class files listed in class/index.json
        index_path = target_dir / "class" / "index.json"
        if index_path.exists():
            index_data = json.loads(index_path.read_text(encoding="utf-8"))
            for filename in set(index_data.values()):
                rel = f"class/{filename}"
                dest = target_dir / rel
                resp = await client.get(f"{GITHUB_RAW_BASE}/{rel}")
                if resp.status_code == 200:
                    dest.write_bytes(resp.content)


def _read_json(path: Path) -> dict:
    if not path.exists():
        return {}
    return json.loads(path.read_text(encoding="utf-8"))


def collect_records_from_dir(data_dir: Path) -> list[dict]:
    records: list[dict] = []

    records.extend(normalize_species_payload(_read_json(data_dir / "races.json")))
    records.extend(normalize_species_payload(_read_json(data_dir / "species.json")))
    records.extend(normalize_backgrounds_payload(_read_json(data_dir / "backgrounds.json")))
    records.extend(normalize_feats_payload(_read_json(data_dir / "feats.json")))
    records.extend(normalize_items_payload(_read_json(data_dir / "items-base.json")))
    records.extend(normalize_items_payload(_read_json(data_dir / "items.json")))
    records.extend(normalize_conditions_payload(_read_json(data_dir / "conditionsdiseases.json")))

    spell_sources = _read_json(data_dir / "spells" / "sources.json")
    spells_dir = data_dir / "spells"
    if spells_dir.exists():
        for spell_file in sorted(spells_dir.glob("spells-*.json")):
            records.extend(normalize_spells_payload(_read_json(spell_file), spell_sources))

    class_dir = data_dir / "class"
    if class_dir.exists():
        for cls_file in sorted(class_dir.glob("class-*.json")):
            records.extend(normalize_classes_payload(_read_json(cls_file)))

    # Deduplicate by (kind, slug) keeping latest
    deduped: dict[tuple[str, str], dict] = {}
    for rec in records:
        deduped[(rec["kind"], rec["slug"])] = rec
    return list(deduped.values())


async def upsert_compendium_records(db: AsyncSession, records: list[dict]) -> int:
    if not records:
        return 0
    dialect = db.bind.dialect.name if db.bind else "sqlite"
    insert_fn = pg_insert if dialect == "postgresql" else sqlite_insert

    batch_size = 200
    for i in range(0, len(records), batch_size):
        batch = []
        for r in records[i : i + batch_size]:
            row = dict(r)
            row.setdefault("id", uuid.uuid4())
            batch.append(row)
        stmt = insert_fn(CompendiumEntry).values(batch)
        stmt = stmt.on_conflict_do_update(
            index_elements=["kind", "slug"],
            set_={
                "name": stmt.excluded.name,
                "source": stmt.excluded.source,
                "edition": stmt.excluded.edition,
                "search_meta": stmt.excluded.search_meta,
                "raw_data": stmt.excluded.raw_data,
            },
        )
        await db.execute(stmt)
    await db.commit()
    return len(records)


def _is_dir_writable(path: Path) -> bool:
    try:
        path.mkdir(parents=True, exist_ok=True)
        probe = path / ".write_probe"
        probe.write_text("ok", encoding="utf-8")
        probe.unlink(missing_ok=True)
        return True
    except OSError:
        return False


async def run_ingest(from_dir: Path, fetch_github: bool) -> int:
    if fetch_github:
        if _is_dir_writable(from_dir):
            await fetch_5etools_to_dir(from_dir)
            records = collect_records_from_dir(from_dir)
        else:
            with tempfile.TemporaryDirectory(prefix="5etools_") as tmp:
                tmp_dir = Path(tmp)
                print(f"Diretório '{from_dir}' somente leitura; baixando temporariamente em {tmp_dir}...")
                await fetch_5etools_to_dir(tmp_dir)
                records = collect_records_from_dir(tmp_dir)
    else:
        records = collect_records_from_dir(from_dir)

    async with AsyncSessionLocal() as db:
        return await upsert_compendium_records(db, records)


def main() -> None:
    parser = argparse.ArgumentParser(description="Ingestão idempotente de dados 5etools (D&D 5.5e / 2024)")
    parser.add_argument("--from-dir", default=settings.five_etools_data_dir, help="Diretório local com JSONs do 5etools")
    parser.add_argument("--fetch-github", action="store_true", help="Baixar JSONs 5.5e do repositório mirror do 5etools")
    args = parser.parse_args()

    count = asyncio.run(run_ingest(Path(args.from_dir), args.fetch_github))
    print(f"Ingestão concluída: {count} registros 5.5e sincronizados no banco.")


if __name__ == "__main__":
    main()
