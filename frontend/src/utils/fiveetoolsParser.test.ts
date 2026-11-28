import { describe, expect, it } from "vitest";
import { parseFiveEToolsInline } from "./fiveetoolsParser";
import { calculatePointBuySpent } from "./dnd";

describe("parseFiveEToolsInline", () => {
  it("parses damage, hit, dc, and spell references safely", () => {
    const tokens = parseFiveEToolsInline(
      "Deals {@damage 2d6} fire damage on a failed {@dc 14} save, or {@hit +5} via {@spell Fireball|XPHB}."
    );
    expect(tokens.some((t) => t.type === "roll" && t.expression === "2d6")).toBe(true);
    expect(tokens.some((t) => t.type === "bold" && t.text === "DC 14")).toBe(true);
    expect(tokens.some((t) => t.type === "roll" && t.expression === "1d20+5")).toBe(true);
    expect(tokens.some((t) => t.type === "ref" && t.text === "Fireball")).toBe(true);
  });
});

describe("calculatePointBuySpent", () => {
  it("computes standard 27-point array accurately", () => {
    const spent = calculatePointBuySpent({
      str: 15,
      dex: 14,
      con: 13,
      int: 12,
      wis: 10,
      cha: 8,
    });
    expect(spent).toBe(9 + 7 + 5 + 4 + 2 + 0);
    expect(spent).toBe(27);
  });
});
