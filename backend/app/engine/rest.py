from app.engine.calculator import compute_character_sheet
from app.schemas.character import CharacterSheetInput, RestRequest


def apply_rest(
    sheet: CharacterSheetInput,
    rest_req: RestRequest,
    species_speed: int = 30,
) -> CharacterSheetInput:
    """Apply D&D 5.5e Short Rest or Long Rest state transitions."""
    updated = sheet.model_copy(deep=True)
    computed = compute_character_sheet(updated, species_speed=species_speed)
    con_mod = computed.abilities["con"].modifier

    if rest_req.rest_type == "short":
        # Spend requested Hit Dice and heal
        total_heal = 0
        for die_key, rolls in rest_req.hit_dice_rolls.items():
            max_dice = computed.hit_dice_total.get(die_key, 0)
            used_dice = updated.hit_dice_used.get(die_key, 0)
            available = max(0, max_dice - used_dice)
            spent = min(available, len(rolls))
            if spent > 0:
                updated.hit_dice_used[die_key] = used_dice + spent
                for r in rolls[:spent]:
                    total_heal += max(0, r + con_mod)

        if total_heal > 0:
            updated.hp_current = min(computed.hp_max, updated.hp_current + total_heal)

        # Restore short-rest resources and Warlock Pact Magic slots
        for res in updated.resources:
            if res.recharge == "short_rest":
                res.used = 0
        updated.spell_slots_used.pop("pact", None)
        return updated

    # Long Rest (D&D 5.5e 2024 rules)
    updated.hp_current = computed.hp_max
    updated.hp_temp = 0
    updated.death_saves.successes = 0
    updated.death_saves.failures = 0

    # Restore up to half total Hit Dice (min 1)
    to_recover = max(1, computed.level_total // 2)
    for die_key in sorted(updated.hit_dice_used.keys()):
        if to_recover <= 0:
            break
        used = updated.hit_dice_used.get(die_key, 0)
        if used > 0:
            recovered = min(used, to_recover)
            updated.hit_dice_used[die_key] = used - recovered
            to_recover -= recovered

    # Clear all spell slots & recharge short/long rest resources
    updated.spell_slots_used = {}
    for res in updated.resources:
        if res.recharge in ("short_rest", "long_rest"):
            res.used = 0

    # 2024 PHB: Long Rest reduces Exhaustion level by 1
    if updated.exhaustion_level > 0:
        updated.exhaustion_level -= 1

    return updated
