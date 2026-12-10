import { useEffect, useState } from "react";
import type { JSONContent } from "@tiptap/core";
import { useTranslation } from "react-i18next";
import { Dialog } from "../../components/ui/Dialog";
import { ReadingContent } from "../../editor/ReadingContent";
import { useEditorSession } from "../../editor/session";
import { saveDocumentBody } from "../../services/documents";
import { getDocumentVersion, listDocumentVersions, useVersionTick, type DocumentVersion } from "../../services/versions";
import type { MemberRole } from "../../types/documents";

type Props = {
  documentId: string;
  role: MemberRole;
};

export function HistoryPanel({ documentId, role }: Props) {
  const { t, i18n } = useTranslation();
  const tick = useVersionTick();
  const canRestore = role === "owner" || role === "editor";
  const [items, setItems] = useState<DocumentVersion[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [preview, setPreview] = useState<JSONContent | null>(null);
  const [pending, setPending] = useState<JSONContent | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    void listDocumentVersions(documentId)
      .then((next) => {
        if (!cancelled) setItems(next);
      })
      .catch((caught: unknown) => {
        if (!cancelled) setError(caught instanceof Error ? caught.message : t("chrome.historyFailed"));
      });
    return () => {
      cancelled = true;
    };
  }, [documentId, tick, t]);

  async function open(id: string) {
    setSelected(id);
    setError("");
    try {
      setPreview(await getDocumentVersion(id));
    } catch (caught) {
      setPreview(null);
      setError(caught instanceof Error ? caught.message : t("chrome.historyFailed"));
    }
  }

  function restore(body: JSONContent) {
    const editor = useEditorSession.getState().editor;
    if (editor) {
      editor.commands.command(({ tr, state }) => {
        const node = state.schema.nodeFromJSON(body);
        tr.replaceWith(0, state.doc.content.size, node.content);
        return true;
      });
      return;
    }
    void saveDocumentBody(documentId, body).catch(() => setError(t("chrome.historyFailed")));
  }

  return (
    <div className="space-y-3">
      {error ? <p className="text-sm text-danger">{error}</p> : null}
      {items.length === 0 ? <p className="text-sm leading-relaxed text-muted">{t("chrome.historyEmpty")}</p> : null}
      <ul className="space-y-1">
        {items.map((item) => (
          <li key={item.id}>
            <button
              type="button"
              className={`w-full rounded-lg px-2 py-2 text-left ${selected === item.id ? "bg-accent-soft" : "hover:bg-ink/5"}`}
              onClick={() => void open(item.id)}
            >
              <span className="block truncate text-sm text-ink">
                {new Date(item.createdAt).toLocaleString(i18n.language)}
              </span>
              <span className="block truncate text-xs text-muted">{item.authorName}</span>
            </button>
          </li>
        ))}
      </ul>
      {preview ? (
        <div className="space-y-3 border-t border-line pt-3">
          <div className="max-h-80 overflow-y-auto text-sm">
            <ReadingContent content={preview} />
          </div>
          {canRestore ? (
            <button type="button" className="rounded-full bg-accent px-3 py-1 text-sm text-paper-raised" onClick={() => setPending(preview)}>
              {t("chrome.historyRestore")}
            </button>
          ) : null}
        </div>
      ) : null}
      <Dialog
        open={pending !== null}
        title={t("chrome.historyRestoreTitle")}
        description={t("chrome.historyRestoreBody")}
        confirmLabel={t("chrome.historyRestore")}
        confirmVariant="primary"
        cancelLabel={t("documents.cancel")}
        onClose={() => setPending(null)}
        onConfirm={() => {
          if (pending) restore(pending);
          setPending(null);
        }}
      />
    </div>
  );
}
