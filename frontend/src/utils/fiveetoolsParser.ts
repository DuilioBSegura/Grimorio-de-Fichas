export type FiveEToken =
  | { type: "text"; text: string }
  | { type: "roll"; text: string; expression: string; tag: string }
  | { type: "ref"; text: string; tag: string }
  | { type: "bold"; text: string }
  | { type: "italic"; text: string };

const TAG_RE = /\{@([a-zA-Z0-9]+)\s+([^}]+)\}/g;

/**
 * Safely parse 5etools inline markup like `{@damage 1d8}`, `{@spell Fireball|XPHB}`,
 * `{@hit +5}`, `{@dc 14}`, `{@condition Prone|XPHB}` into typed tokens (no raw HTML).
 */
export function parseFiveEToolsInline(input: string): FiveEToken[] {
  const tokens: FiveEToken[] = [];
  let lastIndex = 0;

  for (const match of input.matchAll(TAG_RE)) {
    const idx = match.index ?? 0;
    if (idx > lastIndex) {
      tokens.push({ type: "text", text: input.slice(lastIndex, idx) });
    }
    const tag = match[1].toLowerCase();
    const body = match[2];
    const parts = body.split("|");
    const display = parts[0].trim();

    if (tag === "damage" || tag === "dice") {
      tokens.push({ type: "roll", text: display, expression: display, tag });
    } else if (tag === "hit") {
      const mod = display.startsWith("+") || display.startsWith("-") ? display : `+${display}`;
      tokens.push({ type: "roll", text: mod, expression: `1d20${mod}`, tag });
    } else if (tag === "d20") {
      const mod = display.startsWith("+") || display.startsWith("-") ? display : `+${display}`;
      tokens.push({ type: "roll", text: mod, expression: `1d20${mod}`, tag });
    } else if (tag === "b" || tag === "bold") {
      tokens.push({ type: "bold", text: display });
    } else if (tag === "i" || tag === "italic") {
      tokens.push({ type: "italic", text: display });
    } else if (tag === "dc") {
      tokens.push({ type: "bold", text: `DC ${display}` });
    } else {
      tokens.push({ type: "ref", text: display, tag });
    }

    lastIndex = idx + match[0].length;
  }

  if (lastIndex < input.length) {
    tokens.push({ type: "text", text: input.slice(lastIndex) });
  }
  return tokens;
}
