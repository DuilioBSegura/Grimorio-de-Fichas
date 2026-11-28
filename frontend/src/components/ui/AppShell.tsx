import { LogOut, Moon, Shield, Sun } from "lucide-react";
import { Link } from "react-router-dom";
import { useAuth } from "./AuthContext";
import { useTheme } from "./ThemeContext";
import { DiceDrawer } from "../dice/DiceDrawer";

export function AppShell({
  children,
  campaignId,
  characterId,
  characterName,
}: {
  children: React.ReactNode;
  campaignId?: string | null;
  characterId?: string | null;
  characterName?: string;
}) {
  const { user, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();

  return (
    <div className="min-h-screen bg-[var(--bg-page)] text-[var(--text-primary)]">
      <header className="sticky top-0 z-30 border-b border-[var(--border-color)] bg-[var(--bg-surface)]/95 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3">
          <Link to="/" className="flex items-center gap-2 font-semibold tracking-tight">
            <Shield className="h-5 w-5 text-[var(--accent)]" />
            <span>Grimório 5.5e</span>
          </Link>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={toggleTheme}
              className="rounded-lg border border-[var(--border-color)] p-2 text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
              title="Alternar tema"
            >
              {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>

            {user && (
              <>
                <span className="hidden text-sm text-[var(--text-muted)] sm:inline">{user.username}</span>
                <button
                  type="button"
                  onClick={logout}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-color)] px-2.5 py-1.5 text-xs font-medium hover:bg-[var(--bg-subtle)]"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  Sair
                </button>
              </>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-6 pb-24">{children}</main>

      {user && (
        <DiceDrawer
          campaignId={campaignId}
          characterId={characterId}
          characterName={characterName}
        />
      )}
    </div>
  );
}
