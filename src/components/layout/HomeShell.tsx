import type { ReactNode } from "react";
import { useState } from "react";
import { LogOut } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useAuth } from "../../app/providers/AuthProvider";
import { Logo } from "./Chrome";

type Props = {
  search?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
};

export function HomeShell({ search, actions, children }: Props) {
  const { t } = useTranslation();
  const { session, signOut } = useAuth();
  const [leaving, setLeaving] = useState(false);
  const email = session?.user.email ?? "";

  return (
    <div className="min-h-svh bg-paper">
      <header className="sticky top-0 z-10 border-b border-line/80 bg-paper/90 backdrop-blur">
        <div className="mx-auto flex max-w-5xl items-center gap-4 px-5 py-4">
          <Logo />
          <div className="ml-auto flex items-center gap-2">
            {actions}
            <button
              type="button"
              className="inline-flex items-center gap-2 rounded-full px-3 py-2 text-sm text-muted hover:bg-ink/5 hover:text-ink"
              onClick={() => {
                setLeaving(true);
                void signOut().finally(() => setLeaving(false));
              }}
              disabled={leaving}
            >
              <LogOut size={16} aria-hidden />
              <span className="hidden sm:inline">{t("auth.signOut")}</span>
            </button>
          </div>
        </div>
        {search ? <div className="mx-auto max-w-5xl px-5 pb-4">{search}</div> : null}
      </header>
      <main className="mx-auto max-w-5xl px-5 py-8">
        {email ? <p className="mb-6 text-sm text-muted">{email}</p> : null}
        {children}
      </main>
    </div>
  );
}
