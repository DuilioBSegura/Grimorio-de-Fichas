import { Dices, ChevronDown, ChevronUp } from "lucide-react";
import { useState } from "react";
import { useDice } from "./DiceContext";

const QUICK_DICE = ["1d4", "1d6", "1d8", "1d10", "1d12", "1d20", "1d100"];

export function DiceDrawer({
  campaignId,
  characterId,
  characterName,
}: {
  campaignId?: string | null;
  characterId?: string | null;
  characterName?: string;
}) {
  const { advantageMode, setAdvantageMode, history, trayOpen, setTrayOpen, rollDice, isRolling } = useDice();
  const [customExpr, setCustomExpr] = useState("1d20");

  const handleCustomRoll = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customExpr.trim()) return;
    rollDice({
      label: "Rolagem Livre",
      expression: customExpr.trim(),
      campaignId,
      characterId,
      characterName,
    });
  };

  return (
    <div className="fixed right-4 bottom-4 z-40 w-80 max-w-[calc(100vw-2rem)]">
      <div className="overflow-hidden rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface)] shadow-lg">
        <button
          type="button"
          onClick={() => setTrayOpen(!trayOpen)}
          className="flex w-full items-center justify-between px-3.5 py-2.5 text-sm font-semibold hover:bg-[var(--bg-subtle)]"
        >
          <span className="flex items-center gap-2">
            <Dices className="h-4 w-4 text-[var(--accent)]" />
            Rolador de Dados
            {history[0] && (
              <span className="rounded bg-[var(--bg-subtle)] px-1.5 py-0.5 font-mono text-xs">
                {history[0].total}
              </span>
            )}
          </span>
          {trayOpen ? <ChevronDown className="h-4 w-4" /> : <ChevronUp className="h-4 w-4" />}
        </button>

        {trayOpen && (
          <div className="space-y-3 border-t border-[var(--border-color)] p-3">
            <div className="grid grid-cols-3 gap-1 rounded-lg bg-[var(--bg-subtle)] p-1 text-xs">
              {(
                [
                  ["normal", "Normal"],
                  ["advantage", "Vantagem"],
                  ["disadvantage", "Desvant."],
                ] as const
              ).map(([mode, label]) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setAdvantageMode(mode)}
                  className={`rounded-md py-1 font-medium transition ${
                    advantageMode === mode
                      ? "bg-[var(--accent)] text-white"
                      : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap gap-1.5">
              {QUICK_DICE.map((die) => (
                <button
                  key={die}
                  type="button"
                  disabled={isRolling}
                  onClick={() =>
                    rollDice({
                      label: die.toUpperCase(),
                      expression: die,
                      campaignId,
                      characterId,
                      characterName,
                    })
                  }
                  className="rounded-md border border-[var(--border-color)] bg-[var(--bg-subtle)] px-2 py-1 font-mono text-xs font-medium hover:border-[var(--accent)]"
                >
                  {die.replace("1", "")}
                </button>
              ))}
            </div>

            <form onSubmit={handleCustomRoll} className="flex gap-1.5">
              <input
                value={customExpr}
                onChange={(e) => setCustomExpr(e.target.value)}
                placeholder="Ex: 2d6+4"
                className="w-full rounded-md border border-[var(--border-color)] bg-transparent px-2.5 py-1 font-mono text-xs outline-none focus:border-[var(--accent)]"
              />
              <button
                type="submit"
                disabled={isRolling}
                className="rounded-md bg-[var(--accent)] px-3 py-1 text-xs font-semibold text-white hover:bg-[var(--accent-hover)]"
              >
                Rolar
              </button>
            </form>

            <div className="max-h-48 space-y-1.5 overflow-y-auto pr-1">
              {history.length === 0 ? (
                <p className="text-center text-xs text-[var(--text-muted)]">Nenhuma rolagem nesta sessão.</p>
              ) : (
                history.map((r, i) => (
                  <div
                    key={r.id ?? `${r.label}-${i}`}
                    className="flex items-center justify-between rounded-md border border-[var(--border-color)] bg-[var(--bg-page)] px-2.5 py-1.5 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="truncate font-medium">
                        {r.label}
                        {r.advantage_mode !== "normal" && (
                          <span className="ml-1 text-[10px] text-[var(--text-muted)]">
                            ({r.advantage_mode === "advantage" ? "VAN" : "DES"})
                          </span>
                        )}
                      </div>
                      <div className="truncate font-mono text-[10px] text-[var(--text-muted)]">
                        {r.expression} →{" "}
                        {r.rolls_detail.terms
                          .map((t) => (t.type === "dice" ? `[${(t.rolls ?? []).join(",")}]` : `${t.value}`))
                          .join(" ")}
                      </div>
                    </div>
                    <span className="ml-2 font-mono text-base font-bold text-[var(--accent)]">{r.total}</span>
                  </div>
                ))
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
