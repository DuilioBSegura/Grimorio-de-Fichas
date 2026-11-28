import { useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, Upload, Users, Trash2, BookOpen } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import { apiFetch } from "../api/client";
import { AppShell } from "../components/ui/AppShell";
import type { CampaignPublic, CharacterResponse, CharacterSummary } from "../types";

export function DashboardPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [newCampaignName, setNewCampaignName] = useState("");
  const [joinCode, setJoinCode] = useState("");
  const [feedback, setFeedback] = useState("");

  const { data: characters = [], isLoading: loadingChars } = useQuery<CharacterSummary[]>({
    queryKey: ["characters"],
    queryFn: () => apiFetch("/api/characters"),
  });

  const { data: campaigns = [] } = useQuery<CampaignPublic[]>({
    queryKey: ["campaigns"],
    queryFn: () => apiFetch("/api/campaigns"),
  });

  const { data: stats } = useQuery<Record<string, number>>({
    queryKey: ["compendium", "stats"],
    queryFn: () => apiFetch("/api/compendium/stats"),
  });

  const compendiumEmpty = stats && (stats.class ?? 0) === 0;

  const handleDeleteCharacter = async (id: string, name: string) => {
    if (!confirm(`Excluir a ficha "${name}"?`)) return;
    await apiFetch(`/api/characters/${id}`, { method: "DELETE" });
    queryClient.invalidateQueries({ queryKey: ["characters"] });
  };

  const handleImportJson = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const created = await apiFetch<CharacterResponse>("/api/characters/import", {
        method: "POST",
        body: JSON.stringify(parsed),
      });
      queryClient.invalidateQueries({ queryKey: ["characters"] });
      navigate(`/characters/${created.id}`);
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : "Erro ao importar JSON");
    }
  };

  const handleCreateCampaign = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCampaignName.trim()) return;
    const created = await apiFetch<CampaignPublic>("/api/campaigns", {
      method: "POST",
      body: JSON.stringify({ name: newCampaignName.trim(), description: "" }),
    });
    setNewCampaignName("");
    queryClient.invalidateQueries({ queryKey: ["campaigns"] });
    navigate(`/campaigns/${created.id}`);
  };

  const handleJoinCampaign = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback("");
    try {
      const joined = await apiFetch<CampaignPublic>("/api/campaigns/join", {
        method: "POST",
        body: JSON.stringify({ invite_code: joinCode.trim() }),
      });
      setJoinCode("");
      queryClient.invalidateQueries({ queryKey: ["campaigns"] });
      navigate(`/campaigns/${joined.id}`);
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : "Código inválido");
    }
  };

  return (
    <AppShell>
      {compendiumEmpty && (
        <div className="mb-6 flex items-start gap-3 rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm">
          <BookOpen className="mt-0.5 h-5 w-5 shrink-0 text-amber-500" />
          <div>
            <p className="font-semibold">Compêndio 5etools ainda vazio</p>
            <p className="mt-1 text-xs text-[var(--text-muted)]">
              Execute o script CLI no servidor para importar as regras 5.5e (XPHB/XDMG):{" "}
              <code className="rounded bg-[var(--bg-surface)] px-1.5 py-0.5 font-mono">
                docker compose exec app python -m app.etl.ingest --fetch-github
              </code>
            </p>
          </div>
        </div>
      )}

      {feedback && (
        <div className="mb-4 rounded-lg bg-red-500/10 px-3 py-2 text-xs font-medium text-red-500">
          {feedback}
        </div>
      )}

      <div className="grid gap-8 lg:grid-cols-3">
        <section className="space-y-4 lg:col-span-2">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h1 className="text-xl font-bold tracking-tight">Minhas Fichas</h1>
            <div className="flex items-center gap-2">
              <input
                ref={fileInputRef}
                type="file"
                accept="application/json"
                onChange={handleImportJson}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-color)] bg-[var(--bg-surface)] px-3 py-2 text-xs font-medium hover:bg-[var(--bg-subtle)]"
              >
                <Upload className="h-3.5 w-3.5" />
                Importar JSON
              </button>
              <Link
                to="/characters/new"
                className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent)] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[var(--accent-hover)]"
              >
                <Plus className="h-4 w-4" />
                Nova Ficha
              </Link>
            </div>
          </div>

          {loadingChars ? (
            <p className="text-sm text-[var(--text-muted)]">Carregando fichas...</p>
          ) : characters.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[var(--border-color)] p-8 text-center">
              <p className="text-sm text-[var(--text-muted)]">Você ainda não criou nenhum personagem.</p>
              <Link
                to="/characters/new"
                className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-white"
              >
                <Plus className="h-4 w-4" />
                Criar primeiro personagem 5.5e
              </Link>
            </div>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              {characters.map((c) => (
                <div
                  key={c.id}
                  className="flex flex-col justify-between rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface)] p-4 transition hover:border-[var(--accent)]/60"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <Link to={`/characters/${c.id}`} className="text-base font-bold hover:text-[var(--accent)]">
                        {c.name}
                      </Link>
                      <button
                        type="button"
                        onClick={() => handleDeleteCharacter(c.id, c.name)}
                        className="rounded p-1 text-[var(--text-muted)] hover:bg-red-500/10 hover:text-red-500"
                        title="Excluir ficha"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                      Nível {c.level_total} · {c.classes_summary}
                      {c.species_name ? ` · ${c.species_name}` : ""}
                    </p>
                  </div>

                  <div className="mt-4 flex items-center justify-between border-t border-[var(--border-color)] pt-3 text-xs">
                    <div className="flex gap-3 font-mono">
                      <span>
                        PV <strong>{c.hp_current}</strong>/{c.hp_max}
                      </span>
                      <span>
                        CA <strong>{c.armor_class}</strong>
                      </span>
                    </div>
                    <Link
                      to={`/characters/${c.id}`}
                      className="font-semibold text-[var(--accent)] hover:underline"
                    >
                      Abrir ficha →
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="space-y-4">
          <h2 className="flex items-center gap-2 text-xl font-bold tracking-tight">
            <Users className="h-5 w-5 text-[var(--accent)]" />
            Mesas & Campanhas
          </h2>

          <div className="space-y-3 rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface)] p-4">
            <form onSubmit={handleCreateCampaign} className="space-y-2">
              <label className="block text-xs font-medium text-[var(--text-muted)]">
                Criar nova mesa (como Mestre)
              </label>
              <div className="flex gap-2">
                <input
                  value={newCampaignName}
                  onChange={(e) => setNewCampaignName(e.target.value)}
                  placeholder="Nome da campanha"
                  className="w-full rounded-lg border border-[var(--border-color)] bg-transparent px-3 py-1.5 text-xs outline-none focus:border-[var(--accent)]"
                />
                <button
                  type="submit"
                  className="shrink-0 rounded-lg bg-[var(--accent)] px-3 py-1.5 text-xs font-semibold text-white"
                >
                  Criar
                </button>
              </div>
            </form>

            <div className="border-t border-[var(--border-color)] pt-3">
              <form onSubmit={handleJoinCampaign} className="space-y-2">
                <label className="block text-xs font-medium text-[var(--text-muted)]">
                  Entrar em uma mesa com código
                </label>
                <div className="flex gap-2">
                  <input
                    value={joinCode}
                    onChange={(e) => setJoinCode(e.target.value)}
                    placeholder="MESA-XXXXXX"
                    className="w-full rounded-lg border border-[var(--border-color)] bg-transparent px-3 py-1.5 font-mono text-xs uppercase outline-none focus:border-[var(--accent)]"
                  />
                  <button
                    type="submit"
                    className="shrink-0 rounded-lg border border-[var(--border-color)] px-3 py-1.5 text-xs font-semibold hover:bg-[var(--bg-subtle)]"
                  >
                    Entrar
                  </button>
                </div>
              </form>
            </div>
          </div>

          <div className="space-y-2.5">
            {campaigns.map((camp) => (
              <Link
                key={camp.id}
                to={`/campaigns/${camp.id}`}
                className="block rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface)] p-3.5 transition hover:border-[var(--accent)]/60"
              >
                <div className="flex items-center justify-between">
                  <span className="font-semibold">{camp.name}</span>
                  {camp.is_dm && (
                    <span className="rounded bg-[var(--accent)]/15 px-1.5 py-0.5 text-[10px] font-bold text-[var(--accent)]">
                      MESTRE
                    </span>
                  )}
                </div>
                <p className="mt-1 text-xs text-[var(--text-muted)]">
                  Mestre: {camp.dm_username} · {camp.member_count} membros ·{" "}
                  <span className="font-mono">{camp.invite_code}</span>
                </p>
              </Link>
            ))}
          </div>
        </section>
      </div>
    </AppShell>
  );
}
