import type { ReactNode, Ref } from "react";
import { useState } from "react";
import { PanelLeft } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useUiStore } from "../../stores/uiStore";
import { Logo } from "./Chrome";

type DescriptionField = {
  value: string;
  onChange: (value: string) => void;
  label: string;
  placeholder: string;
};

type Props = {
  title: string;
  onTitleChange: (value: string) => void;
  titleRef?: Ref<HTMLInputElement>;
  readOnly: boolean;
  description?: DescriptionField;
  status: ReactNode;
  menu: ReactNode;
  plan: ReactNode;
  children: ReactNode;
};

export function DocumentShell({
  title,
  onTitleChange,
  titleRef,
  readOnly,
  description,
  status,
  menu,
  plan,
  children,
}: Props) {
  const { t } = useTranslation();
  const navOpen = useUiStore((state) => state.navOpen);
  const toggleNav = useUiStore((state) => state.toggleNav);
  const [drawer, setDrawer] = useState(false);

  const planPane = (
    <div className="flex h-full flex-col px-4 py-6">
      <p className="text-xs font-medium tracking-[0.16em] text-muted uppercase">{t("nav.plan")}</p>
      <div className="mt-4 min-h-0 flex-1 overflow-y-auto">{plan}</div>
    </div>
  );

  return (
    <div className="flex h-svh flex-col overflow-hidden bg-paper">
      <header className="flex shrink-0 items-center gap-3 border-b border-line/80 px-3 py-2 md:px-4">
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
        <div className="group/title min-w-0 flex-1">
          <input
            ref={titleRef}
            value={title}
            readOnly={readOnly}
            aria-label={t("documents.untitled")}
            placeholder={t("documents.untitled")}
            onChange={(event) => onTitleChange(event.target.value)}
            className="w-full bg-transparent font-reading text-xl text-ink outline-none placeholder:text-muted/70 read-only:cursor-default"
          />
          {description && (!readOnly || description.value.trim()) ? (
            <input
              value={description.value}
              readOnly={readOnly}
              aria-label={description.label}
              placeholder={description.placeholder}
              onChange={(event) => description.onChange(event.target.value)}
              className={`w-full bg-transparent text-sm text-muted outline-none placeholder:text-muted/50 read-only:cursor-default ${
                description.value.trim()
                  ? "mt-0.5"
                  : "h-0 opacity-0 group-focus-within/title:mt-0.5 group-focus-within/title:h-auto group-focus-within/title:opacity-100 group-hover/title:mt-0.5 group-hover/title:h-auto group-hover/title:opacity-100"
              }`}
            />
          ) : null}
        </div>
        <div className="flex items-center gap-2">
          {status}
          {menu}
        </div>
      </header>
      <div className="flex min-h-0 flex-1">
        {navOpen ? (
          <aside className="hidden h-full min-h-0 w-[15%] min-w-56 max-w-72 shrink-0 overflow-hidden border-r border-line md:block">
            {planPane}
          </aside>
        ) : null}
        <div className="min-h-0 min-w-0 flex-1 overflow-y-auto">
          <div
            data-writing=""
            className="mx-auto my-6 flex min-h-[66rem] w-[min(51rem,calc(100%-2rem))] flex-col border border-line bg-paper-raised px-8 py-12 shadow-[0_1px_2px_rgba(28,25,21,0.06),0_12px_32px_rgba(28,25,21,0.08)] md:my-8 md:px-16 md:py-14"
          >
            {children}
          </div>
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
          <aside className="relative h-full w-[min(18rem,85vw)] bg-paper shadow-xl">{planPane}</aside>
        </div>
      ) : null}
    </div>
  );
}
