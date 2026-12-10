import { useEffect, useRef, useState } from "react";
import type { JSONContent } from "@tiptap/core";
import type { Editor } from "@tiptap/core";
import { useTranslation } from "react-i18next";
import { Dialog } from "../../components/ui/Dialog";
import { RichText } from "../../editor/RichText";
import { useEditorSession } from "../../editor/session";
import { useCollab } from "../collab/DocumentCollab";
import { useOpenSync } from "../collab/useOpenSync";
import { ReadingContent } from "../../editor/ReadingContent";
import {
  emptyBlock,
  emptyPage,
  isBlankPage,
  pageFromCompartments,
  removePageNode,
} from "../../lib/page";
import { listCompartments } from "../../services/compartments";
import { getDocumentBody, saveDocumentBody } from "../../services/documents";
import { recordDocumentVersion } from "../../services/versions";
import type { SaveStatus } from "../../types/documents";
import type { TemplateNode } from "../../types/templates";
import type { CompartmentType } from "../../types/compartments";

type TemplateChoice = { id: string; title: string; body: TemplateNode[] };

type Props = {
  documentId: string;
  editable: boolean;
  writing: boolean;
  templates: TemplateChoice[];
  onPage: (body: JSONContent) => void;
  onStatus: (status: SaveStatus) => void;
  onError: (message: string) => void;
  onSaveTemplate: (id: string) => void;
};

export function PageCanvas({ documentId, editable, writing, templates, onPage, onStatus, onError, onSaveTemplate }: Props) {
  const { t } = useTranslation();
  const collab = useCollab();
  const [initial, setInitial] = useState<JSONContent | null>(null);
  const [pendingDelete, setPendingDelete] = useState<{ id: string; nested: boolean } | null>(null);
  const saveTimer = useRef(0);
  const rootRef = useRef<HTMLDivElement>(null);
  const pageRef = useRef<JSONContent>(emptyPage());
  const onPageRef = useRef(onPage);
  const onStatusRef = useRef(onStatus);
  const onErrorRef = useRef(onError);
  const onSaveRef = useRef(onSaveTemplate);
  const editableRef = useRef(editable);
  editableRef.current = editable;
  onPageRef.current = onPage;
  onStatusRef.current = onStatus;
  onErrorRef.current = onError;
  onSaveRef.current = onSaveTemplate;
  const binding = useOpenSync(documentId, initial ?? emptyPage(), { mode: "page", enabled: Boolean(initial) && editable });

  useEffect(() => {
    let cancelled = false;
    setInitial(null);
    void (async () => {
      try {
        const [body, items] = await Promise.all([getDocumentBody(documentId), listCompartments(documentId)]);
        let page = body;
        if (isBlankPage(page) && items.length > 0) {
          page = pageFromCompartments(items);
          if (editableRef.current) {
            await saveDocumentBody(documentId, page);
            await recordDocumentVersion(documentId, page);
          }
        }
        if (cancelled) return;
        pageRef.current = page;
        setInitial(page);
        onPageRef.current(page);
      } catch (caught) {
        if (!cancelled) onErrorRef.current(caught instanceof Error ? caught.message : t("documents.missing"));
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [documentId, t]);

  useEffect(() => () => window.clearTimeout(saveTimer.current), []);

  function remember(content: JSONContent) {
    pageRef.current = content;
    onPageRef.current(content);
    if (!editable) return;
    window.clearTimeout(saveTimer.current);
    saveTimer.current = window.setTimeout(() => {
      if (!navigator.onLine) {
        onStatusRef.current("offline");
        return;
      }
      onStatusRef.current("saving");
      const body = pageRef.current;
      void saveDocumentBody(documentId, body)
        .then(() => {
          onStatusRef.current("saved");
          return recordDocumentVersion(documentId, body);
        })
        .catch(() => onStatusRef.current("error"));
    }, 600);
  }

  useEffect(() => {
    const editor = useEditorSession.getState().editor;
    if (!editor || editor.storage.section === undefined) return;
    editor.storage.section.askDelete = (id, nested) => setPendingDelete({ id, nested });
    editor.storage.section.saveTemplate = (id) => onSaveRef.current(id);
  }, [binding, initial]);

  function insertAt(type: CompartmentType) {
    const editor = useEditorSession.getState().editor;
    if (!editor) return;
    editor.chain().focus().insertContent(emptyBlock(type, t("compartments.defaultName"))).run();
  }

  function insertTemplate(templateId: string) {
    const editor = useEditorSession.getState().editor;
    const template = templates.find((item) => item.id === templateId);
    if (!editor || !template) return;
    const blocks = pageFromCompartments(template.body).content ?? [];
    editor.chain().focus().insertContent(blocks).run();
  }

  useEffect(() => {
    const sheet = rootRef.current?.closest("[data-writing]");
    if (!(sheet instanceof HTMLElement) || !writing) return;
    const placeCaret = (event: MouseEvent) => {
      if (event.button !== 0) return;
      const target = event.target;
      if (!(target instanceof Element)) return;
      if (target.closest("input, textarea, button, a, label, [role='menu'], [contenteditable='false']")) return;
      const editor = useEditorSession.getState().editor;
      if (!editor || editor.isDestroyed || !editor.isEditable) return;
      const inside = Boolean(target.closest(".ProseMirror"));
      if (isBlankPage(editor.getJSON())) {
        event.preventDefault();
        editor.chain().focus().setTextSelection(1).run();
        return;
      }
      if (inside && editor.view.posAtCoords({ left: event.clientX, top: event.clientY })) return;
      event.preventDefault();
      const box = editor.view.dom.getBoundingClientRect();
      const hit = editor.view.posAtCoords({
        left: Math.min(Math.max(event.clientX, box.left + 8), Math.max(box.left + 8, box.right - 8)),
        top: Math.min(Math.max(event.clientY, box.top + 4), Math.max(box.top + 4, box.bottom - 4)),
      });
      if (hit) editor.chain().focus().setTextSelection(hit.pos).run();
      else if (event.clientY > box.top + box.height / 2) editor.chain().focus("end").run();
      else editor.chain().focus().setTextSelection(1).run();
    };
    sheet.addEventListener("mousedown", placeCaret);
    return () => sheet.removeEventListener("mousedown", placeCaret);
  }, [writing, initial]);

  const showEditor = Boolean(initial) && (!editable || Boolean(binding && collab?.user));

  return (
    <div ref={rootRef} className="relative flex min-h-full flex-1 flex-col">
      {showEditor && initial ? (
        <RichText
          compartmentId={documentId}
          initialContent={initial}
          editable={writing}
          placeholder=""
          label={t("chrome.page")}
          templates={templates.map((template) => ({ id: template.id, title: template.title }))}
          collaboration={
            editable && binding && collab?.user
              ? { document: binding.document, awareness: binding.awareness, user: { name: collab.user.name, color: collab.user.color } }
              : null
          }
          onChange={remember}
          onCreateCompartment={(type) => insertAt(type)}
          onInsertTemplate={insertTemplate}
          onInsertFile={() => document.getElementById("document-file")?.click()}
        />
      ) : initial ? (
        <ReadingContent content={initial} />
      ) : null}
      <Dialog
        open={pendingDelete !== null}
        title={pendingDelete?.nested ? t("compartments.deleteParentTitle") : t("compartments.deleteTitle")}
        description={pendingDelete?.nested ? t("compartments.deleteParentBody") : t("compartments.deleteBody")}
        confirmLabel={pendingDelete?.nested ? t("compartments.deleteWithChildren") : t("compartments.delete")}
        alternateLabel={pendingDelete?.nested ? t("compartments.promoteChildren") : undefined}
        cancelLabel={t("documents.cancel")}
        onClose={() => setPendingDelete(null)}
        onConfirm={() => applyDelete("subtree")}
        onAlternate={() => applyDelete("promote")}
      />
    </div>
  );

  function applyDelete(mode: "subtree" | "promote") {
    const editor = useEditorSession.getState().editor;
    if (!editor || !pendingDelete) return;
    replacePage(editor, removePageNode(editor.getJSON(), pendingDelete.id, mode));
    setPendingDelete(null);
  }
}

function replacePage(editor: Editor, body: JSONContent) {
  editor.commands.command(({ tr, state }) => {
    const node = state.schema.nodeFromJSON(body);
    tr.replaceWith(0, state.doc.content.size, node.content);
    return true;
  });
}
