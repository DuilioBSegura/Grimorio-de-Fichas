import type { AbilityKey } from "../types";

export const ABILITY_LABELS: Record<AbilityKey, string> = {
  str: "Força",
  dex: "Destreza",
  con: "Constituição",
  int: "Inteligência",
  wis: "Sabedoria",
  cha: "Carisma",
};

export const ABILITY_SHORT: Record<AbilityKey, string> = {
  str: "FOR",
  dex: "DES",
  con: "CON",
  int: "INT",
  wis: "SAB",
  cha: "CAR",
};

export const SKILL_LABELS: Record<string, string> = {
  acrobatics: "Acrobacia",
  animal_handling: "Adestrar Animais",
  arcana: "Arcanismo",
  athletics: "Atletismo",
  deception: "Enganação",
  history: "História",
  insight: "Intuição",
  intimidation: "Intimidação",
  investigation: "Investigação",
  medicine: "Medicina",
  nature: "Natureza",
  perception: "Percepção",
  performance: "Atuação",
  persuasion: "Persuasão",
  religion: "Religião",
  sleight_of_hand: "Prestidigitação",
  stealth: "Furtividade",
  survival: "Sobrevivência",
};

export const CONDITIONS_2024 = [
  "Blinded",
  "Charmed",
  "Deafened",
  "Frightened",
  "Grappled",
  "Incapacitated",
  "Invisible",
  "Paralyzed",
  "Petrified",
  "Poisoned",
  "Prone",
  "Restrained",
  "Stunned",
  "Unconscious",
];

export const WEAPON_MASTERY_INFO: Record<string, string> = {
  Cleave: "Ao acertar, pode atacar outra criatura a 1,5m do alvo (sem modificador no dano).",
  Graze: "Se errar o ataque, causa dano igual ao modificador do atributo de ataque.",
  Nick: "O ataque extra da propriedade Light pode ser feito como parte da Ação de Ataque.",
  Push: "Ao acertar, empurra uma criatura Grande ou menor até 3m (10 ft) para longe.",
  Sap: "Ao acertar, o alvo tem Desvantagem no próximo ataque antes do seu próximo turno.",
  Slow: "Ao acertar e causar dano, reduz o deslocamento do alvo em 3m (10 ft) até seu próximo turno.",
  Topple: "Ao acertar, força salvaguarda de CON (CD 8 + PB + mod) ou o alvo cai Caído (Prone).",
  Vex: "Ao acertar e causar dano, você tem Vantagem no próximo ataque contra o alvo até o fim do seu próximo turno.",
};

export const STANDARD_ARRAY = [15, 14, 13, 12, 10, 8];

export const POINT_BUY_COSTS: Record<number, number> = {
  8: 0,
  9: 1,
  10: 2,
  11: 3,
  12: 4,
  13: 5,
  14: 7,
  15: 9,
};

export function calculatePointBuySpent(abilities: Record<AbilityKey, number>): number {
  return (Object.values(abilities) as number[]).reduce((sum, score) => {
    return sum + (POINT_BUY_COSTS[score] ?? 99);
  }, 0);
}

export function formatMod(val: number): string {
  return val >= 0 ? `+${val}` : `${val}`;
}
