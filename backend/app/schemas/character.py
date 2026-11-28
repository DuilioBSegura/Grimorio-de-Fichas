import uuid
from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field

ABILITIES = ("str", "dex", "con", "int", "wis", "cha")

SKILL_ABILITY_MAP: dict[str, str] = {
    "acrobatics": "dex",
    "animal_handling": "wis",
    "arcana": "int",
    "athletics": "str",
    "deception": "cha",
    "history": "int",
    "insight": "wis",
    "intimidation": "cha",
    "investigation": "int",
    "medicine": "wis",
    "nature": "int",
    "perception": "wis",
    "performance": "cha",
    "persuasion": "cha",
    "religion": "int",
    "sleight_of_hand": "dex",
    "stealth": "dex",
    "survival": "wis",
}


class ClassLevelEntry(BaseModel):
    class_slug: str
    class_name: str = ""
    subclass_slug: str | None = None
    subclass_name: str = ""
    level: int = Field(ge=1, le=20)
    hit_die: int = Field(default=8, ge=6, le=12)
    caster_progression: str | None = None  # full | half | third | pact | None
    spellcasting_ability: str | None = None
    hp_rolls: list[int] = Field(default_factory=list)


class InventoryItem(BaseModel):
    id: str
    item_slug: str | None = None
    name: str
    quantity: int = Field(default=1, ge=0)
    weight: float = Field(default=0.0, ge=0.0)
    equipped: bool = False
    attuned: bool = False
    is_custom: bool = False
    item_type: str = ""  # LA, MA, HA, S, M, R, G
    ac_base: int | None = None
    ac_bonus: int = 0
    damage: str | None = None
    damage_type: str | None = None
    properties: list[str] = Field(default_factory=list)
    mastery: list[str] = Field(default_factory=list)
    attack_ability_override: str | None = None  # e.g. "cha" for Pact Weapon
    notes: str = ""


class ClassResource(BaseModel):
    id: str
    name: str
    max_uses: int = Field(default=1, ge=0)
    used: int = Field(default=0, ge=0)
    recharge: Literal["short_rest", "long_rest", "manual"] = "long_rest"


class DeathSaveState(BaseModel):
    successes: int = Field(default=0, ge=0, le=3)
    failures: int = Field(default=0, ge=0, le=3)


class CurrencyPurse(BaseModel):
    cp: int = Field(default=0, ge=0)
    sp: int = Field(default=0, ge=0)
    ep: int = Field(default=0, ge=0)
    gp: int = Field(default=0, ge=0)
    pp: int = Field(default=0, ge=0)


class SheetOverrides(BaseModel):
    ac_bonus: int = 0
    max_hp_bonus: int = 0
    initiative_bonus: int = 0
    speed_bonus: int = 0
    spell_dc_bonus: int = 0
    spell_attack_bonus: int = 0
    ability_bonuses: dict[str, int] = Field(default_factory=dict)


class CharacterSheetInput(BaseModel):
    species_slug: str | None = None
    species_name: str = ""
    background_slug: str | None = None
    background_name: str = ""
    classes: list[ClassLevelEntry] = Field(default_factory=list)
    base_abilities: dict[str, int] = Field(
        default_factory=lambda: {"str": 10, "dex": 10, "con": 10, "int": 10, "wis": 10, "cha": 10}
    )
    background_ability_bonuses: dict[str, int] = Field(default_factory=dict)
    feat_ability_bonuses: dict[str, int] = Field(default_factory=dict)
    feat_slugs: list[str] = Field(default_factory=list)
    skill_proficiencies: dict[str, int] = Field(default_factory=dict)
    save_proficiencies: list[str] = Field(default_factory=list)
    languages: list[str] = Field(default_factory=lambda: ["Common"])
    tool_proficiencies: list[str] = Field(default_factory=list)
    armor_proficiencies: list[str] = Field(default_factory=list)
    weapon_proficiencies: list[str] = Field(default_factory=list)
    weapon_masteries: list[str] = Field(default_factory=list)
    prepared_spells: list[str] = Field(default_factory=list)
    inventory: list[InventoryItem] = Field(default_factory=list)
    currency: CurrencyPurse = Field(default_factory=CurrencyPurse)
    hp_current: int = 10
    hp_temp: int = 0
    hit_dice_used: dict[str, int] = Field(default_factory=dict)
    spell_slots_used: dict[str, int] = Field(default_factory=dict)
    death_saves: DeathSaveState = Field(default_factory=DeathSaveState)
    conditions: list[str] = Field(default_factory=list)
    exhaustion_level: int = Field(default=0, ge=0, le=6)
    heroic_inspiration: bool = False
    resources: list[ClassResource] = Field(default_factory=list)
    overrides: SheetOverrides = Field(default_factory=SheetOverrides)
    notes: str = ""


class ComputedAbility(BaseModel):
    score: int
    modifier: int
    save_bonus: int
    save_proficient: bool


class ComputedSkill(BaseModel):
    name: str
    ability: str
    proficiency_level: int
    bonus: int


class ComputedAttack(BaseModel):
    item_id: str
    name: str
    attack_bonus: int
    damage_expression: str
    damage_type: str
    properties: list[str]
    mastery: list[str]
    mastery_active: bool


class ComputedSpellcasting(BaseModel):
    ability: str | None
    spell_attack_bonus: int | None
    spell_save_dc: int | None
    slots_max: dict[str, int]
    pact_slots_max: int
    pact_slot_level: int
    caster_level: int


class ComputedCharacterSheet(BaseModel):
    level_total: int
    proficiency_bonus: int
    abilities: dict[str, ComputedAbility]
    skills: list[ComputedSkill]
    passive_perception: int
    passive_investigation: int
    passive_insight: int
    armor_class: int
    ac_breakdown: str
    initiative: int
    speed: int
    hp_max: int
    hit_dice_total: dict[str, int]
    attacks: list[ComputedAttack]
    spellcasting: ComputedSpellcasting
    exhaustion_penalty: int
    attuned_count: int
    total_weight: float
    multiclass_warnings: list[str]


class CharacterCreateRequest(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    campaign_id: uuid.UUID | None = None
    sheet_data: CharacterSheetInput


class CharacterUpdateRequest(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=120)
    campaign_id: uuid.UUID | None = None
    version: int = Field(ge=1)
    sheet_data: CharacterSheetInput


class LevelUpRequest(BaseModel):
    class_slug: str
    class_name: str = ""
    subclass_slug: str | None = None
    subclass_name: str = ""
    hit_die: int = Field(default=8, ge=6, le=12)
    caster_progression: str | None = None
    spellcasting_ability: str | None = None
    hp_roll: int | None = None  # None = média fixa 5.5e
    ability_score_increases: dict[str, int] = Field(default_factory=dict)
    feat_slug: str | None = None
    new_weapon_masteries: list[str] = Field(default_factory=list)


class RestRequest(BaseModel):
    rest_type: Literal["short", "long"]
    hit_dice_rolls: dict[str, list[int]] = Field(default_factory=dict)  # {"d10": [7]}


class CharacterResponse(BaseModel):
    id: uuid.UUID
    owner_id: uuid.UUID
    campaign_id: uuid.UUID | None
    name: str
    level_total: int
    version: int
    can_edit: bool
    sheet_data: CharacterSheetInput
    computed: ComputedCharacterSheet
    created_at: datetime
    updated_at: datetime


class CharacterSummary(BaseModel):
    id: uuid.UUID
    owner_id: uuid.UUID
    campaign_id: uuid.UUID | None
    name: str
    level_total: int
    classes_summary: str
    species_name: str
    hp_current: int
    hp_max: int
    armor_class: int
    updated_at: datetime
