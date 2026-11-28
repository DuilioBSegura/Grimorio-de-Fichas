export type AbilityKey = "str" | "dex" | "con" | "int" | "wis" | "cha";

export interface User {
  id: string;
  username: string;
  email: string;
  is_admin: boolean;
  created_at: string;
}

export interface ClassLevelEntry {
  class_slug: string;
  class_name: string;
  subclass_slug?: string | null;
  subclass_name?: string;
  level: number;
  hit_die: number;
  caster_progression?: string | null;
  spellcasting_ability?: string | null;
  hp_rolls: number[];
}

export interface InventoryItem {
  id: string;
  item_slug?: string | null;
  name: string;
  quantity: number;
  weight: number;
  equipped: boolean;
  attuned: boolean;
  is_custom: boolean;
  item_type: string;
  ac_base?: number | null;
  ac_bonus: number;
  damage?: string | null;
  damage_type?: string | null;
  properties: string[];
  mastery: string[];
  attack_ability_override?: string | null;
  notes: string;
}

export interface ClassResource {
  id: string;
  name: string;
  max_uses: number;
  used: number;
  recharge: "short_rest" | "long_rest" | "manual";
}

export interface CurrencyPurse {
  cp: number;
  sp: number;
  ep: number;
  gp: number;
  pp: number;
}

export interface SheetOverrides {
  ac_bonus: number;
  max_hp_bonus: number;
  initiative_bonus: number;
  speed_bonus: number;
  spell_dc_bonus: number;
  spell_attack_bonus: number;
  ability_bonuses: Record<string, number>;
}

export interface CharacterSheetInput {
  species_slug?: string | null;
  species_name: string;
  background_slug?: string | null;
  background_name: string;
  classes: ClassLevelEntry[];
  base_abilities: Record<AbilityKey, number>;
  background_ability_bonuses: Record<string, number>;
  feat_ability_bonuses: Record<string, number>;
  feat_slugs: string[];
  skill_proficiencies: Record<string, number>;
  save_proficiencies: string[];
  languages: string[];
  tool_proficiencies: string[];
  armor_proficiencies: string[];
  weapon_proficiencies: string[];
  weapon_masteries: string[];
  prepared_spells: string[];
  inventory: InventoryItem[];
  currency: CurrencyPurse;
  hp_current: number;
  hp_temp: number;
  hit_dice_used: Record<string, number>;
  spell_slots_used: Record<string, number>;
  death_saves: { successes: number; failures: number };
  conditions: string[];
  exhaustion_level: number;
  heroic_inspiration: boolean;
  resources: ClassResource[];
  overrides: SheetOverrides;
  notes: string;
}

export interface ComputedAbility {
  score: number;
  modifier: number;
  save_bonus: number;
  save_proficient: boolean;
}

export interface ComputedSkill {
  name: string;
  ability: AbilityKey;
  proficiency_level: number;
  bonus: number;
}

export interface ComputedAttack {
  item_id: string;
  name: string;
  attack_bonus: number;
  damage_expression: string;
  damage_type: string;
  properties: string[];
  mastery: string[];
  mastery_active: boolean;
}

export interface ComputedSpellcasting {
  ability: string | null;
  spell_attack_bonus: number | null;
  spell_save_dc: number | null;
  slots_max: Record<string, number>;
  pact_slots_max: number;
  pact_slot_level: number;
  caster_level: number;
}

export interface ComputedCharacterSheet {
  level_total: number;
  proficiency_bonus: number;
  abilities: Record<AbilityKey, ComputedAbility>;
  skills: ComputedSkill[];
  passive_perception: number;
  passive_investigation: number;
  passive_insight: number;
  armor_class: number;
  ac_breakdown: string;
  initiative: number;
  speed: number;
  hp_max: number;
  hit_dice_total: Record<string, number>;
  attacks: ComputedAttack[];
  spellcasting: ComputedSpellcasting;
  exhaustion_penalty: number;
  attuned_count: number;
  total_weight: number;
  multiclass_warnings: string[];
}

export interface CharacterResponse {
  id: string;
  owner_id: string;
  campaign_id: string | null;
  name: string;
  level_total: number;
  version: number;
  can_edit: boolean;
  sheet_data: CharacterSheetInput;
  computed: ComputedCharacterSheet;
  created_at: string;
  updated_at: string;
}

export interface CharacterSummary {
  id: string;
  owner_id: string;
  campaign_id: string | null;
  name: string;
  level_total: number;
  classes_summary: string;
  species_name: string;
  hp_current: number;
  hp_max: number;
  armor_class: number;
  updated_at: string;
}

export interface CompendiumItem {
  slug: string;
  name: string;
  source: string;
  edition: string;
  search_meta: Record<string, unknown>;
  raw_data: Record<string, unknown>;
}

export interface DiceRollEvent {
  id?: string;
  campaign_id?: string;
  character_id?: string | null;
  character_name: string;
  username: string;
  label: string;
  expression: string;
  advantage_mode: "normal" | "advantage" | "disadvantage";
  rolls_detail: {
    expression: string;
    total: number;
    terms: Array<{
      type: "dice" | "flat";
      rolls?: number[];
      kept?: number[];
      value?: number;
      is_crit?: boolean;
      is_fumble?: boolean;
    }>;
  };
  total: number;
  created_at?: string;
}

export interface CampaignPublic {
  id: string;
  name: string;
  description: string;
  invite_code: string;
  dm_user_id: string;
  dm_username: string;
  is_dm: boolean;
  member_count: number;
  created_at: string;
}

export interface CampaignDetail extends CampaignPublic {
  members: Array<{ user_id: string; username: string; joined_at: string }>;
  characters: Array<{
    id: string;
    name: string;
    owner_id: string;
    owner_username: string;
    level_total: number;
    classes_summary: string;
    updated_at: string;
  }>;
  recent_rolls: DiceRollEvent[];
}

export interface LevelUpRequest {
  class_slug: string;
  class_name: string;
  subclass_slug?: string | null;
  subclass_name?: string;
  hit_die: number;
  caster_progression?: string | null;
  spellcasting_ability?: string | null;
  hp_roll?: number | null;
  ability_score_increases: Record<string, number>;
  feat_slug?: string | null;
  new_weapon_masteries: string[];
}

export interface RestRequest {
  rest_type: "short" | "long";
  hit_dice_rolls: Record<string, number[]>;
}
