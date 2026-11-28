import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { X, Plus } from "lucide-react";
import { apiFetch } from "../../api/client";
import { EntryRenderer } from "../fiveetools/EntryRenderer";
import type {
  AbilityKey,
  CharacterSheetInput,
  CompendiumItem,
  InventoryItem,
  LevelUpRequest,
  RestRequest,
} from "../../types";
import { ABILITY_SHORT } from "../../utils/dnd";

export function LevelUpModal({
  sheet,
  onClose,
  onSubmit,
}: {
  sheet: CharacterSheetInput;
  onClose: () => void;
  onSubmit: (req: LevelUpRequest) => Promise<void>;
}) {
  const { data: classesRes } = useQuery<{ items: CompendiumItem[] }>({
    queryKey: ["compendium", "class"],
    queryFn: () => apiFetch("/api/compendium/class?limit=50"),
  });
  const { data: featsRes } = useQuery<{ items: CompendiumItem[] }>({
    queryKey: ["compendium", "feat"],
    queryFn: () => apiFetch("/api/compendium/feat?limit=150"),
  });

  const existingFirst = sheet.classes[0];
  const [classSlug, setClassSlug] = useState(existingFirst?.class_slug ?? "fighter-xphb");
  const [hpMode, setHpMode] = useState<"avg" | "roll">("avg");
  const [hpRoll, setHpRoll] = useState(6);
  const [asiAb, setAsiAb] = useState<AbilityKey | "">("");
  const [asiVal, setAsiVal] = useState(2);
  const [featSlug, setFeatSlug] = useState("");
  const [saving, setSaving] = useState(false);

  const selectedCompClass = classesRes?.items.find((c) => c.slug === classSlug);
  const existingCls = sheet.classes.find((c) => c.class_slug === classSlug);
  const hitDie = existingCls?.hit_die ?? Number(selectedCompClass?.search_meta.hit_die ?? 8);
  const className =
    existingCls?.class_name ?? selectedCompClass?.name ?? classSlug.split("-")[0].toUpperCase();

  const handleConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onSubmit({
        class_slug: classSlug,
        class_name: className,
        hit_die: hitDie,
        caster_progression:
          existingCls?.caster_progression ??
          ((selectedCompClass?.search_meta.caster_progression as string | null) ?? null),
        spellcasting_ability:
          existingCls?.spellcasting_ability ??
          ((selectedCompClass?.search_meta.spellcasting_ability as string | null) ?? null),
        hp_roll: hpMode === "roll" ? hpRoll : null,
        ability_score_increases: asiAb ? { [asiAb]: asiVal } : {},
        feat_slug: featSlug || null,
        new_weapon_masteries: [],
      });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="w-full max-w-md rounded-2xl border border-[var(--border-color)] bg-[var(--bg-surface)] p-5 shadow-xl">
        <div className="mb-4 flex items-center justify-between">
          <h3 className="text-base font-bold">Subir de Nível (5.5e)</h3>
          <button type="button" onClick={onClose}>
            <X className="h-4 w-4" />
          </button>
        </div>
        <form onSubmit={handleConfirm} className="space-y-3.5 text-sm">
          <div>
            <label className="mb-1 block text-xs text-[var(--text-muted)]">Classe (ou Multiclasse)</label>
            <select
              value={classSlug}
              onChange={(e) => setClassSlug(e.target.value)}
              className="w-full rounded-lg border border-[var(--border-color)] bg-[var(--bg-surface)] px-3 py-2 text-sm"
            >
              {sheet.classes.map((c) => (
                <option key={c.class_slug} value={c.class_slug}>
                  {c.class_name || c.class_slug} (Atual: {c.level} → {c.level + 1})
                </option>
              ))}
              {classesRes?.items
                .filter((c) => !sheet.classes.some((x) => x.class_slug === c.slug))
                .map((c) => (
                  <option key={c.slug} value={c.slug}>
                    + Multiclasse: {c.name} (Nível 1)
                  </option>
                ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs text-[var(--text-muted)]">Pontos de Vida (d{hitDie})</label>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setHpMode("avg")}
                className={`flex-1 rounded-lg border py-1.5 text-xs font-medium ${
                  hpMode === "avg" ? "border-[var(--accent)] bg-[var(--accent)]/10" : "border-[var(--border-color)]"
                }`}
              >
                Média Fixa ({Math.floor(hitDie / 2) + 1})
              </button>
              <button
                type="button"
                onClick={() => setHpMode("roll")}
                className={`flex-1 rounded-lg border py-1.5 text-xs font-medium ${
                  hpMode === "roll" ? "border-[var(--accent)] bg-[var(--accent)]/10" : "border-[var(--border-color)]"
                }`}
              >
                Rolado
              </button>
            </div>
            {hpMode === "roll" && (
              <input
                type="number"
                min={1}
                max={hitDie}
                value={hpRoll}
                onChange={(e) => setHpRoll(Number(e.target.value) || 1)}
                className="mt-2 w-full rounded-lg border border-[var(--border-color)] bg-transparent px-3 py-1.5 font-mono text-sm"
              />
            )}
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="mb-1 block text-xs text-[var(--text-muted)]">Aumento de Atributo (ASI)</label>
              <select
                value={asiAb}
                onChange={(e) => setAsiAb(e.target.value as AbilityKey | "")}
                className="w-full rounded-lg border border-[var(--border-color)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs"
              >
                <option value="">Nenhum</option>
                {(Object.keys(ABILITY_SHORT) as AbilityKey[]).map((ab) => (
                  <option key={ab} value={ab}>
                    {ABILITY_SHORT[ab]}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs text-[var(--text-muted)]">Valor (+1 / +2)</label>
              <input
                type="number"
                min={1}
                max={2}
                disabled={!asiAb}
                value={asiVal}
                onChange={(e) => setAsiVal(Number(e.target.value) || 1)}
                className="w-full rounded-lg border border-[var(--border-color)] bg-transparent px-2.5 py-1.5 font-mono text-xs disabled:opacity-40"
              />
            </div>
          </div>

          {featsRes?.items.length ? (
            <div>
              <label className="mb-1 block text-xs text-[var(--text-muted)]">Talento (Opcional)</label>
              <select
                value={featSlug}
                onChange={(e) => setFeatSlug(e.target.value)}
                className="w-full rounded-lg border border-[var(--border-color)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs"
              >
                <option value="">Nenhum</option>
                {featsRes.items.map((f) => (
                  <option key={f.slug} value={f.slug}>
                    {f.name}
                  </option>
                ))}
              </select>
            </div>
          ) : null}

          <button
            type="submit"
            disabled={saving}
            className="w-full rounded-lg bg-[var(--accent)] py-2 text-xs font-semibold text-white hover:bg-[var(--accent-hover)]"
          >
            {saving ? "Aplicando..." : "Confirmar Level Up"}
          </button>
        </form>
      </div>
    </div>
  );
}

export function ShortRestModal({
  hitDiceTotal,
  hitDiceUsed,
  conMod,
  onClose,
  onSubmit,
}: {
  hitDiceTotal: Record<string, number>;
  hitDiceUsed: Record<string, number>;
  conMod: number;
  onClose: () => void;
  onSubmit: (req: RestRequest) => Promise<void>;
}) {
  const [diceToSpend, setDiceToSpend] = useState<Record<string, number>>({});
  const [saving, setSaving] = useState(false);

  const handleConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const rolls: Record<string, number[]> = {};
      for (const [dieKey, count] of Object.entries(diceToSpend)) {
        if (count <= 0) continue;
        const sides = Number(dieKey.replace("d", "")) || 8;
        rolls[dieKey] = Array.from({ length: count }, () => Math.floor(Math.random() * sides) + 1);
      }
      await onSubmit({ rest_type: "short", hit_dice_rolls: rolls });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="w-full max-w-sm rounded-2xl border border-[var(--border-color)] bg-[var(--bg-surface)] p-5 shadow-xl">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-base font-bold">Descanso Curto</h3>
          <button type="button" onClick={onClose}>
            <X className="h-4 w-4" />
          </button>
        </div>
        <p className="mb-3 text-xs text-[var(--text-muted)]">
          Recupera recursos de descanso curto, Pact Magic e permite gastar Dados de Vida (+{conMod} CON por dado).
        </p>
        <form onSubmit={handleConfirm} className="space-y-3">
          {Object.entries(hitDiceTotal).map(([dieKey, total]) => {
            const avail = Math.max(0, total - (hitDiceUsed[dieKey] ?? 0));
            return (
              <div key={dieKey} className="flex items-center justify-between text-xs">
                <span>
                  Dado <strong>{dieKey}</strong> ({avail}/{total} disponíveis)
                </span>
                <input
                  type="number"
                  min={0}
                  max={avail}
                  value={diceToSpend[dieKey] ?? 0}
                  onChange={(e) =>
                    setDiceToSpend((prev) => ({ ...prev, [dieKey]: Number(e.target.value) || 0 }))
                  }
                  className="w-16 rounded border border-[var(--border-color)] bg-transparent px-2 py-1 font-mono"
                />
              </div>
            );
          })}
          <button
            type="submit"
            disabled={saving}
            className="w-full rounded-lg bg-[var(--accent)] py-2 text-xs font-semibold text-white"
          >
            {saving ? "Descansando..." : "Finalizar Descanso Curto"}
          </button>
        </form>
      </div>
    </div>
  );
}

export function AddItemModal({
  onClose,
  onAdd,
}: {
  onClose: () => void;
  onAdd: (item: InventoryItem) => void;
}) {
  const [tab, setTab] = useState<"compendium" | "custom">("compendium");
  const [search, setSearch] = useState("");
  const [customName, setCustomName] = useState("");
  const [customType, setCustomType] = useState("M");
  const [customDmg, setCustomDmg] = useState("");
  const [customAc, setCustomAc] = useState("");
  const [customMastery, setCustomMastery] = useState("");

  const { data: itemsRes } = useQuery<{ items: CompendiumItem[] }>({
    queryKey: ["compendium", "item", search],
    queryFn: () => apiFetch(`/api/compendium/item?q=${encodeURIComponent(search)}&limit=40`),
    enabled: tab === "compendium",
  });

  const handleAddCompendium = (ci: CompendiumItem) => {
    const raw = ci.raw_data;
    onAdd({
      id: `item-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      item_slug: ci.slug,
      name: ci.name,
      quantity: 1,
      weight: Number(raw.weight ?? 0),
      equipped: false,
      attuned: false,
      is_custom: false,
      item_type: String(ci.search_meta.type ?? "G"),
      ac_base: ci.search_meta.ac ? Number(ci.search_meta.ac) : null,
      ac_bonus: 0,
      damage: raw.dmg1 ? String(raw.dmg1) : raw.damage ? String(raw.damage) : null,
      damage_type: raw.dmgType ? String(raw.dmgType) : null,
      properties: Array.isArray(raw.property) ? (raw.property as string[]) : [],
      mastery: Array.isArray(ci.search_meta.mastery) ? (ci.search_meta.mastery as string[]) : [],
      notes: "",
    });
    onClose();
  };

  const handleAddCustom = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customName.trim()) return;
    onAdd({
      id: `custom-${Date.now()}`,
      name: customName.trim(),
      quantity: 1,
      weight: 0,
      equipped: true,
      attuned: false,
      is_custom: true,
      item_type: customType,
      ac_base: customAc ? Number(customAc) : null,
      ac_bonus: 0,
      damage: customDmg.trim() || null,
      damage_type: customDmg.trim() ? "slashing" : null,
      properties: [],
      mastery: customMastery ? [customMastery] : [],
      notes: "",
    });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="w-full max-w-lg rounded-2xl border border-[var(--border-color)] bg-[var(--bg-surface)] p-5 shadow-xl">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-base font-bold">Adicionar Item</h3>
          <button type="button" onClick={onClose}>
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mb-3 grid grid-cols-2 rounded-lg bg-[var(--bg-subtle)] p-1 text-xs">
          <button
            type="button"
            onClick={() => setTab("compendium")}
            className={`rounded py-1 font-medium ${tab === "compendium" ? "bg-[var(--bg-surface)]" : ""}`}
          >
            Catálogo 5etools
          </button>
          <button
            type="button"
            onClick={() => setTab("custom")}
            className={`rounded py-1 font-medium ${tab === "custom" ? "bg-[var(--bg-surface)]" : ""}`}
          >
            Item Customizado
          </button>
        </div>

        {tab === "compendium" ? (
          <div className="space-y-2.5">
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar arma, armadura ou equipamento..."
              className="w-full rounded-lg border border-[var(--border-color)] bg-transparent px-3 py-1.5 text-xs outline-none focus:border-[var(--accent)]"
            />
            <div className="max-h-64 space-y-1.5 overflow-y-auto">
              {(itemsRes?.items ?? []).map((it) => (
                <div
                  key={it.slug}
                  className="flex items-center justify-between rounded-lg border border-[var(--border-color)] px-3 py-2 text-xs"
                >
                  <div>
                    <div className="font-semibold">{it.name}</div>
                    <div className="text-[11px] text-[var(--text-muted)]">
                      {String(it.search_meta.type ?? "Item")}
                      {it.search_meta.ac ? ` · CA ${it.search_meta.ac}` : ""}
                      {Array.isArray(it.search_meta.mastery) && it.search_meta.mastery.length
                        ? ` · Mastery: ${it.search_meta.mastery.join(", ")}`
                        : ""}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleAddCompendium(it)}
                    className="inline-flex items-center gap-1 rounded bg-[var(--accent)] px-2.5 py-1 text-[11px] font-semibold text-white"
                  >
                    <Plus className="h-3 w-3" /> Add
                  </button>
                </div>
              ))}
              {itemsRes?.items.length === 0 && (
                <p className="py-4 text-center text-xs text-[var(--text-muted)]">
                  Nenhum item encontrado. Use a aba "Item Customizado" se o compêndio ainda não foi importado.
                </p>
              )}
            </div>
          </div>
        ) : (
          <form onSubmit={handleAddCustom} className="space-y-3 text-xs">
            <input
              required
              value={customName}
              onChange={(e) => setCustomName(e.target.value)}
              placeholder="Nome do item (ex: Longsword +1, Ring of Protection)"
              className="w-full rounded-lg border border-[var(--border-color)] bg-transparent px-3 py-2"
            />
            <div className="grid grid-cols-2 gap-2">
              <select
                value={customType}
                onChange={(e) => setCustomType(e.target.value)}
                className="rounded-lg border border-[var(--border-color)] bg-[var(--bg-surface)] px-2.5 py-2"
              >
                <option value="M">Arma Corpo a Corpo</option>
                <option value="R">Arma à Distância</option>
                <option value="LA">Armadura Leve</option>
                <option value="MA">Armadura Média</option>
                <option value="HA">Armadura Pesada</option>
                <option value="S">Escudo</option>
                <option value="G">Equipamento / Outro</option>
              </select>
              <input
                value={customDmg}
                onChange={(e) => setCustomDmg(e.target.value)}
                placeholder="Dano (ex: 1d8)"
                className="rounded-lg border border-[var(--border-color)] bg-transparent px-3 py-2 font-mono"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="number"
                value={customAc}
                onChange={(e) => setCustomAc(e.target.value)}
                placeholder="CA Base (armadura/escudo)"
                className="rounded-lg border border-[var(--border-color)] bg-transparent px-3 py-2 font-mono"
              />
              <input
                value={customMastery}
                onChange={(e) => setCustomMastery(e.target.value)}
                placeholder="Mastery (ex: Sap, Vex)"
                className="rounded-lg border border-[var(--border-color)] bg-transparent px-3 py-2"
              />
            </div>
            <button type="submit" className="w-full rounded-lg bg-[var(--accent)] py-2 font-semibold text-white">
              Adicionar Item Customizado
            </button>
          </form>
        )}
      </div>
    </div>
  );
}

export function SpellPickerModal({
  preparedSlugs,
  onToggleSpell,
  onClose,
}: {
  preparedSlugs: string[];
  onToggleSpell: (slug: string) => void;
  onClose: () => void;
}) {
  const [search, setSearch] = useState("");
  const [level, setLevel] = useState<string>("");
  const [previewSpell, setPreviewSpell] = useState<CompendiumItem | null>(null);

  const { data: spellsRes } = useQuery<{ items: CompendiumItem[] }>({
    queryKey: ["compendium", "spell", search, level],
    queryFn: () =>
      apiFetch(
        `/api/compendium/spell?q=${encodeURIComponent(search)}${level !== "" ? `&level=${level}` : ""}&limit=50`
      ),
  });

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="w-full max-w-2xl rounded-2xl border border-[var(--border-color)] bg-[var(--bg-surface)] p-5 shadow-xl">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-base font-bold">Grimório 5.5e (Compêndio)</h3>
          <button type="button" onClick={onClose}>
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mb-3 flex gap-2">
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar magia..."
            className="w-full rounded-lg border border-[var(--border-color)] bg-transparent px-3 py-1.5 text-xs outline-none focus:border-[var(--accent)]"
          />
          <select
            value={level}
            onChange={(e) => setLevel(e.target.value)}
            className="rounded-lg border border-[var(--border-color)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs"
          >
            <option value="">Todos círculos</option>
            {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((l) => (
              <option key={l} value={String(l)}>
                {l === 0 ? "Truque (0)" : `${l}º Círculo`}
              </option>
            ))}
          </select>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="max-h-72 space-y-1.5 overflow-y-auto pr-1">
            {(spellsRes?.items ?? []).map((sp) => {
              const active = preparedSlugs.includes(sp.slug);
              return (
                <div
                  key={sp.slug}
                  className="flex items-center justify-between rounded-lg border border-[var(--border-color)] px-2.5 py-1.5 text-xs"
                >
                  <button
                    type="button"
                    onClick={() => setPreviewSpell(sp)}
                    className="truncate text-left font-medium hover:text-[var(--accent)]"
                  >
                    {sp.name}{" "}
                    <span className="text-[10px] text-[var(--text-muted)]">
                      ({Number(sp.search_meta.level ?? 0) === 0 ? "Cantrip" : `${sp.search_meta.level}º`})
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onToggleSpell(sp.slug)}
                    className={`ml-2 shrink-0 rounded px-2 py-0.5 text-[11px] font-semibold ${
                      active
                        ? "bg-[var(--accent)] text-white"
                        : "border border-[var(--border-color)] hover:bg-[var(--bg-subtle)]"
                    }`}
                  >
                    {active ? "Preparada" : "+ Add"}
                  </button>
                </div>
              );
            })}
          </div>
          <div className="max-h-72 overflow-y-auto rounded-xl border border-[var(--border-color)] p-3">
            {previewSpell ? (
              <div className="space-y-2">
                <h4 className="font-bold">{previewSpell.name}</h4>
                <EntryRenderer entries={(previewSpell.raw_data.entries as unknown[]) ?? []} />
              </div>
            ) : (
              <p className="text-xs text-[var(--text-muted)]">Clique no nome de uma magia para ler os detalhes.</p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
