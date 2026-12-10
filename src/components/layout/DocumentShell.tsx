import type { PointerEvent, ReactNode } from "react";
import { useEffect } from "react";
import { useTranslation } from "react-i18next";
import { useUiStore } from "../../stores/uiStore";

type Props = {
  bar: ReactNode;
  menus?: ReactNode;
  toolbar?: ReactNode;
  find?: ReactNode;
  hint?: ReactNode;
  plan: ReactNode;
  planTitle?: boolean;
  side?: ReactNode;
  children: ReactNode;
};

export function DocumentShell({ bar, menus, toolbar, find, hint, plan, planTitle = true, side, children }: Props) {
  const { t } = useTranslation();
  const navOpen = useUiStore((state) => state.navOpen);
  const planWidth = useUiStore((state) => state.planWidth);
  const setPlanWidth = useUiStore((state) => state.setPlanWidth);
  const planDrawer = useUiStore((state) => state.planDrawer);
  const setPlanDrawer = useUiStore((state) => state.setPlanDrawer);
  const sideOpen = useUiStore((state) => state.sideOpen);
  const setSideOpen = useUiStore((state) => state.setSideOpen);
  const reading = useUiStore((state) => state.reading);
  const zoom = useUiStore((state) => state.zoom);

  useEffect(() => {
    function keepSelection(event: MouseEvent) {
      const target = event.target;
      if (!(target instanceof Element) || !target.closest("[data-editor-chrome]")) return;
      if (target.closest("input, textarea, select, [contenteditable='true']")) return;
      event.preventDefault();
    }
    document.addEventListener("mousedown", keepSelection);
    return () => document.removeEventListener("mousedown", keepSelection);
  }, []);

  function onResize(event: PointerEvent<HTMLDivElement>) {
    const move = (next: globalThis.PointerEvent) => setPlanWidth(next.clientX);
    const stop = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", stop);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", stop);
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      /* Le glisser suit la fenêtre même si la capture est refusée. */
    }
  }

  const planPane = (
    <div id="document-plan" className={`flex h-full flex-col ${planTitle ? "px-4 py-6" : "py-2 pl-3"}`}>
      {planTitle ? <p className="text-xs font-medium tracking-[0.16em] text-muted uppercase">{t("nav.plan")}</p> : null}
      <div className={planTitle ? "mt-4 min-h-0 flex-1 overflow-y-auto" : "min-h-0 flex-1"}>{plan}</div>
    </div>
  );

  return (
    <div className="flex h-svh flex-col overflow-hidden bg-paper">
      <div className="no-print shrink-0" data-editor-chrome="">
        {bar}
        {reading ? null : menus}
        {reading ? null : toolbar}
        {reading ? null : hint}
        {reading ? null : find}
      </div>
      <div className="relative flex min-h-0 flex-1">
        {!reading && navOpen ? (
          <aside
            data-editor-chrome=""
            style={{ width: planWidth }}
            className="no-print absolute inset-y-0 left-0 z-20 hidden h-full overflow-hidden border-r border-line bg-paper md:block"
          >
            {planPane}
            <div
              role="separator"
              aria-orientation="vertical"
              aria-label={t("nav.resize")}
              className="absolute inset-y-0 -right-1 w-2 cursor-col-resize"
              onPointerDown={onResize}
            />
          </aside>
        ) : null}
        <div className="document-scroll min-h-0 min-w-0 flex-1 overflow-y-auto">
          <div className="sheet-scroll">
            <div
              data-writing=""
              className="document-sheet my-6 border border-line bg-paper-raised md:my-8"
              style={{ ["--sheet-zoom" as string]: reading ? 1 : zoom }}
            >
              {children}
            </div>
          </div>
        </div>
        {sideOpen && side ? (
          <aside data-editor-chrome="" className="no-print absolute inset-y-0 right-0 z-20 hidden h-full w-[15%] min-w-56 max-w-80 overflow-hidden border-l border-line bg-paper md:block">
            {side}
          </aside>
        ) : null}
      </div>
      {!reading && planDrawer ? (
        <div className="no-print fixed inset-0 z-40 md:hidden">
          <button
            type="button"
            className="absolute inset-0 bg-ink/30"
            aria-label={t("nav.close")}
            onClick={() => setPlanDrawer(false)}
          />
          <aside className="relative h-full w-[min(18rem,85vw)] bg-paper shadow-xl">{planPane}</aside>
        </div>
      ) : null}
      {sideOpen && side ? (
        <div className="no-print fixed inset-0 z-40 md:hidden">
          <button
            type="button"
            className="absolute inset-0 bg-ink/30"
            aria-label={t("chrome.closePanel")}
            onClick={() => setSideOpen(false)}
          />
          <aside data-editor-chrome="" className="absolute top-0 right-0 h-full w-[min(20rem,90vw)] overflow-y-auto bg-paper shadow-xl">
            {side}
          </aside>
        </div>
      ) : null}
    </div>
  );
}
