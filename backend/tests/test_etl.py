from app.etl.copy_resolver import resolve_copies
from app.etl.normalizer import (
    normalize_backgrounds_payload,
    normalize_classes_payload,
    normalize_feats_payload,
    normalize_items_payload,
    normalize_species_payload,
    normalize_spells_payload,
)


def test_resolve_copies_with_mod():
    entries = [
        {"name": "Base Sword", "source": "XPHB", "damage": "1d8", "entries": ["Sharp blade."]},
        {
            "name": "Flaming Sword",
            "source": "XDMG",
            "_copy": {
                "name": "Base Sword",
                "source": "XPHB",
                "_mod": {"entries": {"mode": "appendArr", "items": "Deals +1d6 fire."}},
            },
            "rarity": "rare",
        },
    ]
    resolved = resolve_copies(entries)
    assert resolved[1]["damage"] == "1d8"
    assert resolved[1]["rarity"] == "rare"
    assert resolved[1]["entries"] == ["Sharp blade.", "Deals +1d6 fire."]


def test_normalizers_filter_to_2024_and_extract_meta():
    cls_records = normalize_classes_payload(
        {
            "class": [
                {
                    "name": "Fighter",
                    "source": "XPHB",
                    "hd": {"faces": 10},
                    "proficiency": ["str", "con"],
                    "classFeatures": ["Weapon Mastery|Fighter|XPHB|1"],
                },
                {"name": "Fighter", "source": "PHB", "hd": {"faces": 10}},
            ],
            "classFeature": [
                {"name": "Weapon Mastery", "className": "Fighter", "classSource": "XPHB", "source": "XPHB", "level": 1, "entries": ["Master weapons."]}
            ],
        }
    )
    assert len(cls_records) == 1
    assert cls_records[0]["slug"] == "fighter-xphb"
    assert cls_records[0]["search_meta"]["hit_die"] == 10
    assert cls_records[0]["raw_data"]["resolvedFeatures"][0]["name"] == "Weapon Mastery"

    bg_records = normalize_backgrounds_payload(
        {
            "background": [
                {
                    "name": "Soldier",
                    "source": "XPHB",
                    "ability": {"str": 1, "dex": 1, "con": 1},
                    "feats": [{"Savage Attacker|XPHB": True}],
                    "skillProficiencies": [{"athletics": True, "intimidation": True}],
                }
            ]
        }
    )
    assert len(bg_records) == 1
    assert bg_records[0]["search_meta"]["allowed_abilities"] == ["str", "dex", "con"]
    assert bg_records[0]["search_meta"]["origin_feat_slugs"] == ["savage-attacker-xphb"]

    feat_records = normalize_feats_payload(
        {"feat": [{"name": "Alert", "source": "XPHB", "category": "O"}]}
    )
    assert feat_records[0]["search_meta"]["category"] == "O"

    species_records = normalize_species_payload(
        {"race": [{"name": "Human", "source": "XPHB", "size": ["M", "S"], "speed": 30}]}
    )
    assert species_records[0]["search_meta"]["speed"] == 30

    spell_records = normalize_spells_payload(
        {
            "spell": [
                {
                    "name": "Fireball",
                    "source": "XPHB",
                    "level": 3,
                    "school": "V",
                    "duration": [{"type": "instant"}],
                }
            ]
        },
        spell_sources={"XPHB": {"Fireball": {"class": [{"name": "Wizard", "source": "XPHB"}]}}},
    )
    assert spell_records[0]["search_meta"]["classes"] == ["wizard"]

    item_records = normalize_items_payload(
        {
            "baseitem": [
                {
                    "name": "Scimitar",
                    "source": "XPHB",
                    "type": "M",
                    "dmg1": "1d6",
                    "mastery": ["Nick|XPHB"],
                }
            ]
        }
    )
    assert item_records[0]["search_meta"]["mastery"] == ["Nick"]
    assert item_records[0]["search_meta"]["is_weapon"] is True
