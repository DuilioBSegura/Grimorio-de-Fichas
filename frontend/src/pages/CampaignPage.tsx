import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Copy, Check, Dices, Users } from "lucide-react";
import { Link, useParams } from "react-router-dom";
import { apiFetch } from "../api/client";
import { useDice } from "../components/dice/DiceContext";
import { AppShell } from "../components/ui/AppShell";
import type { CampaignDetail, DiceRollEvent } from "../types";

export function CampaignPage() {
  const { id } = useParams<{ id: string }>();
  const queryClient = useQueryClient();
  const { pushExternalRoll, rollDice } = useDice();
  const [copied, setCopied] = useState(false);
  const [liveRolls, setLiveRolls] = useState<DiceRollEvent[]>([]);
  const [quickExpr, setQuickExpr] = useState("1d20");

  const { data: campaign, isLoading } = useQuery<CampaignDetail>({
    queryKey: ["campaign", id],
    queryFn: () => apiFetch(`/api/campaigns/${id}`),
    enabled: Boolean(id),
  });

  useEffect(() => {
    if (campaign?.recent_rolls) {
      setLiveRolls(campaign.recent_rolls);
    }
  }, [campaign?.recent_rolls]);

  useEffect(() => {
    if (!id) return;
    const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
    const ws = new WebSocket(`${protocol}//${window.location.host}/ws/campaigns/${id}`);

    ws.onmessage = (event) => {
      try {
        const msg = JSON.parse(event.data);
        if (msg.type === "dice_roll") {
          const roll = msg.payload as DiceRollEvent;
          setLiveRolls((prev) => {
            if (roll.id && prev.some((r) => r.id === roll.id)) return prev;
            return [roll, ...prev].slice(0, 50);
          });
          pushExternalRoll(roll);
        } else if (msg.type === "character_updated") {
          queryClient.invalidateQueries({ queryKey: ["campaign", id] });
        }
      } catch {
        // Ignore malformed messages
      }
    };

    const pingTimer = window.setInterval(() => {
      if (ws.readyState === WebSocket.OPEN) ws.send("ping");
    }, 25000);

    return () => {
      window.clearInterval(pingTimer);
      ws.close();
    };
  }, [id, pushExternalRoll, queryClient]);

  const copyInvite = () => {
    if (!campaign) return;
    navigator.clipboard.writeText(campaign.invite_code);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  if (isLoading || !campaign) {
    return (
      <AppShell campaignId={id}>
        <p className="text-sm text-[var(--text-muted)]">Carregando mesa...</p>
      </AppShell>
    );
  }

  return (
    <AppShell campaignId={campaign.id}>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[var(--border-color)] bg-[var(--bg-surface)] p-5">
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-2xl font-bold">{campaign.name}</h1>
              {campaign.is_dm && (
                <span className="rounded bg-[var(--accent)]/15 px-2 py-0.5 text-xs font-bold text-[var(--accent)]">
                  VOCÊ É O MESTRE
                </span>
              )}
            </div>
            <p className="mt-1 text-xs text-[var(--text-muted)]">
              Mestre: {campaign.dm_username} · {campaign.members.length} participantes
            </p>
          </div>

          <button
            type="button"
            onClick={copyInvite}
            className="inline-flex items-center gap-2 rounded-lg border border-[var(--border-color)] bg-[var(--bg-page)] px-3.5 py-2 font-mono text-xs font-semibold hover:border-[var(--accent)]"
          >
            {copied ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
            Código: {campaign.invite_code}
          </button>
        </div>

        <div className="grid gap-6 lg:grid-cols-3">
          <div className="space-y-4 lg:col-span-2">
            <h2 className="flex items-center gap-2 text-lg font-bold">
              <Users className="h-5 w-5 text-[var(--accent)]" />
              Fichas da Mesa
            </h2>

            {campaign.characters.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[var(--border-color)] p-8 text-center text-sm text-[var(--text-muted)]">
                Nenhuma ficha vinculada a esta mesa ainda. Jogadores podem vincular na criação ou na barra da ficha.
              </div>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2">
                {campaign.characters.map((ch) => (
                  <Link
                    key={ch.id}
                    to={`/characters/${ch.id}`}
                    className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface)] p-4 transition hover:border-[var(--accent)]"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-bold">{ch.name}</span>
                      <span className="rounded bg-[var(--bg-subtle)] px-2 py-0.5 text-xs font-medium">
                        Nív. {ch.level_total}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-[var(--text-muted)]">{ch.classes_summary}</p>
                    <p className="mt-3 text-[11px] text-[var(--text-muted)]">
                      Jogador: <strong>{ch.owner_username}</strong>
                      {campaign.is_dm ? " · Clique para ver/editar" : " · Clique para visualizar"}
                    </p>
                  </Link>
                ))}
              </div>
            )}
          </div>

          <div className="space-y-3 rounded-2xl border border-[var(--border-color)] bg-[var(--bg-surface)] p-4">
            <h2 className="flex items-center gap-2 text-base font-bold">
              <Dices className="h-4 w-4 text-[var(--accent)]" />
              Log de Rolagens ao Vivo
            </h2>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                rollDice({
                  label: campaign.is_dm ? "Rolagem do Mestre" : "Rolagem na Mesa",
                  expression: quickExpr,
                  campaignId: campaign.id,
                });
              }}
              className="flex gap-2"
            >
              <input
                value={quickExpr}
                onChange={(e) => setQuickExpr(e.target.value)}
                className="w-full rounded-lg border border-[var(--border-color)] bg-transparent px-2.5 py-1.5 font-mono text-xs outline-none focus:border-[var(--accent)]"
              />
              <button
                type="submit"
                className="rounded-lg bg-[var(--accent)] px-3 py-1.5 text-xs font-semibold text-white"
              >
                Rolar
              </button>
            </form>

            <div className="max-h-[460px] space-y-2 overflow-y-auto pr-1">
              {liveRolls.length === 0 ? (
                <p className="py-6 text-center text-xs text-[var(--text-muted)]">Aguardando rolagens da sessão...</p>
              ) : (
                liveRolls.map((r, i) => (
                  <div
                    key={r.id ?? `${r.label}-${i}`}
                    className="flex items-center justify-between rounded-lg border border-[var(--border-color)] bg-[var(--bg-page)] px-3 py-2 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="truncate font-semibold">
                        {r.character_name || r.username} · <span className="font-normal">{r.label}</span>
                      </div>
                      <div className="truncate font-mono text-[11px] text-[var(--text-muted)]">
                        {r.expression} →{" "}
                        {r.rolls_detail.terms
                          .map((t) => (t.type === "dice" ? `[${(t.rolls ?? []).join(",")}]` : `${t.value}`))
                          .join(" ")}
                      </div>
                    </div>
                    <span className="ml-2 font-mono text-lg font-bold text-[var(--accent)]">{r.total}</span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
