import React, { createContext, useContext, useState } from "react";
import { apiFetch } from "../../api/client";
import type { DiceRollEvent } from "../../types";

type AdvantageMode = "normal" | "advantage" | "disadvantage";

interface RollArgs {
  label: string;
  expression: string;
  campaignId?: string | null;
  characterId?: string | null;
  characterName?: string;
  advantageOverride?: AdvantageMode;
}

interface DiceContextValue {
  advantageMode: AdvantageMode;
  setAdvantageMode: (mode: AdvantageMode) => void;
  history: DiceRollEvent[];
  isRolling: boolean;
  trayOpen: boolean;
  setTrayOpen: (open: boolean) => void;
  rollDice: (args: RollArgs) => Promise<DiceRollEvent | null>;
  pushExternalRoll: (roll: DiceRollEvent) => void;
}

const DiceContext = createContext<DiceContextValue | null>(null);

export function DiceProvider({ children }: { children: React.ReactNode }) {
  const [advantageMode, setAdvantageMode] = useState<AdvantageMode>("normal");
  const [history, setHistory] = useState<DiceRollEvent[]>([]);
  const [isRolling, setIsRolling] = useState(false);
  const [trayOpen, setTrayOpen] = useState(false);

  const pushExternalRoll = (roll: DiceRollEvent) => {
    setHistory((prev) => {
      if (roll.id && prev.some((p) => p.id === roll.id)) return prev;
      return [roll, ...prev].slice(0, 30);
    });
  };

  const rollDice = async ({
    label,
    expression,
    campaignId,
    characterId,
    characterName = "",
    advantageOverride,
  }: RollArgs): Promise<DiceRollEvent | null> => {
    setIsRolling(true);
    try {
      const mode = advantageOverride ?? advantageMode;
      const endpoint = campaignId ? `/api/campaigns/${campaignId}/roll` : "/api/dice/roll";
      const result = await apiFetch<DiceRollEvent>(endpoint, {
        method: "POST",
        body: JSON.stringify({
          label,
          expression,
          advantage_mode: mode,
          character_id: characterId ?? null,
          character_name: characterName,
        }),
      });
      pushExternalRoll(result);
      setTrayOpen(true);
      return result;
    } catch {
      return null;
    } finally {
      setIsRolling(false);
    }
  };

  return (
    <DiceContext.Provider
      value={{
        advantageMode,
        setAdvantageMode,
        history,
        isRolling,
        trayOpen,
        setTrayOpen,
        rollDice,
        pushExternalRoll,
      }}
    >
      {children}
    </DiceContext.Provider>
  );
}

export function useDice() {
  const ctx = useContext(DiceContext);
  if (!ctx) throw new Error("useDice must be used inside DiceProvider");
  return ctx;
}
