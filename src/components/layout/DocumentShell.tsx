import type { ReactNode, Ref } from "react";
import { useState } from "react";
import { PanelLeft } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useUiStore } from "../../stores/uiStore";
import { Logo } from "./Chrome";

type Props = {
  title: string;
  onTitleChange: (value: string) => void;
  titleRef?: Ref<HTMLInputElement>;
  readOnly: boolean;
  status: ReactNode;
  menu: ReactNode;
  children: ReactNode;
};

export function DocumentShell({
  title,
  onTitleChange,
  titleRef,
  readOnly,
  status,
  menu,
  children,
}: Props) {
  const { t } = useTranslation();
  const navOpen = useUiStore((state) => state.navOpen);
  const toggleNav = useUiStore((state) => state.toggleNav);
  const [drawer, setDrawer] = useState(false);

  const plan = (
    <div className="flex h-full flex-col px-4 py-6">
      <p className="text-xs font-medium tracking-[0.16em] text-muted uppercase">{t("nav.plan")}</p>
      <p className="mt-4 text-sm leading-relaxed text-muted">{t("nav.empty")}</p>
    </div>
  );

  return (
    <div className="flex min-h-svh flex-col bg-paper">
      <header className="flex items-center gap-3 border-b border-line/80 px-3 py-2 md:px-4">
        <button
          type="button"
          className="rounded-full p-2 text-muted hover:bg-ink/5 hover:text-ink"
          aria-label={t("nav.toggle")}
          onClick={() => {
            if (window.matchMedia("(min-width: 768px)").matches) toggleNav();
            else setDrawer(true);
          }}
        >
          <PanelLeft size={18} aria-hidden />
        </button>
        <Logo compact />
        <input
          ref={titleRef}
          value={title}
          readOnly={readOnly}
          aria-label={t("documents.untitled")}
          placeholder={t("documents.untitled")}
          onChange={(event) => onTitleChange(event.target.value)}
          className="min-w-0 flex-1 bg-transparent font-reading text-xl text-ink outline-none placeholder:text-muted/70 read-only:cursor-default"
        />
        <div className="flex items-center gap-2">
          {status}
          {menu}
        </div>
      </header>
      <div className="flex min-h-0 flex-1">
        {navOpen ? (
          <aside className="hidden w-[15%] min-w-56 max-w-72 shrink-0 border-r border-line md:block">
            {plan}
          </aside>
        ) : null}
        <div className="min-w-0 flex-1">
          <div className="mx-auto w-full max-w-3xl px-6 py-10 md:px-10">{children}</div>
        </div>
      </div>
      {drawer ? (
        <div className="fixed inset-0 z-40 md:hidden">
          <button
            type="button"
            className="absolute inset-0 bg-ink/30"
            aria-label={t("nav.close")}
            onClick={() => setDrawer(false)}
          />
          <aside className="relative h-full w-[min(18rem,85vw)] bg-paper shadow-xl">{plan}</aside>
        </div>
      ) : null}
    </div>
  );
}
