import { useEffect, useRef, useState } from "react";
import { useEditorState } from "@tiptap/react";
import { bodyMatchRanges, replaceBody, selectBodyMatch } from "../../editor/find";
import { useEditorSession } from "../../editor/session";
import { matchIndex } from "../../lib/find";
import { useUiStore } from "../../stores/uiStore";
import type { FicheField } from "../../types/compartments";

type Hit =
  | { kind: "text"; from: number; to: number }
  | { kind: "title"; pos: number }
  | { kind: "field"; pos: number; fieldId: string; part: "label" | "value" };

export function useFind({ editable }: { editable: boolean }) {
  const editor = useEditorSession((state) => state.editor);
  const version = useEditorState({
    editor,
    selector: (snapshot) => snapshot.editor?.state.doc.content.size ?? 0,
  });
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [replacement, setReplacement] = useState("");
  const [cursor, setCursor] = useState(0);
  const queryRef = useRef<HTMLInputElement>(null);
  const replaceRef = useRef<HTMLInputElement>(null);
  const focusReplace = useRef(false);
  const revealed = useRef(false);
  const hits = collect(editor, query, version ?? 0);
  const safeCursor = hits.length === 0 ? 0 : Math.min(cursor, hits.length - 1);

  useEffect(() => {
    if (!open) return;
    const field = focusReplace.current ? replaceRef.current : queryRef.current;
    focusReplace.current = false;
    field?.focus();
  }, [open]);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (!(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== "f") return;
      if (useUiStore.getState().reading) return;
      event.preventDefault();
      focusReplace.current = false;
      setOpen(true);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    if (!open || !query.trim() || !editor) return;
    const first = collect(editor, query, version ?? 0)[0];
    if (!first) return;
    revealed.current = false;
    setCursor(0);
    reveal(editor, first, query);
  }, [open, query, editor]);

  function openFind(mode: "find" | "replace" = "find") {
    focusReplace.current = mode === "replace";
    setOpen(true);
  }

  function step(direction: 1 | -1) {
    if (!editor || hits.length === 0) return;
    const next = direction === 1 && !revealed.current ? safeCursor : (safeCursor + direction + hits.length) % hits.length;
    revealed.current = true;
    setCursor(next);
    const hit = hits[next];
    if (hit) reveal(editor, hit, query);
  }

  function apply(target: number | "all") {
    if (!editable || !editor || !query.trim()) return;
    if (target === "all") {
      replaceBody(editor, query, replacement, "all");
      replaceAttrs(editor, query, replacement);
      return;
    }
    const hit = hits[target];
    if (!hit) return;
    if (hit.kind === "text") replaceBody(editor, query, replacement, rangesBefore(hits, target));
    else replaceAttr(editor, hit, query, replacement);
  }

  const countLabel = hits.length === 0 ? "0" : `${safeCursor + 1} / ${hits.length}`;

  return {
    open,
    query,
    replacement,
    queryRef,
    replaceRef,
    countLabel,
    canReplace: editable && hits.length > 0 && query.trim().length > 0,
    openFind,
    closeFind: () => setOpen(false),
    setQuery: (value: string) => {
      revealed.current = false;
      setCursor(0);
      setQuery(value);
    },
    setReplacement,
    previous: () => step(-1),
    next: () => step(1),
    replace: () => apply(safeCursor),
    replaceAll: () => apply("all"),
  };
}

function collect(editor: ReturnType<typeof useEditorSession.getState>["editor"], query: string, _version: number): Hit[] {
  if (!editor || !query.trim()) return [];
  const text = bodyMatchRanges(editor.state.doc, query).map((range) => ({ kind: "text" as const, ...range }));
  const attrs: Hit[] = [];
  const needle = query.trim().toLowerCase();
  editor.state.doc.descendants((node, pos) => {
    const title = node.attrs.title;
    if (typeof title === "string" && title.toLowerCase().includes(needle)) attrs.push({ kind: "title", pos });
    const fields = node.attrs.fields;
    if (!Array.isArray(fields)) return;
    for (const field of fields as FicheField[]) {
      if (field.label.toLowerCase().includes(needle)) attrs.push({ kind: "field", pos, fieldId: field.id, part: "label" });
      if (field.value.toLowerCase().includes(needle)) attrs.push({ kind: "field", pos, fieldId: field.id, part: "value" });
    }
  });
  return [...text, ...attrs];
}

function rangesBefore(hits: Hit[], index: number) {
  return hits.slice(0, index).filter((hit) => hit.kind === "text").length;
}

function reveal(editor: NonNullable<ReturnType<typeof useEditorSession.getState>["editor"]>, hit: Hit, query: string) {
  if (hit.kind === "text") {
    selectBodyMatch(editor, query, bodyMatchRanges(editor.state.doc, query).findIndex((range) => range.from === hit.from));
    return;
  }
  const node = editor.state.doc.nodeAt(hit.pos);
  const id = node?.attrs.id;
  if (typeof id !== "string") return;
  document.querySelector(`[data-block-id="${CSS.escape(id)}"]`)?.scrollIntoView({ behavior: "smooth", block: "center" });
  const selector = hit.kind === "title" ? "input" : `[data-field-${hit.part === "label" ? "label" : "id"}="${CSS.escape(hit.fieldId)}"]`;
  const root = document.querySelector(`[data-block-id="${CSS.escape(id)}"]`);
  const input = root?.querySelector(selector);
  if (input instanceof HTMLInputElement) {
    const at = matchIndex(input.value, query, 0);
    input.focus();
    if (at >= 0) input.setSelectionRange(at, at + query.trim().length);
  }
}

function replaceAttr(editor: NonNullable<ReturnType<typeof useEditorSession.getState>["editor"]>, hit: Exclude<Hit, { kind: "text" }>, query: string, replacement: string) {
  const node = editor.state.doc.nodeAt(hit.pos);
  if (!node) return;
  if (hit.kind === "title" && typeof node.attrs.title === "string") {
    editor.view.dispatch(
      editor.state.tr.setNodeMarkup(hit.pos, undefined, {
        ...node.attrs,
        title: node.attrs.title.replace(new RegExp(escapeRegExp(query.trim()), "i"), replacement),
      }),
    );
    return;
  }
  if (hit.kind !== "field" || !Array.isArray(node.attrs.fields)) return;
  const fields = (node.attrs.fields as FicheField[]).map((field) => {
    if (field.id !== hit.fieldId) return field;
    const key = hit.part;
    return { ...field, [key]: field[key].replace(new RegExp(escapeRegExp(query.trim()), "i"), replacement) };
  });
  editor.view.dispatch(editor.state.tr.setNodeMarkup(hit.pos, undefined, { ...node.attrs, fields }));
}

function replaceAttrs(editor: NonNullable<ReturnType<typeof useEditorSession.getState>["editor"]>, query: string, replacement: string) {
  let tr = editor.state.tr;
  let changed = false;
  editor.state.doc.descendants((node, pos) => {
    const title = typeof node.attrs.title === "string" ? node.attrs.title : null;
    const fields = Array.isArray(node.attrs.fields) ? (node.attrs.fields as FicheField[]) : null;
    if (!title && !fields) return;
    const pattern = new RegExp(escapeRegExp(query.trim()), "ig");
    const nextTitle = title ? title.replace(pattern, replacement) : title;
    const nextFields = fields?.map((field) => ({
      ...field,
      label: field.label.replace(pattern, replacement),
      value: field.value.replace(pattern, replacement),
    }));
    if (nextTitle === title && JSON.stringify(nextFields) === JSON.stringify(fields)) return;
    tr = tr.setNodeMarkup(pos, undefined, { ...node.attrs, title: nextTitle ?? node.attrs.title, fields: nextFields ?? node.attrs.fields });
    changed = true;
  });
  if (changed) editor.view.dispatch(tr);
}

function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
