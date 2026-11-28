import { parseFiveEToolsInline } from "../../utils/fiveetoolsParser";
import { useDice } from "../dice/DiceContext";

interface InlineTextProps {
  text: string;
  campaignId?: string | null;
  characterId?: string | null;
  characterName?: string;
}

export function InlineFiveEText({ text, campaignId, characterId, characterName }: InlineTextProps) {
  const { rollDice } = useDice();
  const tokens = parseFiveEToolsInline(text);

  return (
    <>
      {tokens.map((tok, i) => {
        if (tok.type === "text") return <span key={i}>{tok.text}</span>;
        if (tok.type === "bold") return <strong key={i} className="font-semibold">{tok.text}</strong>;
        if (tok.type === "italic") return <em key={i} className="italic">{tok.text}</em>;
        if (tok.type === "roll") {
          return (
            <button
              key={i}
              type="button"
              onClick={() =>
                rollDice({
                  label: `Regra (${tok.text})`,
                  expression: tok.expression,
                  campaignId,
                  characterId,
                  characterName,
                })
              }
              className="mx-0.5 inline-flex items-center rounded border border-[var(--border-color)] bg-[var(--bg-subtle)] px-1.5 py-0.5 font-mono text-xs font-medium text-[var(--accent)] hover:underline"
              title={`Rolar ${tok.expression}`}
            >
              {tok.text}
            </button>
          );
        }
        return (
          <span
            key={i}
            className="font-medium underline decoration-dotted decoration-[var(--text-muted)] underline-offset-2"
            title={tok.tag}
          >
            {tok.text}
          </span>
        );
      })}
    </>
  );
}

interface EntryRendererProps {
  entries: unknown[];
  campaignId?: string | null;
  characterId?: string | null;
  characterName?: string;
}

export function EntryRenderer({ entries, campaignId, characterId, characterName }: EntryRendererProps) {
  if (!Array.isArray(entries)) return null;

  return (
    <div className="space-y-2 text-sm leading-relaxed">
      {entries.map((entry, idx) => {
        if (typeof entry === "string") {
          return (
            <p key={idx}>
              <InlineFiveEText
                text={entry}
                campaignId={campaignId}
                characterId={characterId}
                characterName={characterName}
              />
            </p>
          );
        }

        if (entry && typeof entry === "object") {
          const obj = entry as Record<string, unknown>;
          const type = String(obj.type ?? "entries");

          if (type === "list" && Array.isArray(obj.items)) {
            return (
              <ul key={idx} className="list-disc space-y-1 pl-5">
                {obj.items.map((item, j) => (
                  <li key={j}>
                    {typeof item === "string" ? (
                      <InlineFiveEText text={item} campaignId={campaignId} characterId={characterId} characterName={characterName} />
                    ) : (
                      <EntryRenderer entries={[item]} campaignId={campaignId} characterId={characterId} characterName={characterName} />
                    )}
                  </li>
                ))}
              </ul>
            );
          }

          if (type === "table" && Array.isArray(obj.rows)) {
            const cols = Array.isArray(obj.colLabels) ? obj.colLabels : [];
            return (
              <div key={idx} className="overflow-x-auto rounded border border-[var(--border-color)]">
                {typeof obj.caption === "string" && (
                  <div className="bg-[var(--bg-subtle)] px-3 py-1.5 text-xs font-semibold">{obj.caption}</div>
                )}
                <table className="w-full text-left text-xs">
                  {cols.length > 0 && (
                    <thead className="bg-[var(--bg-subtle)]">
                      <tr>
                        {cols.map((c, ci) => (
                          <th key={ci} className="px-2.5 py-1.5 font-semibold">{String(c)}</th>
                        ))}
                      </tr>
                    </thead>
                  )}
                  <tbody>
                    {obj.rows.map((row, ri) => (
                      <tr key={ri} className="border-t border-[var(--border-color)]">
                        {Array.isArray(row) &&
                          row.map((cell, ci) => (
                            <td key={ci} className="px-2.5 py-1.5">
                              {typeof cell === "string" ? (
                                <InlineFiveEText text={cell} campaignId={campaignId} characterId={characterId} characterName={characterName} />
                              ) : (
                                String((cell as Record<string, unknown>)?.entry ?? JSON.stringify(cell))
                              )}
                            </td>
                          ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            );
          }

          return (
            <div key={idx} className="space-y-1">
              {typeof obj.name === "string" && (
                <h4 className="font-semibold text-[var(--text-primary)]">{obj.name}</h4>
              )}
              {Array.isArray(obj.entries) && (
                <EntryRenderer
                  entries={obj.entries}
                  campaignId={campaignId}
                  characterId={characterId}
                  characterName={characterName}
                />
              )}
              {typeof obj.entry === "string" && (
                <p>
                  <InlineFiveEText
                    text={obj.entry}
                    campaignId={campaignId}
                    characterId={characterId}
                    characterName={characterName}
                  />
                </p>
              )}
            </div>
          );
        }

        return null;
      })}
    </div>
  );
}
