import { X } from "lucide-react";
import { useTranslation } from "react-i18next";
import { AssistantPanel } from "../../features/assistant/AssistantPanel";
import { CommentsPanel } from "../../features/comments/CommentsPanel";
import { HistoryPanel } from "../../features/documents/HistoryPanel";
import { useUiStore, type SideTab } from "../../stores/uiStore";
import type { FicheField, CompartmentType } from "../../types/compartments";
import type { MemberRole } from "../../types/documents";

export type SelectedBlock = {
  id: string;
  type: CompartmentType;
  title: string;
  fields: FicheField[];
};

const tabs: SideTab[] = ["assistant", "comments", "history", "properties"];

export function SidePanel({ block, documentId, role }: { block: SelectedBlock | null; documentId: string; role: MemberRole }) {
  const { t } = useTranslation();
  const tab = useUiStore((state) => state.sideTab);
  const openSide = useUiStore((state) => state.openSide);
  const setSideOpen = useUiStore((state) => state.setSideOpen);

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex items-start justify-between gap-2 border-b border-line/80 px-3 py-3">
        <div className="flex flex-wrap gap-1" role="tablist" aria-label={t("chrome.panel")}>
          {tabs.map((item) => (
            <button
              key={item}
              type="button"
              role="tab"
              aria-selected={tab === item}
              className={`rounded-md px-2 py-1 text-xs ${tab === item ? "bg-accent-soft text-accent" : "text-muted hover:bg-ink/5 hover:text-ink"}`}
              onClick={() => openSide(item)}
            >
              {t(`chrome.tabs.${item}`)}
            </button>
          ))}
        </div>
        <button
          type="button"
          className="rounded-full p-1 text-muted hover:bg-ink/5 hover:text-ink"
          aria-label={t("chrome.closePanel")}
          onClick={() => setSideOpen(false)}
        >
          <X size={16} aria-hidden />
        </button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4" role="tabpanel">
        {tab === "properties" ? (
          <Properties block={block} />
        ) : tab === "comments" ? (
          <CommentsPanel documentId={documentId} role={role} />
        ) : tab === "history" ? (
          <HistoryPanel documentId={documentId} role={role} />
        ) : (
          <AssistantPanel role={role} />
        )}
      </div>
    </div>
  );
}

function Properties({ block }: { block: SelectedBlock | null }) {
  const { t } = useTranslation();
  if (!block) return <p className="text-sm leading-relaxed text-muted">{t("chrome.noSelection")}</p>;
  return (
    <dl className="space-y-4 text-sm">
      <div>
        <dt className="text-xs tracking-[0.14em] text-muted uppercase">{t("chrome.type")}</dt>
        <dd className="mt-1 text-ink">{t(`compartments.${block.type}`)}</dd>
      </div>
      <div>
        <dt className="text-xs tracking-[0.14em] text-muted uppercase">{t("chrome.titleLabel")}</dt>
        <dd className="mt-1 text-ink">{block.title.trim() || t("documents.untitled")}</dd>
      </div>
      {block.type === "fiche" ? (
        <div>
          <dt className="text-xs tracking-[0.14em] text-muted uppercase">{t("chrome.fields")}</dt>
          <dd className="mt-2 space-y-2">
            {block.fields.length === 0 ? (
              <p className="text-muted">{t("chrome.noFields")}</p>
            ) : (
              block.fields.map((field) => (
                <p key={field.id}>
                  <span className="text-muted">{field.label}</span>
                  {field.value.trim() ? <span className="mt-0.5 block text-ink">{field.value}</span> : null}
                </p>
              ))
            )}
          </dd>
        </div>
      ) : null}
    </dl>
  );
}
