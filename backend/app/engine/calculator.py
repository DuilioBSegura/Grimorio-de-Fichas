from app.etl.normalizer import DEFAULT_MULTICLASS_PREREQS
from app.schemas.character import (
    ABILITIES,
    SKILL_ABILITY_MAP,
    CharacterSheetInput,
    ComputedAbility,
    ComputedAttack,
    ComputedCharacterSheet,
    ComputedSkill,
    ComputedSpellcasting,
)

# 5e/5.5e Multiclass & Full Caster Spell Slots Table (levels 1..20)
FULL_CASTER_SLOTS: dict[int, dict[str, int]] = {
    1: {"1": 2},
    2: {"1": 3},
    3: {"1": 4, "2": 2},
    4: {"1": 4, "2": 3},
    5: {"1": 4, "2": 3, "3": 2},
    6: {"1": 4, "2": 3, "3": 3},
    7: {"1": 4, "2": 3, "3": 3, "4": 1},
    8: {"1": 4, "2": 3, "3": 3, "4": 2},
    9: {"1": 4, "2": 3, "3": 3, "4": 3, "5": 1},
    10: {"1": 4, "2": 3, "3": 3, "4": 3, "5": 2},
    11: {"1": 4, "2": 3, "3": 3, "4": 3, "5": 2, "6": 1},
    12: {"1": 4, "2": 3, "3": 3, "4": 3, "5": 2, "6": 1},
    13: {"1": 4, "2": 3, "3": 3, "4": 3, "5": 2, "6": 1, "7": 1},
    14: {"1": 4, "2": 3, "3": 3, "4": 3, "5": 2, "6": 1, "7": 1},
    15: {"1": 4, "2": 3, "3": 3, "4": 3, "5": 2, "6": 1, "7": 1, "8": 1},
    16: {"1": 4, "2": 3, "3": 3, "4": 3, "5": 2, "6": 1, "7": 1, "8": 1},
    17: {"1": 4, "2": 3, "3": 3, "4": 3, "5": 2, "6": 1, "7": 1, "8": 1, "9": 1},
    18: {"1": 4, "2": 3, "3": 3, "4": 3, "5": 3, "6": 1, "7": 1, "8": 1, "9": 1},
    19: {"1": 4, "2": 3, "3": 3, "4": 3, "5": 3, "6": 2, "7": 1, "8": 1, "9": 1},
    20: {"1": 4, "2": 3, "3": 3, "4": 3, "5": 3, "6": 2, "7": 2, "8": 1, "9": 1},
}

# Warlock Pact Magic (level -> (slots_count, slot_level))
PACT_MAGIC_TABLE: dict[int, tuple[int, int]] = {
    1: (1, 1), 2: (2, 1), 3: (2, 2), 4: (2, 2),
    5: (2, 3), 6: (2, 3), 7: (2, 4), 8: (2, 4),
    9: (2, 5), 10: (2, 5), 11: (3, 5), 12: (3, 5),
    13: (3, 5), 14: (3, 5), 15: (3, 5), 16: (3, 5),
    17: (4, 5), 18: (4, 5), 19: (4, 5), 20: (4, 5),
}


def ability_modifier(score: int) -> int:
    return (score - 10) // 2


def _check_multiclass_req(scores: dict[str, int], req: dict) -> bool:
    if not req:
        return True
    if "or" in req:
        return any(_check_multiclass_req(scores, branch) for branch in req["or"])
    return all(scores.get(ab, 10) >= min_val for ab, min_val in req.items() if ab in ABILITIES)


def _compute_spellcasting(sheet: CharacterSheetInput, ability_mods: dict[str, int], pb: int) -> ComputedSpellcasting:
    caster_level = 0
    warlock_level = 0
    primary_ability: str | None = None

    for cls in sheet.classes:
        prog = cls.caster_progression
        if not prog:
            slug_base = cls.class_slug.split("-")[0].lower()
            if slug_base in ("bard", "cleric", "druid", "sorcerer", "wizard"):
                prog = "full"
            elif slug_base in ("paladin", "ranger"):
                prog = "half"
            elif slug_base == "warlock":
                prog = "pact"
            elif cls.subclass_slug and any(k in cls.subclass_slug for k in ("eldritch-knight", "arcane-trickster")):
                prog = "third"

        # D&D 5.5e (2024 PHB): Half-casters round UP when multiclassing; Third-casters round DOWN
        if prog == "full":
            caster_level += cls.level
        elif prog == "half":
            caster_level += (cls.level + 1) // 2
        elif prog == "third":
            caster_level += cls.level // 3
        elif prog == "pact":
            warlock_level += cls.level

        if cls.spellcasting_ability and not primary_ability:
            primary_ability = cls.spellcasting_ability.lower()

    if not primary_ability:
        for cls in sheet.classes:
            base = cls.class_slug.split("-")[0].lower()
            if base in ("wizard",):
                primary_ability = "int"
            elif base in ("cleric", "druid", "ranger"):
                primary_ability = "wis"
            elif base in ("bard", "paladin", "sorcerer", "warlock"):
                primary_ability = "cha"
            if primary_ability:
                break

    capped_level = min(20, caster_level)
    slots_max = dict(FULL_CASTER_SLOTS.get(capped_level, {}))
    pact_slots_max, pact_slot_level = PACT_MAGIC_TABLE.get(min(20, warlock_level), (0, 0))

    if primary_ability and primary_ability in ability_mods:
        mod = ability_mods[primary_ability]
        spell_attack = pb + mod + sheet.overrides.spell_attack_bonus
        spell_dc = 8 + pb + mod + sheet.overrides.spell_dc_bonus
    else:
        spell_attack = None
        spell_dc = None

    return ComputedSpellcasting(
        ability=primary_ability,
        spell_attack_bonus=spell_attack,
        spell_save_dc=spell_dc,
        slots_max=slots_max,
        pact_slots_max=pact_slots_max,
        pact_slot_level=pact_slot_level,
        caster_level=capped_level,
    )


def compute_character_sheet(
    sheet: CharacterSheetInput,
    species_speed: int = 30,
) -> ComputedCharacterSheet:
    level_total = sum(c.level for c in sheet.classes) or 1
    pb = (level_total - 1) // 4 + 2
    exhaustion_penalty = -2 * sheet.exhaustion_level

    # 1. Ability Scores & Modifiers
    scores: dict[str, int] = {}
    mods: dict[str, int] = {}
    for ab in ABILITIES:
        val = (
            sheet.base_abilities.get(ab, 10)
            + sheet.background_ability_bonuses.get(ab, 0)
            + sheet.feat_ability_bonuses.get(ab, 0)
            + sheet.overrides.ability_bonuses.get(ab, 0)
        )
        scores[ab] = max(1, min(30, val))
        mods[ab] = ability_modifier(scores[ab])

    # 2. Saving Throws
    computed_abilities: dict[str, ComputedAbility] = {}
    save_prof_set = {s.lower() for s in sheet.save_proficiencies}
    monk_level = sum(c.level for c in sheet.classes if c.class_slug.startswith("monk"))
    diamond_soul = monk_level >= 14

    for ab in ABILITIES:
        is_prof = ab in save_prof_set or diamond_soul
        save_bonus = mods[ab] + (pb if is_prof else 0) + exhaustion_penalty
        computed_abilities[ab] = ComputedAbility(
            score=scores[ab],
            modifier=mods[ab],
            save_bonus=save_bonus,
            save_proficient=is_prof,
        )

    # 3. Skills & Jack of All Trades
    bard_level = sum(c.level for c in sheet.classes if c.class_slug.startswith("bard"))
    has_joat = bard_level >= 2
    computed_skills: list[ComputedSkill] = []
    skill_bonus_map: dict[str, int] = {}

    for skill_name, gov_ab in SKILL_ABILITY_MAP.items():
        prof_lvl = sheet.skill_proficiencies.get(skill_name, 0)
        if prof_lvl >= 2:
            prof_add = pb * 2
        elif prof_lvl == 1:
            prof_add = pb
        elif has_joat:
            prof_add = pb // 2
        else:
            prof_add = 0
        bonus = mods[gov_ab] + prof_add + exhaustion_penalty
        skill_bonus_map[skill_name] = bonus
        computed_skills.append(
            ComputedSkill(
                name=skill_name,
                ability=gov_ab,
                proficiency_level=prof_lvl,
                bonus=bonus,
            )
        )

    # 4. Armor Class
    equipped_armor = None
    equipped_shield = None
    other_ac_bonus = 0
    for item in sheet.inventory:
        if not item.equipped:
            continue
        if item.item_type == "S":
            equipped_shield = item
        elif item.item_type in ("LA", "MA", "HA") and item.ac_base is not None:
            equipped_armor = item
        else:
            other_ac_bonus += item.ac_bonus

    if equipped_armor and equipped_armor.ac_base is not None:
        if equipped_armor.item_type == "LA":
            ac_val = equipped_armor.ac_base + mods["dex"] + equipped_armor.ac_bonus
            ac_desc = f"{equipped_armor.name} ({equipped_armor.ac_base}) + DES ({mods['dex']:+d})"
        elif equipped_armor.item_type == "MA":
            dex_cap = min(2, mods["dex"])
            ac_val = equipped_armor.ac_base + dex_cap + equipped_armor.ac_bonus
            ac_desc = f"{equipped_armor.name} ({equipped_armor.ac_base}) + DES máx 2 ({dex_cap:+d})"
        else:  # HA
            ac_val = equipped_armor.ac_base + equipped_armor.ac_bonus
            ac_desc = f"{equipped_armor.name} ({equipped_armor.ac_base})"
    else:
        barb_lvl = sum(c.level for c in sheet.classes if c.class_slug.startswith("barbarian"))
        sorc_draconic = any(
            c.subclass_slug and "draconic" in c.subclass_slug for c in sheet.classes
        )
        if barb_lvl > 0:
            ac_val = 10 + mods["dex"] + mods["con"]
            ac_desc = f"Defesa Sem Armadura Bárbaro (10 + DES + CON)"
        elif monk_level > 0 and not equipped_shield:
            ac_val = 10 + mods["dex"] + mods["wis"]
            ac_desc = f"Defesa Sem Armadura Monge (10 + DES + SAB)"
        elif sorc_draconic:
            ac_val = 10 + mods["dex"] + mods["cha"]
            ac_desc = f"Resiliência Dracônica (10 + DES + CAR)"
        else:
            ac_val = 10 + mods["dex"]
            ac_desc = "Sem armadura (10 + DES)"

    if equipped_shield:
        shield_val = (equipped_shield.ac_base or 2) + equipped_shield.ac_bonus
        ac_val += shield_val
        ac_desc += f" + {equipped_shield.name} ({shield_val:+d})"

    ac_val += other_ac_bonus + sheet.overrides.ac_bonus
    if other_ac_bonus or sheet.overrides.ac_bonus:
        ac_desc += f" + Bônus ({other_ac_bonus + sheet.overrides.ac_bonus:+d})"

    # 5. Hit Points & Hit Dice
    hp_max = 0
    hit_dice_total: dict[str, int] = {}
    is_first_class = True
    for cls in sheet.classes:
        die_key = f"d{cls.hit_die}"
        hit_dice_total[die_key] = hit_dice_total.get(die_key, 0) + cls.level
        avg_hp = (cls.hit_die // 2) + 1
        for lvl_idx in range(cls.level):
            if is_first_class and lvl_idx == 0:
                base_gain = cls.hit_die
            elif lvl_idx < len(cls.hp_rolls):
                base_gain = cls.hp_rolls[lvl_idx]
            else:
                base_gain = avg_hp
            hp_max += max(1, base_gain + mods["con"])
        is_first_class = False

    if not sheet.classes:
        hp_max = max(1, 8 + mods["con"])

    if any(f.startswith("tough-") or f == "tough" for f in sheet.feat_slugs):
        hp_max += 2 * level_total
    if sheet.species_slug and sheet.species_slug.startswith("dwarf"):
        hp_max += level_total
    hp_max = max(1, hp_max + sheet.overrides.max_hp_bonus)

    # 6. Speed & Initiative
    alert_bonus = pb if any(f.startswith("alert-") or f == "alert" for f in sheet.feat_slugs) else 0
    joat_init = (pb // 2) if has_joat else 0
    initiative = mods["dex"] + alert_bonus + joat_init + exhaustion_penalty + sheet.overrides.initiative_bonus
    speed = max(0, species_speed + sheet.overrides.speed_bonus - (5 * sheet.exhaustion_level))

    # 7. Attacks & Weapon Mastery
    mastery_set = {m.lower() for m in sheet.weapon_masteries}
    attacks: list[ComputedAttack] = []
    for item in sheet.inventory:
        if not item.damage and item.item_type not in ("M", "R"):
            continue
        props = [p.split("|")[0] for p in item.properties]
        if item.attack_ability_override and item.attack_ability_override in mods:
            atk_ab = item.attack_ability_override
        elif "F" in props:
            atk_ab = "dex" if mods["dex"] >= mods["str"] else "str"
        elif item.item_type == "R":
            atk_ab = "dex"
        else:
            atk_ab = "str"

        atk_mod = mods[atk_ab]
        atk_bonus = atk_mod + pb + exhaustion_penalty
        dmg_expr = item.damage or "1d4"
        if atk_mod != 0:
            dmg_expr = f"{dmg_expr}{atk_mod:+d}"

        item_slug_base = (item.item_slug or "").lower()
        item_name_slug = item.name.lower().replace(" ", "-")
        mastery_active = bool(item.mastery) and (
            item_slug_base in mastery_set
            or item_name_slug in mastery_set
            or any(m.lower() in mastery_set for m in item.mastery)
        )

        attacks.append(
            ComputedAttack(
                item_id=item.id,
                name=item.name,
                attack_bonus=atk_bonus,
                damage_expression=dmg_expr,
                damage_type=item.damage_type or "bludgeoning",
                properties=props,
                mastery=item.mastery,
                mastery_active=mastery_active,
            )
        )

    # 8. Multiclass checks
    multiclass_warnings: list[str] = []
    if len(sheet.classes) > 1:
        for cls in sheet.classes:
            base = cls.class_slug.split("-")[0].lower()
            req = DEFAULT_MULTICLASS_PREREQS.get(base)
            if req and not _check_multiclass_req(scores, req):
                multiclass_warnings.append(f"Pré-requisito de multiclasse não atendido para {cls.class_name or base.title()}")

    spellcasting = _compute_spellcasting(sheet, mods, pb)

    return ComputedCharacterSheet(
        level_total=level_total,
        proficiency_bonus=pb,
        abilities=computed_abilities,
        skills=computed_skills,
        passive_perception=10 + skill_bonus_map.get("perception", 0),
        passive_investigation=10 + skill_bonus_map.get("investigation", 0),
        passive_insight=10 + skill_bonus_map.get("insight", 0),
        armor_class=ac_val,
        ac_breakdown=ac_desc,
        initiative=initiative,
        speed=speed,
        hp_max=hp_max,
        hit_dice_total=hit_dice_total,
        attacks=attacks,
        spellcasting=spellcasting,
        exhaustion_penalty=exhaustion_penalty,
        attuned_count=sum(1 for i in sheet.inventory if i.attuned),
        total_weight=round(sum(i.weight * i.quantity for i in sheet.inventory), 2),
        multiclass_warnings=multiclass_warnings,
    )
