import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowUpCircle,
  Download,
  Flame,
  Moon,
  Plus,
  Shield,
  Sparkles,
  SunMedium,
  Trash2,
  Users,
} from "lucide-react";
import { Link, useParams } from "react-router-dom";
import { apiFetch } from "../api/client";
import { useDice } from "../components/dice/DiceContext";
import { EntryRenderer } from "../components/fiveetools/EntryRenderer";
import { AddItemModal, LevelUpModal, ShortRestModal, SpellPickerModal } from "../components/sheet/SheetModals";
import { AppShell } from "../components/ui/AppShell";
import type {
  AbilityKey,
  CampaignPublic,
  CharacterResponse,
  CharacterSheetInput,
  CompendiumItem,
  LevelUpRequest,
  RestRequest,
} from "../types";
import {
  ABILITY_SHORT,
  CONDITIONS_2024,
  SKILL_LABELS,
  WEAPON_MASTERY_INFO,
  formatMod,
} from "../utils/dnd";

type RightTab = "spells" | "inventory" | "features" | "overrides";

export function CharacterSheetPage() {
  const { id } = useParams<{ id: string }>();
  const queryClient = useQueryClient();
  const { rollDice } = useDice();

  const [rightTab, setRightTab] = useState<RightTab>("spells");
  const [hpDeltaInput, setHpDeltaInput] = useState("1");
  const [newResourceName, setNewResourceName] = useState("");
  const [newResourceMax, setNewResourceMax] = useState("1");
  const [showLevelUp, setShowLevelUp] = useState(false);
  const [showShortRest, setShowShortRest] = useState(false);
  const [showAddItem, setShowAddItem] = useState(false);
  const [showSpellPicker, setShowSpellPicker] = useState(false);
  const [syncError, setSyncError] = useState("");
  const [saving, setSaving] = useState(false);

  const { data: char, isLoading } = useQuery<CharacterResponse>({
    queryKey: ["character", id],
    queryFn: () => apiFetch(`/api/characters/${id}`),
    enabled: Boolean(id),
  });

  const { data: campaigns = [] } = useQuery<CampaignPublic[]>({
    queryKey: ["campaigns"],
    queryFn: () => apiFetch("/api/campaigns"),
  });

  // Fetch compendium details for prepared spells, feats & classes
  const { data: spellsComp } = useQuery<{ items: CompendiumItem[] }>({
    queryKey: ["compendium", "spell", "all"],
    queryFn: () => apiFetch("/api/compendium/spell?limit=200"),
  });

  const { data: classesComp } = useQuery<{ items: CompendiumItem[] }>({
    queryKey: ["compendium", "class", "all"],
    queryFn: () => apiFetch("/api/compendium/class?limit=50"),
  });

  const { data: featsComp } = useQuery<{ items: CompendiumItem[] }>({
    queryKey: ["compendium", "feat", "all"],
    queryFn: () => apiFetch("/api/compendium/feat?limit=200"),
  });

  // Real-time sync when character is in a campaign
  useEffect(() => {
    if (!char?.campaign_id) return;
    const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
    const ws = new WebSocket(`${protocol}//${window.location.host}/ws/campaigns/${char.campaign_id}`);
    ws.onmessage = (event) => {
      try {
        const msg = JSON.parse(event.data);
        if (msg.type === "character_updated" && msg.payload?.character_id === char.id) {
          queryClient.invalidateQueries({ queryKey: ["character", id] });
        }
      } catch {
        // ignore
      }
    };
    return () => ws.close();
  }, [char?.campaign_id, char?.id, id, queryClient]);

  const persistUpdate = async (
    mutator: (draft: CharacterSheetInput) => CharacterSheetInput,
    extra?: { campaign_id?: string | null; name?: string }
  ) => {
    if (!char || !char.can_edit) return;
    setSyncError("");
    setSaving(true);
    try {
      const nextSheet = mutator(structuredClone(char.sheet_data));
      const updated = await apiFetch<CharacterResponse>(`/api/characters/${char.id}`, {
        method: "PUT",
        body: JSON.stringify({
          version: char.version,
          name: extra?.name,
          ...(extra && "campaign_id" in extra ? { campaign_id: extra.campaign_id } : {}),
          sheet_data: nextSheet,
        }),
      });
      queryClient.setQueryData(["character", id], updated);
    } catch (err) {
      setSyncError(err instanceof Error ? err.message : "Erro ao salvar");
      queryClient.invalidateQueries({ queryKey: ["character", id] });
    } finally {
      setSaving(false);
    }
  };

  const handleRest = async (req: RestRequest) => {
    if (!char) return;
    const updated = await apiFetch<CharacterResponse>(`/api/characters/${char.id}/rest`, {
      method: "POST",
      body: JSON.stringify(req),
    });
    queryClient.setQueryData(["character", id], updated);
  };

  const handleLevelUp = async (req: LevelUpRequest) => {
    if (!char) return;
    const updated = await apiFetch<CharacterResponse>(`/api/characters/${char.id}/level-up`, {
      method: "POST",
      body: JSON.stringify(req),
    });
    queryClient.setQueryData(["character", id], updated);
  };

  if (isLoading || !char) {
    return (
      <AppShell>
        <p className="text-sm text-[var(--text-muted)]">Carregando ficha...</p>
      </AppShell>
    );
  }

  const { sheet_data: sheet, computed } = char;
  const classesLabel = sheet.classes
    .map((c) => `${c.class_name || c.class_slug.split("-")[0]} ${c.level}`)
    .join(" / ");

  const preparedSpellItems = (spellsComp?.items ?? []).filter((s) => sheet.prepared_spells.includes(s.slug));

  return (
    <AppShell campaignId={char.campaign_id} characterId={char.id} characterName={char.name}>
      <div className="space-y-4">
        {/* Top Character Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--border-color)] bg-[var(--bg-surface)] p-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-2xl font-bold tracking-tight">{char.name}</h1>
              <span className="rounded-md bg-[var(--bg-subtle)] px-2 py-0.5 text-xs font-semibold">
                Nível {computed.level_total}
              </span>
              {saving && <span className="text-xs text-[var(--text-muted)]">Salvando...</span>}
              {!char.can_edit && (
                <span className="rounded bg-amber-500/15 px-2 py-0.5 text-xs font-semibold text-amber-500">
                  Somente leitura
                </span>
              )}
            </div>
            <p className="mt-0.5 text-xs text-[var(--text-muted)]">
              {classesLabel || "Sem classe"}
              {sheet.species_name ? ` · ${sheet.species_name}` : ""}
              {sheet.background_name ? ` · ${sheet.background_name}` : ""}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {char.can_edit && (
              <>
                <select
                  value={char.campaign_id ?? ""}
                  onChange={(e) =>
                    persistUpdate((d) => d, { campaign_id: e.target.value ? e.target.value : null })
                  }
                  className="rounded-lg border border-[var(--border-color)] bg-[var(--bg-page)] px-2.5 py-1.5 text-xs"
                >
                  <option value="">Sem mesa</option>
                  {campaigns.map((c) => (
                    <option key={c.id} value={c.id}>
                      Mesa: {c.name}
                    </option>
                  ))}
                </select>
                {char.campaign_id && (
                  <Link
                    to={`/campaigns/${char.campaign_id}`}
                    className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-color)] px-2.5 py-1.5 text-xs font-medium hover:bg-[var(--bg-subtle)]"
                  >
                    <Users className="h-3.5 w-3.5" /> Mesa
                  </Link>
                )}
                <button
                  type="button"
                  onClick={() => setShowShortRest(true)}
                  className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-color)] px-2.5 py-1.5 text-xs font-medium hover:bg-[var(--bg-subtle)]"
                >
                  <SunMedium className="h-3.5 w-3.5" /> Descanso Curto
                </button>
                <button
                  type="button"
                  onClick={() => handleRest({ rest_type: "long", hit_dice_rolls: {} })}
                  className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-color)] px-2.5 py-1.5 text-xs font-medium hover:bg-[var(--bg-subtle)]"
                >
                  <Moon className="h-3.5 w-3.5" /> Descanso Longo
                </button>
                <button
                  type="button"
                  onClick={() => setShowLevelUp(true)}
                  className="inline-flex items-center gap-1 rounded-lg bg-[var(--accent)] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[var(--accent-hover)]"
                >
                  <ArrowUpCircle className="h-3.5 w-3.5" /> Subir Nível
                </button>
              </>
            )}
            <a
              href={`/api/characters/${char.id}/export`}
              className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-color)] px-2.5 py-1.5 text-xs font-medium hover:bg-[var(--bg-subtle)]"
            >
              <Download className="h-3.5 w-3.5" /> JSON
            </a>
          </div>
        </div>

        {syncError && (
          <div className="rounded-lg bg-red-500/10 px-3 py-2 text-xs font-medium text-red-500">{syncError}</div>
        )}

        {computed.multiclass_warnings.length > 0 && (
          <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs text-amber-500">
            {computed.multiclass_warnings.join(" · ")}
          </div>
        )}

        {/* 3-Column Layout */}
        <div className="grid gap-4 lg:grid-cols-12">
          {/* LEFT COLUMN: Abilities, Saves, Skills */}
          <div className="space-y-4 lg:col-span-3">
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-6 lg:grid-cols-2">
              {(Object.keys(ABILITY_SHORT) as AbilityKey[]).map((ab) => {
                const info = computed.abilities[ab];
                return (
                  <div
                    key={ab}
                    className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface)] p-2.5 text-center"
                  >
                    <div className="text-[11px] font-bold text-[var(--text-muted)]">{ABILITY_SHORT[ab]}</div>
                    <button
                      type="button"
                      onClick={() =>
                        rollDice({
                          label: `Teste de ${ABILITY_SHORT[ab]}`,
                          expression: `1d20${formatMod(info.modifier + computed.exhaustion_penalty)}`,
                          campaignId: char.campaign_id,
                          characterId: char.id,
                          characterName: char.name,
                        })
                      }
                      className="mt-0.5 block w-full font-mono text-xl font-bold hover:text-[var(--accent)]"
                      title="Clique para rolar teste de atributo"
                    >
                      {formatMod(info.modifier)}
                    </button>
                    <div className="text-xs text-[var(--text-muted)]">{info.score}</div>
                    <button
                      type="button"
                      onClick={() =>
                        rollDice({
                          label: `Salvaguarda ${ABILITY_SHORT[ab]}`,
                          expression: `1d20${formatMod(info.save_bonus)}`,
                          campaignId: char.campaign_id,
                          characterId: char.id,
                          characterName: char.name,
                        })
                      }
                      className="mt-1.5 w-full rounded bg-[var(--bg-subtle)] py-0.5 font-mono text-[11px] hover:text-[var(--accent)]"
                    >
                      {info.save_proficient ? "● " : ""}Save {formatMod(info.save_bonus)}
                    </button>
                  </div>
                );
              })}
            </div>

            {/* Passive Senses */}
            <div className="grid grid-cols-3 gap-2 rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface)] p-3 text-center text-xs">
              <div>
                <div className="font-mono text-base font-bold">{computed.passive_perception}</div>
                <div className="text-[10px] text-[var(--text-muted)]">Percep. Pass.</div>
              </div>
              <div>
                <div className="font-mono text-base font-bold">{computed.passive_investigation}</div>
                <div className="text-[10px] text-[var(--text-muted)]">Invest. Pass.</div>
              </div>
              <div>
                <div className="font-mono text-base font-bold">{computed.passive_insight}</div>
                <div className="text-[10px] text-[var(--text-muted)]">Intuiç. Pass.</div>
              </div>
            </div>

            {/* Skills */}
            <div className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface)] p-3">
              <h2 className="mb-2 text-xs font-bold tracking-wide text-[var(--text-muted)] uppercase">
                Perícias
              </h2>
              <div className="space-y-1">
                {computed.skills.map((sk) => (
                  <div
                    key={sk.name}
                    className="flex items-center justify-between rounded px-1.5 py-1 text-xs hover:bg-[var(--bg-subtle)]"
                  >
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={!char.can_edit}
                        onClick={() =>
                          persistUpdate((d) => {
                            const next = ((d.skill_proficiencies[sk.name] ?? 0) + 1) % 3;
                            d.skill_proficiencies[sk.name] = next;
                            return d;
                          })
                        }
                        title="Alternar: Sem / Proficiente / Expertise"
                        className="w-4 text-center font-mono text-[11px] text-[var(--accent)]"
                      >
                        {sk.proficiency_level === 2 ? "◆" : sk.proficiency_level === 1 ? "●" : "○"}
                      </button>
                      <span>{SKILL_LABELS[sk.name] ?? sk.name}</span>
                      <span className="text-[10px] text-[var(--text-muted)] uppercase">
                        ({ABILITY_SHORT[sk.ability]})
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        rollDice({
                          label: SKILL_LABELS[sk.name] ?? sk.name,
                          expression: `1d20${formatMod(sk.bonus)}`,
                          campaignId: char.campaign_id,
                          characterId: char.id,
                          characterName: char.name,
                        })
                      }
                      className="rounded bg-[var(--bg-subtle)] px-2 py-0.5 font-mono font-semibold hover:text-[var(--accent)]"
                    >
                      {formatMod(sk.bonus)}
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* CENTER COLUMN: Combat, HP, Conditions, Attacks, Resources */}
          <div className="space-y-4 lg:col-span-4">
            {/* Combat Vitals */}
            <div className="grid grid-cols-4 gap-2">
              <div
                className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface)] p-3 text-center"
                title={computed.ac_breakdown}
              >
                <div className="flex items-center justify-center gap-1 text-[10px] font-bold text-[var(--text-muted)] uppercase">
                  <Shield className="h-3 w-3" /> CA
                </div>
                <div className="mt-1 font-mono text-2xl font-bold">{computed.armor_class}</div>
              </div>

              <button
                type="button"
                onClick={() =>
                  rollDice({
                    label: "Iniciativa",
                    expression: `1d20${formatMod(computed.initiative)}`,
                    campaignId: char.campaign_id,
                    characterId: char.id,
                    characterName: char.name,
                  })
                }
                className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface)] p-3 text-center hover:border-[var(--accent)]"
              >
                <div className="text-[10px] font-bold text-[var(--text-muted)] uppercase">Iniciativa</div>
                <div className="mt-1 font-mono text-2xl font-bold text-[var(--accent)]">
                  {formatMod(computed.initiative)}
                </div>
              </button>

              <div className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface)] p-3 text-center">
                <div className="text-[10px] font-bold text-[var(--text-muted)] uppercase">Desloc.</div>
                <div className="mt-1 font-mono text-2xl font-bold">{computed.speed}</div>
              </div>

              <div className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface)] p-3 text-center">
                <div className="text-[10px] font-bold text-[var(--text-muted)] uppercase">Prof.</div>
                <div className="mt-1 font-mono text-2xl font-bold">+{computed.proficiency_bonus}</div>
              </div>
            </div>

            {/* HP & Death Saves */}
            <div className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface)] p-4">
              <div className="flex items-center justify-between">
                <div>
                  <span className="text-xs font-bold text-[var(--text-muted)] uppercase">Pontos de Vida</span>
                  <div className="mt-0.5 flex items-baseline gap-1.5 font-mono">
                    <span className="text-3xl font-bold">{sheet.hp_current}</span>
                    <span className="text-sm text-[var(--text-muted)]">/ {computed.hp_max}</span>
                    {sheet.hp_temp > 0 && (
                      <span className="rounded bg-sky-500/15 px-1.5 py-0.5 text-xs font-semibold text-sky-500">
                        +{sheet.hp_temp} Temp
                      </span>
                    )}
                  </div>
                </div>

                {char.can_edit && (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        const delta = Math.max(1, Number(hpDeltaInput) || 1);
                        persistUpdate((d) => {
                          let dmg = delta;
                          if (d.hp_temp > 0) {
                            const absorbed = Math.min(d.hp_temp, dmg);
                            d.hp_temp -= absorbed;
                            dmg -= absorbed;
                          }
                          d.hp_current = Math.max(0, d.hp_current - dmg);
                          return d;
                        });
                      }}
                      className="rounded-lg border border-red-500/40 bg-red-500/10 px-2.5 py-1.5 text-xs font-bold text-red-500"
                    >
                      Dano
                    </button>
                    <input
                      type="number"
                      min={1}
                      value={hpDeltaInput}
                      onChange={(e) => setHpDeltaInput(e.target.value)}
                      className="w-12 rounded-lg border border-[var(--border-color)] bg-transparent px-1.5 py-1.5 text-center font-mono text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const delta = Math.max(1, Number(hpDeltaInput) || 1);
                        persistUpdate((d) => {
                          d.hp_current = Math.min(computed.hp_max, d.hp_current + delta);
                          return d;
                        });
                      }}
                      className="rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-2.5 py-1.5 text-xs font-bold text-emerald-500"
                    >
                      Curar
                    </button>
                  </div>
                )}
              </div>

              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-color)] pt-3 text-xs">
                <label className="flex items-center gap-1.5">
                  <input
                    type="checkbox"
                    disabled={!char.can_edit}
                    checked={sheet.heroic_inspiration}
                    onChange={(e) =>
                      persistUpdate((d) => {
                        d.heroic_inspiration = e.target.checked;
                        return d;
                      })
                    }
                  />
                  <span>Inspiração Heroica</span>
                </label>

                <div className="flex items-center gap-2">
                  <span className="text-[var(--text-muted)]">Temp PV:</span>
                  <input
                    type="number"
                    min={0}
                    disabled={!char.can_edit}
                    value={sheet.hp_temp}
                    onChange={(e) =>
                      persistUpdate((d) => {
                        d.hp_temp = Math.max(0, Number(e.target.value) || 0);
                        return d;
                      })
                    }
                    className="w-14 rounded border border-[var(--border-color)] bg-transparent px-1.5 py-0.5 font-mono text-xs"
                  />
                </div>
              </div>
            </div>

            {/* 2024 Exhaustion & Conditions */}
            <div className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface)] p-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-[var(--text-muted)] uppercase">
                  Exaustão (2024) & Condições
                </span>
                <div className="flex items-center gap-1.5 text-xs">
                  <span className="text-[var(--text-muted)]">Nível:</span>
                  <select
                    disabled={!char.can_edit}
                    value={sheet.exhaustion_level}
                    onChange={(e) =>
                      persistUpdate((d) => {
                        d.exhaustion_level = Number(e.target.value);
                        return d;
                      })
                    }
                    className="rounded border border-[var(--border-color)] bg-[var(--bg-page)] px-1.5 py-0.5 font-mono"
                  >
                    {[0, 1, 2, 3, 4, 5, 6].map((lvl) => (
                      <option key={lvl} value={lvl}>
                        {lvl} {lvl > 0 ? `(${-2 * lvl} d20)` : ""}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="mt-2.5 flex flex-wrap gap-1.5">
                {CONDITIONS_2024.map((cond) => {
                  const active = sheet.conditions.includes(cond);
                  return (
                    <button
                      key={cond}
                      type="button"
                      disabled={!char.can_edit}
                      onClick={() =>
                        persistUpdate((d) => {
                          d.conditions = active
                            ? d.conditions.filter((c) => c !== cond)
                            : [...d.conditions, cond];
                          return d;
                        })
                      }
                      className={`rounded-md border px-2 py-0.5 text-[11px] transition ${
                        active
                          ? "border-red-500 bg-red-500/15 font-semibold text-red-500"
                          : "border-[var(--border-color)] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                      }`}
                    >
                      {cond}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Attacks & Weapon Mastery */}
            <div className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface)] p-4">
              <h2 className="mb-2.5 flex items-center gap-1.5 text-xs font-bold text-[var(--text-muted)] uppercase">
                <Flame className="h-3.5 w-3.5 text-[var(--accent)]" />
                Ataques & Weapon Mastery
              </h2>
              {computed.attacks.length === 0 ? (
                <p className="text-xs text-[var(--text-muted)]">
                  Adicione armas na aba Inventário para calcular ataques e maestrias automaticamente.
                </p>
              ) : (
                <div className="space-y-2">
                  {computed.attacks.map((atk) => (
                    <div
                      key={atk.item_id}
                      className="rounded-lg border border-[var(--border-color)] bg-[var(--bg-page)] p-2.5 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold">{atk.name}</span>
                        <div className="flex items-center gap-1.5 font-mono">
                          <button
                            type="button"
                            onClick={() =>
                              rollDice({
                                label: `Ataque (${atk.name})`,
                                expression: `1d20${formatMod(atk.attack_bonus)}`,
                                campaignId: char.campaign_id,
                                characterId: char.id,
                                characterName: char.name,
                              })
                            }
                            className="rounded bg-[var(--accent)]/15 px-2 py-0.5 font-bold text-[var(--accent)] hover:bg-[var(--accent)] hover:text-white"
                          >
                            {formatMod(atk.attack_bonus)}
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              rollDice({
                                label: `Dano (${atk.name})`,
                                expression: atk.damage_expression,
                                campaignId: char.campaign_id,
                                characterId: char.id,
                                characterName: char.name,
                              })
                            }
                            className="rounded border border-[var(--border-color)] px-2 py-0.5 hover:border-[var(--accent)]"
                          >
                            {atk.damage_expression}
                          </button>
                        </div>
                      </div>
                      {atk.mastery.length > 0 && (
                        <div className="mt-1.5 flex flex-wrap gap-1.5">
                          {atk.mastery.map((m) => (
                            <span
                              key={m}
                              title={WEAPON_MASTERY_INFO[m] ?? m}
                              className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                                atk.mastery_active
                                  ? "bg-emerald-500/15 text-emerald-500"
                                  : "bg-[var(--bg-subtle)] text-[var(--text-muted)]"
                              }`}
                            >
                              Mastery: {m} {atk.mastery_active ? "✓" : ""}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Class Resources */}
            <div className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface)] p-4">
              <h2 className="mb-2 text-xs font-bold text-[var(--text-muted)] uppercase">Recursos de Classe</h2>
              <div className="space-y-2">
                {sheet.resources.map((res) => (
                  <div key={res.id} className="flex items-center justify-between text-xs">
                    <span>
                      <strong>{res.name}</strong> ({res.max_uses - res.used}/{res.max_uses})
                    </span>
                    <div className="flex items-center gap-1">
                      {Array.from({ length: res.max_uses }).map((_, idx) => {
                        const checked = idx < res.used;
                        return (
                          <input
                            key={idx}
                            type="checkbox"
                            disabled={!char.can_edit}
                            checked={checked}
                            onChange={() =>
                              persistUpdate((d) => {
                                const target = d.resources.find((r) => r.id === res.id);
                                if (target) {
                                  target.used = checked ? idx : idx + 1;
                                }
                                return d;
                              })
                            }
                          />
                        );
                      })}
                      {char.can_edit && (
                        <button
                          type="button"
                          onClick={() =>
                            persistUpdate((d) => {
                              d.resources = d.resources.filter((r) => r.id !== res.id);
                              return d;
                            })
                          }
                          className="ml-1 text-[var(--text-muted)] hover:text-red-500"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
              {char.can_edit && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!newResourceName.trim()) return;
                    persistUpdate((d) => {
                      d.resources.push({
                        id: `res-${Date.now()}`,
                        name: newResourceName.trim(),
                        max_uses: Math.max(1, Number(newResourceMax) || 1),
                        used: 0,
                        recharge: "long_rest",
                      });
                      return d;
                    });
                    setNewResourceName("");
                  }}
                  className="mt-3 flex gap-1.5"
                >
                  <input
                    value={newResourceName}
                    onChange={(e) => setNewResourceName(e.target.value)}
                    placeholder="Ex: Second Wind, Rage"
                    className="w-full rounded border border-[var(--border-color)] bg-transparent px-2 py-1 text-xs"
                  />
                  <input
                    type="number"
                    min={1}
                    max={20}
                    value={newResourceMax}
                    onChange={(e) => setNewResourceMax(e.target.value)}
                    className="w-12 rounded border border-[var(--border-color)] bg-transparent px-1.5 py-1 font-mono text-xs"
                  />
                  <button type="submit" className="rounded bg-[var(--bg-subtle)] px-2 py-1 text-xs font-semibold">
                    +
                  </button>
                </form>
              )}
            </div>
          </div>

          {/* RIGHT COLUMN: Spells, Inventory, Features, Overrides */}
          <div className="space-y-3 lg:col-span-5">
            <div className="grid grid-cols-4 gap-1 rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface)] p-1 text-xs">
              {(
                [
                  ["spells", "Magias"],
                  ["inventory", "Inventário"],
                  ["features", "Habilidades"],
                  ["overrides", "Overrides"],
                ] as const
              ).map(([tabKey, label]) => (
                <button
                  key={tabKey}
                  type="button"
                  onClick={() => setRightTab(tabKey)}
                  className={`rounded-lg py-1.5 font-medium transition ${
                    rightTab === tabKey
                      ? "bg-[var(--accent)] text-white"
                      : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface)] p-4">
              {rightTab === "spells" && (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex gap-3 text-xs">
                      <span>
                        CD Magia:{" "}
                        <strong className="font-mono">{computed.spellcasting.spell_save_dc ?? "—"}</strong>
                      </span>
                      <span>
                        Ataque Mágico:{" "}
                        <strong className="font-mono">
                          {computed.spellcasting.spell_attack_bonus !== null
                            ? formatMod(computed.spellcasting.spell_attack_bonus)
                            : "—"}
                        </strong>
                      </span>
                    </div>
                    {char.can_edit && (
                      <button
                        type="button"
                        onClick={() => setShowSpellPicker(true)}
                        className="inline-flex items-center gap-1 rounded-lg bg-[var(--accent)] px-2.5 py-1 text-xs font-semibold text-white"
                      >
                        <Sparkles className="h-3.5 w-3.5" /> Gerenciar Magias
                      </button>
                    )}
                  </div>

                  {/* Spell Slots */}
                  <div className="space-y-1.5">
                    {Object.entries(computed.spellcasting.slots_max).map(([lvl, max]) => {
                      const used = sheet.spell_slots_used[lvl] ?? 0;
                      return (
                        <div key={lvl} className="flex items-center justify-between text-xs">
                          <span className="font-medium">{lvl}º Círculo</span>
                          <div className="flex items-center gap-1">
                            {Array.from({ length: max }).map((_, idx) => (
                              <input
                                key={idx}
                                type="checkbox"
                                disabled={!char.can_edit}
                                checked={idx < used}
                                onChange={() =>
                                  persistUpdate((d) => {
                                    d.spell_slots_used[lvl] = idx < used ? idx : idx + 1;
                                    return d;
                                  })
                                }
                              />
                            ))}
                          </div>
                        </div>
                      );
                    })}
                    {computed.spellcasting.pact_slots_max > 0 && (
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-medium">
                          Pact Magic ({computed.spellcasting.pact_slot_level}º Círculo)
                        </span>
                        <div className="flex items-center gap-1">
                          {Array.from({ length: computed.spellcasting.pact_slots_max }).map((_, idx) => {
                            const used = sheet.spell_slots_used.pact ?? 0;
                            return (
                              <input
                                key={idx}
                                type="checkbox"
                                disabled={!char.can_edit}
                                checked={idx < used}
                                onChange={() =>
                                  persistUpdate((d) => {
                                    d.spell_slots_used.pact = idx < used ? idx : idx + 1;
                                    return d;
                                  })
                                }
                              />
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="space-y-2 border-t border-[var(--border-color)] pt-3">
                    {preparedSpellItems.length === 0 ? (
                      <p className="text-xs text-[var(--text-muted)]">Nenhuma magia preparada selecionada.</p>
                    ) : (
                      preparedSpellItems.map((sp) => (
                        <details
                          key={sp.slug}
                          className="rounded-lg border border-[var(--border-color)] bg-[var(--bg-page)] p-2.5 text-xs"
                        >
                          <summary className="flex cursor-pointer items-center justify-between font-semibold">
                            <span>
                              {sp.name}{" "}
                              <span className="font-normal text-[var(--text-muted)]">
                                ({Number(sp.search_meta.level ?? 0) === 0 ? "Truque" : `${sp.search_meta.level}º`})
                              </span>
                            </span>
                            {char.can_edit && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.preventDefault();
                                  persistUpdate((d) => {
                                    d.prepared_spells = d.prepared_spells.filter((x) => x !== sp.slug);
                                    return d;
                                  });
                                }}
                                className="text-[var(--text-muted)] hover:text-red-500"
                              >
                                Remover
                              </button>
                            )}
                          </summary>
                          <div className="mt-2 border-t border-[var(--border-color)] pt-2">
                            <EntryRenderer
                              entries={(sp.raw_data.entries as unknown[]) ?? []}
                              campaignId={char.campaign_id}
                              characterId={char.id}
                              characterName={char.name}
                            />
                          </div>
                        </details>
                      ))
                    )}
                  </div>
                </div>
              )}

              {rightTab === "inventory" && (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex gap-3 text-[var(--text-muted)]">
                      <span>Peso: {computed.total_weight} lb</span>
                      <span>Sintonizados: {computed.attuned_count}/3</span>
                    </div>
                    {char.can_edit && (
                      <button
                        type="button"
                        onClick={() => setShowAddItem(true)}
                        className="inline-flex items-center gap-1 rounded-lg bg-[var(--accent)] px-2.5 py-1 font-semibold text-white"
                      >
                        <Plus className="h-3.5 w-3.5" /> Adicionar Item
                      </button>
                    )}
                  </div>

                  {/* Currency */}
                  <div className="grid grid-cols-5 gap-1.5 rounded-lg bg-[var(--bg-page)] p-2 text-center text-[11px]">
                    {(["pp", "gp", "ep", "sp", "cp"] as const).map((coin) => (
                      <div key={coin}>
                        <div className="font-bold uppercase">{coin}</div>
                        <input
                          type="number"
                          min={0}
                          disabled={!char.can_edit}
                          value={sheet.currency[coin]}
                          onChange={(e) =>
                            persistUpdate((d) => {
                              d.currency[coin] = Math.max(0, Number(e.target.value) || 0);
                              return d;
                            })
                          }
                          className="mt-0.5 w-full rounded border border-[var(--border-color)] bg-transparent text-center font-mono"
                        />
                      </div>
                    ))}
                  </div>

                  <div className="space-y-1.5">
                    {sheet.inventory.map((item) => (
                      <div
                        key={item.id}
                        className="flex items-center justify-between gap-2 rounded-lg border border-[var(--border-color)] bg-[var(--bg-page)] px-2.5 py-2 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="truncate font-semibold">
                            {item.name} {item.quantity > 1 ? `×${item.quantity}` : ""}
                          </div>
                          <div className="text-[10px] text-[var(--text-muted)]">
                            {item.item_type}
                            {item.ac_base ? ` · CA ${item.ac_base}` : ""}
                            {item.damage ? ` · ${item.damage}` : ""}
                          </div>
                        </div>
                        <div className="flex shrink-0 items-center gap-1.5">
                          <button
                            type="button"
                            disabled={!char.can_edit}
                            onClick={() =>
                              persistUpdate((d) => {
                                const found = d.inventory.find((x) => x.id === item.id);
                                if (found) found.equipped = !found.equipped;
                                return d;
                              })
                            }
                            className={`rounded px-2 py-0.5 text-[10px] font-semibold ${
                              item.equipped
                                ? "bg-emerald-500/15 text-emerald-500"
                                : "border border-[var(--border-color)] text-[var(--text-muted)]"
                            }`}
                          >
                            {item.equipped ? "Equipado" : "Equipar"}
                          </button>
                          <button
                            type="button"
                            disabled={!char.can_edit}
                            onClick={() =>
                              persistUpdate((d) => {
                                const found = d.inventory.find((x) => x.id === item.id);
                                if (found) found.attuned = !found.attuned;
                                return d;
                              })
                            }
                            className={`rounded px-2 py-0.5 text-[10px] font-semibold ${
                              item.attuned
                                ? "bg-purple-500/15 text-purple-500"
                                : "border border-[var(--border-color)] text-[var(--text-muted)]"
                            }`}
                          >
                            Sint.
                          </button>
                          {char.can_edit && (
                            <button
                              type="button"
                              onClick={() =>
                                persistUpdate((d) => {
                                  d.inventory = d.inventory.filter((x) => x.id !== item.id);
                                  return d;
                                })
                              }
                              className="text-[var(--text-muted)] hover:text-red-500"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {rightTab === "features" && (
                <div className="max-h-[600px] space-y-3 overflow-y-auto pr-1 text-xs">
                  {sheet.classes.map((cls) => {
                    const compCls = classesComp?.items.find((c) => c.slug === cls.class_slug);
                    const features = (
                      (compCls?.raw_data.resolvedFeatures as Array<Record<string, unknown>>) ?? []
                    ).filter((f) => Number(f.level ?? 1) <= cls.level);
                    return (
                      <div key={cls.class_slug} className="space-y-2">
                        <h3 className="text-sm font-bold">
                          {cls.class_name || cls.class_slug} (Nível {cls.level})
                        </h3>
                        {features.map((f, idx) => (
                          <details
                            key={idx}
                            className="rounded-lg border border-[var(--border-color)] bg-[var(--bg-page)] p-2.5"
                          >
                            <summary className="cursor-pointer font-semibold">
                              {String(f.name)} (Nív. {String(f.level ?? 1)})
                            </summary>
                            <div className="mt-2">
                              <EntryRenderer entries={(f.entries as unknown[]) ?? []} />
                            </div>
                          </details>
                        ))}
                      </div>
                    );
                  })}

                  {sheet.feat_slugs.length > 0 && (
                    <div className="space-y-2 border-t border-[var(--border-color)] pt-3">
                      <h3 className="text-sm font-bold">Talentos</h3>
                      {sheet.feat_slugs.map((slug) => {
                        const feat = featsComp?.items.find((f) => f.slug === slug);
                        return (
                          <details
                            key={slug}
                            className="rounded-lg border border-[var(--border-color)] bg-[var(--bg-page)] p-2.5"
                          >
                            <summary className="cursor-pointer font-semibold">{feat?.name ?? slug}</summary>
                            {feat && (
                              <div className="mt-2">
                                <EntryRenderer entries={(feat.raw_data.entries as unknown[]) ?? []} />
                              </div>
                            )}
                          </details>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {rightTab === "overrides" && (
                <div className="space-y-4 text-xs">
                  <div className="grid grid-cols-2 gap-2.5">
                    {(
                      [
                        ["ac_bonus", "Bônus de CA"],
                        ["max_hp_bonus", "Bônus PV Máx."],
                        ["initiative_bonus", "Bônus Iniciativa"],
                        ["speed_bonus", "Bônus Desloc. (ft)"],
                        ["spell_dc_bonus", "Bônus CD Magia"],
                        ["spell_attack_bonus", "Bônus Ataque Mágico"],
                      ] as const
                    ).map(([field, label]) => (
                      <div key={field}>
                        <label className="mb-1 block text-[var(--text-muted)]">{label}</label>
                        <input
                          type="number"
                          disabled={!char.can_edit}
                          value={sheet.overrides[field]}
                          onChange={(e) =>
                            persistUpdate((d) => {
                              d.overrides[field] = Number(e.target.value) || 0;
                              return d;
                            })
                          }
                          className="w-full rounded-lg border border-[var(--border-color)] bg-transparent px-2.5 py-1.5 font-mono"
                        />
                      </div>
                    ))}
                  </div>

                  <div>
                    <label className="mb-1 block font-semibold text-[var(--text-muted)]">
                      Anotações do Personagem
                    </label>
                    <textarea
                      rows={6}
                      disabled={!char.can_edit}
                      value={sheet.notes}
                      onChange={(e) =>
                        persistUpdate((d) => {
                          d.notes = e.target.value;
                          return d;
                        })
                      }
                      placeholder="História, aliados, pistas da campanha..."
                      className="w-full rounded-lg border border-[var(--border-color)] bg-transparent p-2.5 text-xs outline-none focus:border-[var(--accent)]"
                    />
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {showLevelUp && (
        <LevelUpModal
          sheet={sheet}
          onClose={() => setShowLevelUp(false)}
          onSubmit={handleLevelUp}
        />
      )}
      {showShortRest && (
        <ShortRestModal
          hitDiceTotal={computed.hit_dice_total}
          hitDiceUsed={sheet.hit_dice_used}
          conMod={computed.abilities.con.modifier}
          onClose={() => setShowShortRest(false)}
          onSubmit={handleRest}
        />
      )}
      {showAddItem && (
        <AddItemModal
          onClose={() => setShowAddItem(false)}
          onAdd={(item) =>
            persistUpdate((d) => {
              d.inventory.push(item);
              return d;
            })
          }
        />
      )}
      {showSpellPicker && (
        <SpellPickerModal
          preparedSlugs={sheet.prepared_spells}
          onClose={() => setShowSpellPicker(false)}
          onToggleSpell={(slug) =>
            persistUpdate((d) => {
              d.prepared_spells = d.prepared_spells.includes(slug)
                ? d.prepared_spells.filter((s) => s !== slug)
                : [...d.prepared_spells, slug];
              return d;
            })
          }
        />
      )}
    </AppShell>
  );
}
