from app.engine.calculator import compute_character_sheet
from app.engine.dice import roll_expression
from app.engine.rest import apply_rest
from app.schemas.character import (
    CharacterSheetInput,
    ClassLevelEntry,
    ClassResource,
    InventoryItem,
    RestRequest,
    SheetOverrides,
)


def test_multiclass_2024_half_caster_rounds_up_and_ac_hp():
    sheet = CharacterSheetInput(
        species_slug="human-xphb",
        classes=[
            ClassLevelEntry(class_slug="paladin-xphb", class_name="Paladin", level=3, hit_die=10),
            ClassLevelEntry(class_slug="sorcerer-xphb", class_name="Sorcerer", level=2, hit_die=6),
        ],
        base_abilities={"str": 15, "dex": 12, "con": 14, "int": 8, "wis": 10, "cha": 15},
        background_ability_bonuses={"str": 2, "cha": 1},
        save_proficiencies=["wis", "cha"],
        skill_proficiencies={"athletics": 1, "persuasion": 2},
        inventory=[
            InventoryItem(id="1", name="Chain Mail", item_type="HA", ac_base=16, equipped=True),
            InventoryItem(id="2", name="Shield", item_type="S", ac_base=2, equipped=True),
            InventoryItem(
                id="3",
                name="Longsword",
                item_type="M",
                damage="1d8",
                damage_type="slashing",
                mastery=["Sap"],
                equipped=True,
            ),
        ],
        weapon_masteries=["Sap"],
        exhaustion_level=1,
    )
    computed = compute_character_sheet(sheet, species_speed=30)

    # Level 5 total -> PB +3
    assert computed.level_total == 5
    assert computed.proficiency_bonus == 3
    # STR = 15+2 = 17 (+3), CHA = 15+1 = 16 (+3)
    assert computed.abilities["str"].score == 17
    assert computed.abilities["str"].modifier == 3
    # Paladin 3 (ceil(3/2)=2) + Sorcerer 2 (2) = Caster Level 4 -> 4x1st, 3x2nd
    assert computed.spellcasting.caster_level == 4
    assert computed.spellcasting.slots_max == {"1": 4, "2": 3}
    # AC: Chain Mail 16 + Shield 2 = 18
    assert computed.armor_class == 18
    # Exhaustion 1 in 2024: -2 to d20 tests and -5 ft speed
    assert computed.speed == 25
    assert computed.exhaustion_penalty == -2
    assert computed.attacks[0].attack_bonus == 3 + 3 - 2
    assert computed.attacks[0].mastery_active is True
    # HP: Lvl 1 Paladin (10+2) + Lvl 2-3 Paladin (2*(6+2)=16) + Lvl 1-2 Sorc (2*(4+2)=12) = 40
    assert computed.hp_max == 40


def test_short_and_long_rest_2024():
    sheet = CharacterSheetInput(
        classes=[ClassLevelEntry(class_slug="warlock-xphb", level=4, hit_die=8)],
        base_abilities={"str": 8, "dex": 14, "con": 14, "int": 10, "wis": 10, "cha": 16},
        hp_current=10,
        spell_slots_used={"pact": 2},
        exhaustion_level=2,
        resources=[
            ClassResource(id="r1", name="Magical Cunning", max_uses=1, used=1, recharge="long_rest"),
            ClassResource(id="r2", name="Channel", max_uses=1, used=1, recharge="short_rest"),
        ],
        overrides=SheetOverrides(max_hp_bonus=0),
    )
    after_short = apply_rest(sheet, RestRequest(rest_type="short", hit_dice_rolls={"d8": [5]}))
    assert after_short.hp_current == 17  # 10 + (5 + 2 CON)
    assert after_short.hit_dice_used["d8"] == 1
    assert "pact" not in after_short.spell_slots_used
    assert after_short.resources[1].used == 0
    assert after_short.resources[0].used == 1

    after_long = apply_rest(after_short, RestRequest(rest_type="long"))
    assert after_long.hp_current == 31  # 8+2 + 3*(5+2) = 31
    assert after_long.hit_dice_used["d8"] == 0
    assert after_long.resources[0].used == 0
    assert after_long.exhaustion_level == 1


def test_dice_expression_evaluator():
    res = roll_expression("2d6+3")
    assert len(res["terms"][0]["rolls"]) == 2
    assert res["total"] >= 5 and res["total"] <= 15

    adv = roll_expression("1d20+4", advantage_mode="advantage")
    rolls = adv["terms"][0]["rolls"]
    assert len(rolls) == 2
    assert adv["total"] == max(rolls) + 4
