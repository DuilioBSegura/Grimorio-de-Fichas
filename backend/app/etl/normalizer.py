from typing import Any

from app.etl.copy_resolver import TARGET_2024_SOURCES, make_slug, resolve_copies

# 2024 PHB default multiclass ability prerequisites
DEFAULT_MULTICLASS_PREREQS = {
    "barbarian": {"str": 13},
    "bard": {"cha": 13},
    "cleric": {"wis": 13},
    "druid": {"wis": 13},
    "fighter": {"or": [{"str": 13}, {"dex": 13}]},
    "monk": {"dex": 13, "wis": 13},
    "paladin": {"str": 13, "cha": 13},
    "ranger": {"dex": 13, "wis": 13},
    "rogue": {"dex": 13},
    "sorcerer": {"cha": 13},
    "warlock": {"cha": 13},
    "wizard": {"int": 13},
}

DEFAULT_CASTER_PROGRESSION = {
    "bard": "full",
    "cleric": "full",
    "druid": "full",
    "sorcerer": "full",
    "wizard": "full",
    "paladin": "half",
    "ranger": "half",
    "warlock": "pact",
}


def _is_2024(entry: dict) -> bool:
    return entry.get("source") in TARGET_2024_SOURCES or entry.get("edition") == "one"


def _parse_feature_ref(ref: Any) -> tuple[str, int]:
    """Parse 'Second Wind|Fighter|XPHB|1' or {'classFeature': '...'} -> (name, level)."""
    raw = ref.get("classFeature") or ref.get("subclassFeature") or "" if isinstance(ref, dict) else str(ref)
    parts = raw.split("|")
    name = parts[0] if parts else raw
    level = 1
    if len(parts) >= 4 and parts[3].isdigit():
        level = int(parts[3])
    elif len(parts) >= 6 and parts[5].isdigit():
        level = int(parts[5])
    return name, level


def normalize_classes_payload(data: dict) -> list[dict]:
    """Normalize a 5etools class JSON payload into `class` and `subclass` compendium records."""
    records: list[dict] = []
    classes = resolve_copies(data.get("class", []))
    subclasses = resolve_copies(data.get("subclass", []))
    class_features = resolve_copies(data.get("classFeature", []))
    subclass_features = resolve_copies(data.get("subclassFeature", []))

    cf_index: dict[tuple[str, str, str, int], dict] = {}
    for cf in class_features:
        if _is_2024(cf):
            key = (
                cf.get("name", ""),
                cf.get("className", ""),
                cf.get("classSource", cf.get("source", "")),
                int(cf.get("level", 1)),
            )
            cf_index[key] = cf

    sf_index: dict[tuple[str, str, str, str, int], dict] = {}
    for sf in subclass_features:
        if _is_2024(sf):
            key = (
                sf.get("name", ""),
                sf.get("className", ""),
                sf.get("subclassShortName", ""),
                sf.get("subclassSource", sf.get("source", "")),
                int(sf.get("level", 1)),
            )
            sf_index[key] = sf

    for cls in classes:
        if not _is_2024(cls):
            continue
        name = cls["name"]
        source = cls["source"]
        slug = make_slug(name, source)
        name_lower = name.lower()

        resolved_features: list[dict] = []
        for ref in cls.get("classFeatures", []):
            fname, flevel = _parse_feature_ref(ref)
            feat_obj = cf_index.get((fname, name, source, flevel))
            if feat_obj:
                resolved_features.append(feat_obj)
            else:
                resolved_features.append({"name": fname, "level": flevel, "entries": []})

        caster_prog = cls.get("casterProgression") or DEFAULT_CASTER_PROGRESSION.get(name_lower)
        multiclass_req = cls.get("multiclassing", {}).get("requirements") or DEFAULT_MULTICLASS_PREREQS.get(name_lower, {})

        enriched = dict(cls)
        enriched["resolvedFeatures"] = resolved_features
        records.append(
            {
                "kind": "class",
                "slug": slug,
                "name": name,
                "source": source,
                "edition": "2024",
                "search_meta": {
                    "hit_die": (cls.get("hd") or {}).get("faces", 8),
                    "saving_throws": cls.get("proficiency", []),
                    "spellcasting_ability": cls.get("spellcastingAbility"),
                    "caster_progression": caster_prog,
                    "multiclass_requirements": multiclass_req,
                    "subclass_level": 3,
                },
                "raw_data": enriched,
            }
        )

    for sub in subclasses:
        if not _is_2024(sub):
            continue
        name = sub["name"]
        source = sub["source"]
        class_name = sub.get("className", "")
        short_name = sub.get("shortName", name)
        slug = make_slug(f"{class_name}-{name}", source)

        resolved_sub_features: list[dict] = []
        for ref in sub.get("subclassFeatures", []):
            fname, flevel = _parse_feature_ref(ref)
            feat_obj = sf_index.get((fname, class_name, short_name, source, flevel))
            if feat_obj:
                resolved_sub_features.append(feat_obj)

        enriched = dict(sub)
        enriched["resolvedFeatures"] = resolved_sub_features
        records.append(
            {
                "kind": "subclass",
                "slug": slug,
                "name": name,
                "source": source,
                "edition": "2024",
                "search_meta": {
                    "class_name": class_name,
                    "class_slug": make_slug(class_name, sub.get("classSource", source)),
                    "short_name": short_name,
                    "spellcasting_ability": sub.get("spellcastingAbility"),
                    "caster_progression": sub.get("casterProgression"),
                },
                "raw_data": enriched,
            }
        )

    return records


def normalize_species_payload(data: dict) -> list[dict]:
    items = resolve_copies(data.get("race", []) + data.get("species", []))
    records: list[dict] = []
    for sp in items:
        if not _is_2024(sp):
            continue
        name = sp["name"]
        source = sp["source"]
        speed = sp.get("speed", 30)
        walk_speed = speed.get("walk", 30) if isinstance(speed, dict) else int(speed or 30)
        records.append(
            {
                "kind": "species",
                "slug": make_slug(name, source),
                "name": name,
                "source": source,
                "edition": "2024",
                "search_meta": {
                    "size": sp.get("size", ["M"]),
                    "speed": walk_speed,
                    "darkvision": sp.get("darkvision", 0),
                },
                "raw_data": sp,
            }
        )
    return records


def _extract_feat_slugs(feats_field: Any) -> list[str]:
    slugs: list[str] = []
    if isinstance(feats_field, list):
        for item in feats_field:
            if isinstance(item, str):
                parts = item.split("|")
                slugs.append(make_slug(parts[0], parts[1] if len(parts) > 1 else "XPHB"))
            elif isinstance(item, dict):
                for key in item.keys():
                    if key == "any":
                        continue
                    parts = key.split("|")
                    slugs.append(make_slug(parts[0], parts[1] if len(parts) > 1 else "XPHB"))
    elif isinstance(feats_field, dict):
        for key in feats_field.keys():
            if key != "any":
                parts = key.split("|")
                slugs.append(make_slug(parts[0], parts[1] if len(parts) > 1 else "XPHB"))
    return slugs


def normalize_backgrounds_payload(data: dict) -> list[dict]:
    items = resolve_copies(data.get("background", []))
    records: list[dict] = []
    for bg in items:
        if not _is_2024(bg):
            continue
        name = bg["name"]
        source = bg["source"]
        ability_raw = bg.get("ability")
        allowed_abilities: list[str] = []
        if isinstance(ability_raw, dict):
            allowed_abilities = [k for k in ability_raw.keys() if k in ("str", "dex", "con", "int", "wis", "cha")]
        elif isinstance(ability_raw, list):
            for entry in ability_raw:
                if isinstance(entry, dict):
                    choose = entry.get("choose")
                    if isinstance(choose, dict) and isinstance(choose.get("from"), list):
                        allowed_abilities.extend(choose["from"])
                    elif isinstance(choose, dict) and isinstance(choose.get("weighted"), dict):
                        allowed_abilities.extend(choose["weighted"].get("from", []))
                    for k in ("str", "dex", "con", "int", "wis", "cha"):
                        if k in entry:
                            allowed_abilities.append(k)
        allowed_abilities = list(dict.fromkeys(allowed_abilities))

        skills: list[str] = []
        for sp in bg.get("skillProficiencies", []):
            if isinstance(sp, dict):
                skills.extend([k for k, v in sp.items() if v is True])

        feat_slugs = _extract_feat_slugs(bg.get("feats") or bg.get("feat"))

        records.append(
            {
                "kind": "background",
                "slug": make_slug(name, source),
                "name": name,
                "source": source,
                "edition": "2024",
                "search_meta": {
                    "allowed_abilities": allowed_abilities,
                    "origin_feat_slugs": feat_slugs,
                    "skills": skills,
                },
                "raw_data": bg,
            }
        )
    return records


def normalize_feats_payload(data: dict) -> list[dict]:
    items = resolve_copies(data.get("feat", []))
    records: list[dict] = []
    for feat in items:
        if not _is_2024(feat):
            continue
        name = feat["name"]
        source = feat["source"]
        records.append(
            {
                "kind": "feat",
                "slug": make_slug(name, source),
                "name": name,
                "source": source,
                "edition": "2024",
                "search_meta": {
                    "category": feat.get("category", "G"),
                    "repeatable": bool(feat.get("repeatable", False)),
                    "has_ability": bool(feat.get("ability")),
                },
                "raw_data": feat,
            }
        )
    return records


def normalize_spells_payload(data: dict, spell_sources: dict | None = None) -> list[dict]:
    items = resolve_copies(data.get("spell", []))
    source_map = (spell_sources or {}).get("XPHB", {})
    records: list[dict] = []
    for sp in items:
        if not _is_2024(sp):
            continue
        name = sp["name"]
        source = sp["source"]
        classes: list[str] = []

        # Check explicit classes field or spells/sources.json lookup
        cls_block = sp.get("classes", {}).get("fromClassList", [])
        for c in cls_block:
            if isinstance(c, dict) and c.get("source") in TARGET_2024_SOURCES:
                classes.append(c["name"].lower())

        src_entry = source_map.get(name, {})
        for c in src_entry.get("class", []):
            if isinstance(c, dict) and c.get("source") in TARGET_2024_SOURCES:
                classes.append(c["name"].lower())

        duration = sp.get("duration", [])
        is_conc = any(isinstance(d, dict) and d.get("concentration") for d in duration)
        is_ritual = bool((sp.get("meta") or {}).get("ritual"))

        records.append(
            {
                "kind": "spell",
                "slug": make_slug(name, source),
                "name": name,
                "source": source,
                "edition": "2024",
                "search_meta": {
                    "level": int(sp.get("level", 0)),
                    "school": sp.get("school", ""),
                    "classes": sorted(set(classes)),
                    "concentration": is_conc,
                    "ritual": is_ritual,
                },
                "raw_data": sp,
            }
        )
    return records


def normalize_items_payload(data: dict) -> list[dict]:
    items = resolve_copies(data.get("baseitem", []) + data.get("item", []))
    records: list[dict] = []
    for item in items:
        if not _is_2024(item):
            continue
        name = item["name"]
        source = item["source"]
        mastery_raw = item.get("mastery") or []
        masteries = [m.split("|")[0] if isinstance(m, str) else str(m) for m in mastery_raw]
        item_type = str(item.get("type", "")).split("|")[0]
        records.append(
            {
                "kind": "item",
                "slug": make_slug(name, source),
                "name": name,
                "source": source,
                "edition": "2024",
                "search_meta": {
                    "type": item_type,
                    "weapon_category": item.get("weaponCategory"),
                    "is_weapon": bool(item.get("weapon") or item.get("dmg1") or item.get("damage") or item.get("weaponCategory")),
                    "is_armor": item_type in ("LA", "MA", "HA", "S") or bool(item.get("armor")),
                    "mastery": masteries,
                    "ac": item.get("ac"),
                    "rarity": item.get("rarity", "none"),
                    "req_attune": bool(item.get("reqAttune")),
                },
                "raw_data": item,
            }
        )
    return records


def normalize_conditions_payload(data: dict) -> list[dict]:
    items = resolve_copies(data.get("condition", []))
    records: list[dict] = []
    for cond in items:
        if not _is_2024(cond):
            continue
        name = cond["name"]
        source = cond["source"]
        records.append(
            {
                "kind": "condition",
                "slug": make_slug(name, source),
                "name": name,
                "source": source,
                "edition": "2024",
                "search_meta": {},
                "raw_data": cond,
            }
        )
    return records
