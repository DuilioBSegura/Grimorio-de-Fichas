import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, ArrowRight, Check } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { apiFetch } from "../api/client";
import { AppShell } from "../components/ui/AppShell";
import { EntryRenderer } from "../components/fiveetools/EntryRenderer";
import type {
  AbilityKey,
  CampaignPublic,
  CharacterResponse,
  CharacterSheetInput,
  CompendiumItem,
} from "../types";
import { ABILITY_LABELS, ABILITY_SHORT, SKILL_LABELS, STANDARD_ARRAY, calculatePointBuySpent } from "../utils/dnd";

const STEPS = [
  "Identidade & Classe",
  "Antecedente (5.5e)",
  "Espécie",
  "Atributos Base",
  "Perícias & Armas",
  "Revisão",
];

const FALLBACK_CLASSES = [
  { name: "Barbarian", slug: "barbarian-xphb", hit_die: 12, saves: ["str", "con"], prog: null, ab: null },
  { name: "Bard", slug: "bard-xphb", hit_die: 8, saves: ["dex", "cha"], prog: "full", ab: "cha" },
  { name: "Cleric", slug: "cleric-xphb", hit_die: 8, saves: ["wis", "cha"], prog: "full", ab: "wis" },
  { name: "Druid", slug: "druid-xphb", hit_die: 8, saves: ["int", "wis"], prog: "full", ab: "wis" },
  { name: "Fighter", slug: "fighter-xphb", hit_die: 10, saves: ["str", "con"], prog: null, ab: null },
  { name: "Monk", slug: "monk-xphb", hit_die: 8, saves: ["str", "dex"], prog: null, ab: null },
  { name: "Paladin", slug: "paladin-xphb", hit_die: 10, saves: ["wis", "cha"], prog: "half", ab: "cha" },
  { name: "Ranger", slug: "ranger-xphb", hit_die: 10, saves: ["str", "dex"], prog: "half", ab: "wis" },
  { name: "Rogue", slug: "rogue-xphb", hit_die: 8, saves: ["dex", "int"], prog: null, ab: null },
  { name: "Sorcerer", slug: "sorcerer-xphb", hit_die: 6, saves: ["con", "cha"], prog: "full", ab: "cha" },
  { name: "Warlock", slug: "warlock-xphb", hit_die: 8, saves: ["wis", "cha"], prog: "pact", ab: "cha" },
  { name: "Wizard", slug: "wizard-xphb", hit_die: 6, saves: ["int", "wis"], prog: "full", ab: "int" },
];

export function CharacterWizardPage() {
  const navigate = useNavigate();
  const [step, setStep] = useState(0);
  const [name, setName] = useState("");
  const [campaignId, setCampaignId] = useState<string>("");
  const [selectedClassSlug, setSelectedClassSlug] = useState("fighter-xphb");
  const [selectedBgSlug, setSelectedBgSlug] = useState("");
  const [selectedSpeciesSlug, setSelectedSpeciesSlug] = useState("");
  const [originFeatSlug, setOriginFeatSlug] = useState("");

  const [bgBonusMode, setBgBonusMode] = useState<"2_1" | "1_1_1">("2_1");
  const [bgPlus2, setBgPlus2] = useState<AbilityKey>("str");
  const [bgPlus1, setBgPlus1] = useState<AbilityKey>("con");
  const [bgTriple, setBgTriple] = useState<AbilityKey[]>(["str", "dex", "con"]);

  const [abilityMode, setAbilityMode] = useState<"point_buy" | "standard" | "manual">("point_buy");
  const [baseAbilities, setBaseAbilities] = useState<Record<AbilityKey, number>>({
    str: 15,
    dex: 13,
    con: 14,
    int: 8,
    wis: 12,
    cha: 10,
  });

  const [selectedSkills, setSelectedSkills] = useState<Record<string, number>>({});
  const [selectedWeapons, setSelectedWeapons] = useState<CompendiumItem[]>([]);
  const [selectedMasteries, setSelectedMasteries] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  const { data: campaigns = [] } = useQuery<CampaignPublic[]>({
    queryKey: ["campaigns"],
    queryFn: () => apiFetch("/api/campaigns"),
  });

  const { data: classesRes } = useQuery<{ items: CompendiumItem[] }>({
    queryKey: ["compendium", "class"],
    queryFn: () => apiFetch("/api/compendium/class?limit=50"),
  });

  const { data: bgRes } = useQuery<{ items: CompendiumItem[] }>({
    queryKey: ["compendium", "background"],
    queryFn: () => apiFetch("/api/compendium/background?limit=100"),
  });

  const { data: speciesRes } = useQuery<{ items: CompendiumItem[] }>({
    queryKey: ["compendium", "species"],
    queryFn: () => apiFetch("/api/compendium/species?limit=100"),
  });

  const { data: featsRes } = useQuery<{ items: CompendiumItem[] }>({
    queryKey: ["compendium", "feat", "O"],
    queryFn: () => apiFetch("/api/compendium/feat?category=O&limit=100"),
  });

  const { data: weaponsRes } = useQuery<{ items: CompendiumItem[] }>({
    queryKey: ["compendium", "item", "weapons"],
    queryFn: () => apiFetch("/api/compendium/item?limit=200"),
  });

  const classesList = useMemo(() => {
    if (classesRes?.items?.length) {
      return classesRes.items.map((c) => ({
        name: c.name,
        slug: c.slug,
        hit_die: Number(c.search_meta.hit_die ?? 8),
        saves: (c.search_meta.saving_throws as string[]) ?? [],
        prog: (c.search_meta.caster_progression as string | null) ?? null,
        ab: (c.search_meta.spellcasting_ability as string | null) ?? null,
        raw: c.raw_data,
      }));
    }
    return FALLBACK_CLASSES.map((c) => ({ ...c, raw: {} as Record<string, unknown> }));
  }, [classesRes]);

  const selectedClass = classesList.find((c) => c.slug === selectedClassSlug) ?? classesList[0];
  const selectedBg = bgRes?.items.find((b) => b.slug === selectedBgSlug);
  const selectedSpecies = speciesRes?.items.find((s) => s.slug === selectedSpeciesSlug);
  const weaponsList = (weaponsRes?.items ?? []).filter((w) => Boolean(w.search_meta.is_weapon));

  const pointBuySpent = calculatePointBuySpent(baseAbilities);

  const bgBonusesMap = useMemo(() => {
    const map: Record<string, number> = {};
    if (bgBonusMode === "2_1") {
      map[bgPlus2] = 2;
      if (bgPlus1 !== bgPlus2) map[bgPlus1] = 1;
    } else {
      bgTriple.slice(0, 3).forEach((ab) => {
        map[ab] = 1;
      });
    }
    return map;
  }, [bgBonusMode, bgPlus2, bgPlus1, bgTriple]);

  const handleCreate = async () => {
    if (!name.trim()) {
      setError("Informe o nome do personagem.");
      setStep(0);
      return;
    }
    setSubmitting(true);
    setError("");
    try {
      const originFeats: string[] = [];
      const bgFeatSlugs = (selectedBg?.search_meta.origin_feat_slugs as string[]) ?? [];
      for (const s of bgFeatSlugs) originFeats.push(s);
      if (originFeatSlug && !originFeats.includes(originFeatSlug)) {
        originFeats.push(originFeatSlug);
      }

      const inventory = selectedWeapons.map((w, idx) => ({
        id: `init-${idx}-${Date.now()}`,
        item_slug: w.slug,
        name: w.name,
        quantity: 1,
        weight: Number((w.raw_data.weight as number) ?? 0),
        equipped: true,
        attuned: false,
        is_custom: false,
        item_type: String(w.search_meta.type ?? "M"),
        ac_base: null,
        ac_bonus: 0,
        damage: String(w.raw_data.dmg1 ?? w.raw_data.damage ?? "1d6"),
        damage_type: String(w.raw_data.dmgType ?? "slashing"),
        properties: Array.isArray(w.raw_data.property) ? (w.raw_data.property as string[]) : [],
        mastery: Array.isArray(w.search_meta.mastery) ? (w.search_meta.mastery as string[]) : [],
        notes: "",
      }));

      const sheetData: CharacterSheetInput = {
        species_slug: selectedSpecies?.slug ?? null,
        species_name: selectedSpecies?.name ?? "Human",
        background_slug: selectedBg?.slug ?? null,
        background_name: selectedBg?.name ?? "",
        classes: [
          {
            class_slug: selectedClass.slug,
            class_name: selectedClass.name,
            level: 1,
            hit_die: selectedClass.hit_die,
            caster_progression: selectedClass.prog,
            spellcasting_ability: selectedClass.ab,
            hp_rolls: [],
          },
        ],
        base_abilities: baseAbilities,
        background_ability_bonuses: bgBonusesMap,
        feat_ability_bonuses: {},
        feat_slugs: originFeats,
        skill_proficiencies: selectedSkills,
        save_proficiencies: selectedClass.saves,
        languages: ["Common"],
        tool_proficiencies: [],
        armor_proficiencies: [],
        weapon_proficiencies: [],
        weapon_masteries: selectedMasteries,
        prepared_spells: [],
        inventory,
        currency: { cp: 0, sp: 0, ep: 0, gp: 50, pp: 0 },
        hp_current: 0,
        hp_temp: 0,
        hit_dice_used: {},
        spell_slots_used: {},
        death_saves: { successes: 0, failures: 0 },
        conditions: [],
        exhaustion_level: 0,
        heroic_inspiration: false,
        resources: [],
        overrides: {
          ac_bonus: 0,
          max_hp_bonus: 0,
          initiative_bonus: 0,
          speed_bonus: 0,
          spell_dc_bonus: 0,
          spell_attack_bonus: 0,
          ability_bonuses: {},
        },
        notes: "",
      };

      const created = await apiFetch<CharacterResponse>("/api/characters", {
        method: "POST",
        body: JSON.stringify({
          name: name.trim(),
          campaign_id: campaignId || null,
          sheet_data: sheetData,
        }),
      });
      navigate(`/characters/${created.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao criar personagem");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AppShell>
      <div className="mx-auto max-w-4xl space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-xl font-bold">Nova Ficha D&D 5.5e (2024)</h1>
            <p className="text-xs text-[var(--text-muted)]">
              Passo {step + 1} de {STEPS.length}: {STEPS[step]}
            </p>
          </div>
          <button
            type="button"
            onClick={() => navigate("/")}
            className="text-xs text-[var(--text-muted)] hover:underline"
          >
            Cancelar
          </button>
        </div>

        <div className="grid grid-cols-6 gap-1.5">
          {STEPS.map((label, idx) => (
            <button
              key={label}
              type="button"
              onClick={() => setStep(idx)}
              className={`rounded-lg px-2 py-1.5 text-center text-[11px] font-medium transition ${
                idx === step
                  ? "bg-[var(--accent)] text-white"
                  : idx < step
                  ? "bg-[var(--bg-subtle)] text-[var(--text-primary)]"
                  : "border border-[var(--border-color)] text-[var(--text-muted)]"
              }`}
            >
              {idx + 1}. {label.split(" ")[0]}
            </button>
          ))}
        </div>

        <div className="rounded-2xl border border-[var(--border-color)] bg-[var(--bg-surface)] p-6">
          {step === 0 && (
            <div className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-[var(--text-muted)]">
                    Nome do Personagem *
                  </label>
                  <input
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Ex: Lyra Vance"
                    className="w-full rounded-lg border border-[var(--border-color)] bg-transparent px-3 py-2 text-sm outline-none focus:border-[var(--accent)]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-[var(--text-muted)]">
                    Mesa / Campanha (Opcional)
                  </label>
                  <select
                    value={campaignId}
                    onChange={(e) => setCampaignId(e.target.value)}
                    className="w-full rounded-lg border border-[var(--border-color)] bg-[var(--bg-surface)] px-3 py-2 text-sm outline-none focus:border-[var(--accent)]"
                  >
                    <option value="">Ficha pessoal (sem mesa)</option>
                    {campaigns.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="mb-2 block text-xs font-medium text-[var(--text-muted)]">
                  Classe Inicial (Nível 1)
                </label>
                <div className="grid gap-2 sm:grid-cols-3">
                  {classesList.map((cls) => (
                    <button
                      key={cls.slug}
                      type="button"
                      onClick={() => setSelectedClassSlug(cls.slug)}
                      className={`rounded-xl border p-3 text-left transition ${
                        selectedClassSlug === cls.slug
                          ? "border-[var(--accent)] bg-[var(--accent)]/10"
                          : "border-[var(--border-color)] hover:bg-[var(--bg-subtle)]"
                      }`}
                    >
                      <div className="font-semibold">{cls.name}</div>
                      <div className="mt-0.5 text-xs text-[var(--text-muted)]">
                        Dado de Vida d{cls.hit_die} · Saves: {cls.saves.join(", ").toUpperCase()}
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {step === 1 && (
            <div className="space-y-5">
              <div>
                <label className="mb-2 block text-xs font-medium text-[var(--text-muted)]">
                  Antecedente (Background 2024)
                </label>
                {bgRes?.items.length ? (
                  <div className="grid max-h-56 gap-2 overflow-y-auto sm:grid-cols-3">
                    {bgRes.items.map((bg) => (
                      <button
                        key={bg.slug}
                        type="button"
                        onClick={() => setSelectedBgSlug(bg.slug)}
                        className={`rounded-lg border p-2.5 text-left text-xs ${
                          selectedBgSlug === bg.slug
                            ? "border-[var(--accent)] bg-[var(--accent)]/10"
                            : "border-[var(--border-color)] hover:bg-[var(--bg-subtle)]"
                        }`}
                      >
                        <div className="font-semibold">{bg.name}</div>
                        <div className="text-[11px] text-[var(--text-muted)]">
                          {((bg.search_meta.allowed_abilities as string[]) ?? []).join(", ").toUpperCase()}
                        </div>
                      </button>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-[var(--text-muted)]">
                    Compêndio sem antecedentes importados — configure os bônus +2/+1 abaixo manualmente.
                  </p>
                )}
              </div>

              <div className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-page)] p-4">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold">Distribuição de Atributos do Antecedente (5.5e)</span>
                  <div className="flex gap-1 text-xs">
                    <button
                      type="button"
                      onClick={() => setBgBonusMode("2_1")}
                      className={`rounded px-2 py-1 ${bgBonusMode === "2_1" ? "bg-[var(--accent)] text-white" : "bg-[var(--bg-subtle)]"}`}
                    >
                      +2 / +1
                    </button>
                    <button
                      type="button"
                      onClick={() => setBgBonusMode("1_1_1")}
                      className={`rounded px-2 py-1 ${bgBonusMode === "1_1_1" ? "bg-[var(--accent)] text-white" : "bg-[var(--bg-subtle)]"}`}
                    >
                      +1 / +1 / +1
                    </button>
                  </div>
                </div>

                {bgBonusMode === "2_1" ? (
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-xs text-[var(--text-muted)]">+2 em:</label>
                      <select
                        value={bgPlus2}
                        onChange={(e) => setBgPlus2(e.target.value as AbilityKey)}
                        className="w-full rounded-lg border border-[var(--border-color)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-sm"
                      >
                        {(Object.keys(ABILITY_LABELS) as AbilityKey[]).map((ab) => (
                          <option key={ab} value={ab}>
                            {ABILITY_LABELS[ab]}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="mb-1 block text-xs text-[var(--text-muted)]">+1 em:</label>
                      <select
                        value={bgPlus1}
                        onChange={(e) => setBgPlus1(e.target.value as AbilityKey)}
                        className="w-full rounded-lg border border-[var(--border-color)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-sm"
                      >
                        {(Object.keys(ABILITY_LABELS) as AbilityKey[])
                          .filter((ab) => ab !== bgPlus2)
                          .map((ab) => (
                            <option key={ab} value={ab}>
                              {ABILITY_LABELS[ab]}
                            </option>
                          ))}
                      </select>
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {(Object.keys(ABILITY_LABELS) as AbilityKey[]).map((ab) => {
                      const active = bgTriple.includes(ab);
                      return (
                        <button
                          key={ab}
                          type="button"
                          onClick={() => {
                            if (active) setBgTriple(bgTriple.filter((x) => x !== ab));
                            else if (bgTriple.length < 3) setBgTriple([...bgTriple, ab]);
                          }}
                          className={`rounded-lg border px-3 py-1.5 text-xs font-medium ${
                            active ? "border-[var(--accent)] bg-[var(--accent)] text-white" : "border-[var(--border-color)]"
                          }`}
                        >
                          {ABILITY_SHORT[ab]} +1
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {featsRes?.items.length ? (
                <div>
                  <label className="mb-1 block text-xs font-medium text-[var(--text-muted)]">
                    Talento de Origem adicional (ex: Versatile de Humano ou seleção manual)
                  </label>
                  <select
                    value={originFeatSlug}
                    onChange={(e) => setOriginFeatSlug(e.target.value)}
                    className="w-full rounded-lg border border-[var(--border-color)] bg-[var(--bg-surface)] px-3 py-2 text-sm"
                  >
                    <option value="">Usar apenas o do Antecedente</option>
                    {featsRes.items.map((f) => (
                      <option key={f.slug} value={f.slug}>
                        {f.name}
                      </option>
                    ))}
                  </select>
                </div>
              ) : null}
            </div>
          )}

          {step === 2 && (
            <div className="space-y-4">
              <label className="block text-xs font-medium text-[var(--text-muted)]">Espécie (Species 2024)</label>
              {speciesRes?.items.length ? (
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="max-h-72 space-y-2 overflow-y-auto pr-1">
                    {speciesRes.items.map((sp) => (
                      <button
                        key={sp.slug}
                        type="button"
                        onClick={() => setSelectedSpeciesSlug(sp.slug)}
                        className={`w-full rounded-lg border p-3 text-left text-sm ${
                          selectedSpeciesSlug === sp.slug
                            ? "border-[var(--accent)] bg-[var(--accent)]/10"
                            : "border-[var(--border-color)] hover:bg-[var(--bg-subtle)]"
                        }`}
                      >
                        <div className="font-semibold">{sp.name}</div>
                        <div className="text-xs text-[var(--text-muted)]">
                          Deslocamento {String(sp.search_meta.speed ?? 30)} ft
                        </div>
                      </button>
                    ))}
                  </div>
                  <div className="max-h-72 overflow-y-auto rounded-xl border border-[var(--border-color)] p-3">
                    {selectedSpecies ? (
                      <EntryRenderer entries={(selectedSpecies.raw_data.entries as unknown[]) ?? []} />
                    ) : (
                      <p className="text-xs text-[var(--text-muted)]">Selecione uma espécie para ver os traços.</p>
                    )}
                  </div>
                </div>
              ) : (
                <p className="text-sm text-[var(--text-muted)]">
                  Compêndio de espécies vazio — padrão assumido: <strong>Human (30 ft)</strong>. Você poderá alterar depois.
                </p>
              )}
            </div>
          )}

          {step === 3 && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex gap-1.5 text-xs">
                  {(
                    [
                      ["point_buy", "Point Buy (27 pts)"],
                      ["standard", "Standard Array"],
                      ["manual", "Manual"],
                    ] as const
                  ).map(([m, lbl]) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => {
                        setAbilityMode(m);
                        if (m === "standard") {
                          setBaseAbilities({
                            str: STANDARD_ARRAY[0],
                            dex: STANDARD_ARRAY[1],
                            con: STANDARD_ARRAY[2],
                            int: STANDARD_ARRAY[3],
                            wis: STANDARD_ARRAY[4],
                            cha: STANDARD_ARRAY[5],
                          });
                        }
                      }}
                      className={`rounded-lg px-3 py-1.5 font-medium ${
                        abilityMode === m ? "bg-[var(--accent)] text-white" : "bg-[var(--bg-subtle)]"
                      }`}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>
                {abilityMode === "point_buy" && (
                  <span
                    className={`font-mono text-xs font-bold ${
                      pointBuySpent > 27 ? "text-red-500" : "text-[var(--accent)]"
                    }`}
                  >
                    Pontos: {pointBuySpent} / 27
                  </span>
                )}
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                {(Object.keys(ABILITY_LABELS) as AbilityKey[]).map((ab) => {
                  const bgAdd = bgBonusesMap[ab] ?? 0;
                  const total = baseAbilities[ab] + bgAdd;
                  return (
                    <div
                      key={ab}
                      className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-page)] p-3"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold">{ABILITY_LABELS[ab]}</span>
                        <span className="font-mono text-xs text-[var(--text-muted)]">
                          Final: <strong>{total}</strong> ({Math.floor((total - 10) / 2) >= 0 ? "+" : ""}
                          {Math.floor((total - 10) / 2)})
                        </span>
                      </div>
                      <div className="mt-2 flex items-center gap-2">
                        <input
                          type="number"
                          min={abilityMode === "point_buy" ? 8 : 3}
                          max={abilityMode === "point_buy" ? 15 : 20}
                          value={baseAbilities[ab]}
                          onChange={(e) =>
                            setBaseAbilities((prev) => ({
                              ...prev,
                              [ab]: Number(e.target.value) || 8,
                            }))
                          }
                          className="w-full rounded-lg border border-[var(--border-color)] bg-[var(--bg-surface)] px-2.5 py-1.5 font-mono text-sm"
                        />
                        {bgAdd > 0 && (
                          <span className="rounded bg-[var(--accent)]/15 px-2 py-1 font-mono text-xs font-bold text-[var(--accent)]">
                            +{bgAdd}
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {step === 4 && (
            <div className="space-y-5">
              <div>
                <label className="mb-2 block text-xs font-medium text-[var(--text-muted)]">
                  Perícias Proficientes (clique para alternar)
                </label>
                <div className="grid gap-1.5 sm:grid-cols-3">
                  {Object.entries(SKILL_LABELS).map(([key, label]) => {
                    const active = (selectedSkills[key] ?? 0) > 0;
                    return (
                      <button
                        key={key}
                        type="button"
                        onClick={() =>
                          setSelectedSkills((prev) => ({
                            ...prev,
                            [key]: active ? 0 : 1,
                          }))
                        }
                        className={`rounded-lg border px-2.5 py-1.5 text-left text-xs ${
                          active
                            ? "border-[var(--accent)] bg-[var(--accent)]/10 font-semibold"
                            : "border-[var(--border-color)]"
                        }`}
                      >
                        {active ? "● " : "○ "}
                        {label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {weaponsList.length > 0 && (
                <div>
                  <label className="mb-2 block text-xs font-medium text-[var(--text-muted)]">
                    Armas Iniciais & Weapon Masteries (5.5e)
                  </label>
                  <div className="grid max-h-48 gap-1.5 overflow-y-auto sm:grid-cols-2">
                    {weaponsList.slice(0, 40).map((w) => {
                      const picked = selectedWeapons.some((x) => x.slug === w.slug);
                      const masteries = (w.search_meta.mastery as string[]) ?? [];
                      return (
                        <button
                          key={w.slug}
                          type="button"
                          onClick={() => {
                            if (picked) {
                              setSelectedWeapons((prev) => prev.filter((x) => x.slug !== w.slug));
                            } else {
                              setSelectedWeapons((prev) => [...prev, w]);
                              if (masteries[0] && !selectedMasteries.includes(masteries[0])) {
                                setSelectedMasteries((prev) => [...prev, masteries[0]]);
                              }
                            }
                          }}
                          className={`flex items-center justify-between rounded-lg border px-2.5 py-1.5 text-xs ${
                            picked ? "border-[var(--accent)] bg-[var(--accent)]/10" : "border-[var(--border-color)]"
                          }`}
                        >
                          <span className="font-medium">{w.name}</span>
                          {masteries[0] && (
                            <span className="rounded bg-[var(--bg-subtle)] px-1.5 py-0.5 text-[10px]">
                              {masteries[0]}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}

          {step === 5 && (
            <div className="space-y-3 text-sm">
              <h2 className="text-base font-bold">Resumo do Personagem</h2>
              <p>
                <strong>Nome:</strong> {name || "(Sem nome)"}
              </p>
              <p>
                <strong>Classe:</strong> {selectedClass.name} Nível 1 (d{selectedClass.hit_die})
              </p>
              <p>
                <strong>Espécie:</strong> {selectedSpecies?.name ?? "Human"} ·{" "}
                <strong>Antecedente:</strong> {selectedBg?.name ?? "Custom"}
              </p>
              <div className="flex flex-wrap gap-2 pt-1 font-mono text-xs">
                {(Object.keys(ABILITY_SHORT) as AbilityKey[]).map((ab) => (
                  <span key={ab} className="rounded bg-[var(--bg-subtle)] px-2 py-1">
                    {ABILITY_SHORT[ab]}: {baseAbilities[ab] + (bgBonusesMap[ab] ?? 0)}
                  </span>
                ))}
              </div>
              {error && <p className="text-xs font-medium text-red-500">{error}</p>}
            </div>
          )}

          <div className="mt-6 flex items-center justify-between border-t border-[var(--border-color)] pt-4">
            <button
              type="button"
              disabled={step === 0}
              onClick={() => setStep((s) => Math.max(0, s - 1))}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-color)] px-3.5 py-2 text-xs font-medium disabled:opacity-40"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Voltar
            </button>

            {step < STEPS.length - 1 ? (
              <button
                type="button"
                onClick={() => setStep((s) => Math.min(STEPS.length - 1, s + 1))}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-white hover:bg-[var(--accent-hover)]"
              >
                Próximo
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            ) : (
              <button
                type="button"
                disabled={submitting}
                onClick={handleCreate}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-white hover:bg-[var(--accent-hover)] disabled:opacity-50"
              >
                <Check className="h-3.5 w-3.5" />
                {submitting ? "Criando..." : "Criar Ficha"}
              </button>
            )}
          </div>
        </div>
      </div>
    </AppShell>
  );
}
