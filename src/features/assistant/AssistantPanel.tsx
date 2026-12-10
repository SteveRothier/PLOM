import { useState } from "react";
import { useEditorState } from "@tiptap/react";
import { useTranslation } from "react-i18next";
import { useEditorSession } from "../../editor/session";
import type { MemberRole } from "../../types/documents";
import { cleanSpaces, firstSentence, listItems, type ProposalKind } from "./propose";

type Props = {
  role: MemberRole;
};

type Draft = {
  from: number;
  to: number;
  source: string;
  kind: ProposalKind;
  text: string;
  items: string[];
};

export function AssistantPanel({ role }: Props) {
  const { t } = useTranslation();
  const editor = useEditorSession((state) => state.editor);
  const canWrite = role === "owner" || role === "editor";
  const [draft, setDraft] = useState<Draft | null>(null);
  const [notice, setNotice] = useState("");
  const selection = useEditorState({
    editor,
    selector: ({ editor: current }) => {
      if (!current || current.state.selection.empty) return "";
      const { from, to } = current.state.selection;
      return current.state.doc.textBetween(from, to, "\n");
    },
  });

  function propose(kind: ProposalKind) {
    if (!editor || editor.state.selection.empty) return;
    const { from, to } = editor.state.selection;
    const source = editor.state.doc.textBetween(from, to, "\n");
    const items = kind === "list" ? listItems(source) : [];
    const text = kind === "spaces" ? cleanSpaces(source) : kind === "sentence" ? firstSentence(source) : items.map((item) => `• ${item}`).join("\n");
    setNotice("");
    setDraft({ from, to, source, kind, text, items });
  }

  function accept() {
    if (!editor || !draft || !canWrite) return;
    const current = editor.state.doc.textBetween(draft.from, draft.to, "\n");
    if (current !== draft.source) {
      setNotice(t("chrome.assistantMoved"));
      return;
    }
    const content =
      draft.kind === "list"
        ? {
            type: "bulletList",
            content: draft.items.map((item) => ({
              type: "listItem",
              content: [{ type: "paragraph", content: item ? [{ type: "text", text: item }] : [] }],
            })),
          }
        : draft.text;
    editor.chain().focus().insertContentAt({ from: draft.from, to: draft.to }, content).run();
    setDraft(null);
  }

  if (!selection) {
    return <p className="text-sm leading-relaxed text-muted">{t("chrome.assistantEmpty")}</p>;
  }

  return (
    <div className="space-y-3">
      <p className="text-sm leading-relaxed text-muted">{t("chrome.assistantHint")}</p>
      <p className="line-clamp-4 text-sm text-ink">{selection}</p>
      <div className="flex flex-col items-start gap-2">
        <button type="button" className="text-sm text-accent hover:underline" onClick={() => propose("spaces")}>
          {t("chrome.assistantSpaces")}
        </button>
        <button type="button" className="text-sm text-accent hover:underline" onClick={() => propose("list")}>
          {t("chrome.assistantList")}
        </button>
        <button type="button" className="text-sm text-accent hover:underline" onClick={() => propose("sentence")}>
          {t("chrome.assistantSentence")}
        </button>
      </div>
      {draft ? (
        <div className="space-y-3 border-t border-line pt-3">
          <p className="whitespace-pre-wrap text-sm text-ink">{draft.text}</p>
          {canWrite ? (
            <div className="flex gap-2">
              <button type="button" className="rounded-full bg-accent px-3 py-1 text-sm text-paper-raised" onClick={accept}>
                {t("chrome.assistantAccept")}
              </button>
              <button type="button" className="rounded-full px-3 py-1 text-sm text-muted hover:bg-ink/5" onClick={() => setDraft(null)}>
                {t("chrome.assistantRefuse")}
              </button>
            </div>
          ) : null}
        </div>
      ) : null}
      {notice ? <p className="text-sm text-danger">{notice}</p> : null}
    </div>
  );
}
