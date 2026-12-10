import { useEffect, useRef, useState } from "react";
import { useEditorState } from "@tiptap/react";
import { bodyMatchRanges, replaceBody, selectBodyMatch } from "../../editor/find";
import { useEditorSession } from "../../editor/session";
import { matchIndex } from "../../lib/find";
import { useUiStore } from "../../stores/uiStore";
import type { Node as ProseNode } from "@tiptap/pm/model";
import type { FicheField } from "../../types/compartments";

type Hit =
  | { kind: "text"; from: number; to: number }
  | { kind: "title"; pos: number }
  | { kind: "field"; pos: number; fieldId: string; part: "label" | "value" };

export type SearchHit = Hit & {
  anchorId: string | null;
  nodeType: string;
  parentTitle: string;
  excerpt: string;
};

export function useFind({ editable }: { editable: boolean }) {
  const editor = useEditorSession((state) => state.editor);
  const version = useEditorState({
    editor,
    selector: (snapshot) => snapshot.editor?.state.doc.content.size ?? 0,
  });
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [replacement, setReplacement] = useState("");
  const [matchCase, setMatchCase] = useState(false);
  const [cursor, setCursor] = useState(0);
  const [focusTick, setFocusTick] = useState(0);
  const queryRef = useRef<HTMLInputElement>(null);
  const replaceRef = useRef<HTMLInputElement>(null);
  const focusReplace = useRef(false);
  const revealed = useRef(false);
  const hits = collect(editor, query, version ?? 0, matchCase);
  const safeCursor = hits.length === 0 ? 0 : Math.min(cursor, hits.length - 1);

  useEffect(() => {
    if (focusTick === 0) return;
    const field = focusReplace.current ? replaceRef.current : queryRef.current;
    focusReplace.current = false;
    field?.focus();
  }, [focusTick]);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (!(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== "f") return;
      if (useUiStore.getState().reading) return;
      event.preventDefault();
      focusReplace.current = false;
      setFocusTick((value) => value + 1);
      setOpen(true);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    if (!open || !query.trim() || !editor) return;
    const first = collect(editor, query, version ?? 0, matchCase)[0];
    if (!first) return;
    revealed.current = false;
    setCursor(0);
    reveal(editor, first, query, matchCase);
  }, [open, query, editor, matchCase]);

  function openFind(mode: "find" | "replace" = "find") {
    focusReplace.current = mode === "replace";
    setFocusTick((value) => value + 1);
    setOpen(true);
  }

  function step(direction: 1 | -1) {
    if (!editor || hits.length === 0) return;
    const next = direction === 1 && !revealed.current ? safeCursor : (safeCursor + direction + hits.length) % hits.length;
    revealed.current = true;
    setCursor(next);
    const hit = hits[next];
    if (hit) reveal(editor, hit, query, matchCase);
  }

  function choose(index: number) {
    const hit = hits[index];
    if (!editor || !hit) return null;
    revealed.current = true;
    setCursor(index);
    reveal(editor, hit, query, matchCase);
    return hit.anchorId;
  }

  function apply(target: number | "all") {
    if (!editable || !editor || !query.trim()) return;
    if (target === "all") {
      replaceBody(editor, query, replacement, "all", matchCase);
      replaceAttrs(editor, query, replacement, matchCase);
      return;
    }
    const hit = hits[target];
    if (!hit) return;
    if (hit.kind === "text") replaceBody(editor, query, replacement, rangesBefore(hits, target), matchCase);
    else replaceAttr(editor, hit, query, replacement, matchCase);
  }

  const countLabel = hits.length === 0 ? "0" : `${safeCursor + 1} / ${hits.length}`;

  return {
    open,
    query,
    replacement,
    queryRef,
    replaceRef,
    countLabel,
    hits,
    matchCase,
    canReplace: editable && hits.length > 0 && query.trim().length > 0,
    openFind,
    closeFind: () => setOpen(false),
    setQuery: (value: string) => {
      revealed.current = false;
      setCursor(0);
      setOpen(true);
      setQuery(value);
    },
    setReplacement,
    setMatchCase,
    previous: () => step(-1),
    next: () => step(1),
    replace: () => apply(safeCursor),
    replaceAll: () => apply("all"),
    choose,
  };
}

function collect(editor: ReturnType<typeof useEditorSession.getState>["editor"], query: string, _version: number, caseSensitive: boolean): SearchHit[] {
  if (!editor || !query.trim()) return [];
  const doc = editor.state.doc;
  const text = bodyMatchRanges(doc, query, caseSensitive).map((range) => ({ kind: "text" as const, ...range }));
  const attrs: Hit[] = [];
  const raw = query.trim();
  const needle = caseSensitive ? raw : raw.toLowerCase();
  doc.descendants((node, pos) => {
    const title = node.attrs.title;
    if (typeof title === "string" && (caseSensitive ? title : title.toLowerCase()).includes(needle)) attrs.push({ kind: "title", pos });
    const fields = node.attrs.fields;
    if (!Array.isArray(fields)) return;
    for (const field of fields as FicheField[]) {
      const label = caseSensitive ? field.label : field.label.toLowerCase();
      const value = caseSensitive ? field.value : field.value.toLowerCase();
      if (label.includes(needle)) attrs.push({ kind: "field", pos, fieldId: field.id, part: "label" });
      if (value.includes(needle)) attrs.push({ kind: "field", pos, fieldId: field.id, part: "value" });
    }
  });
  return [...text, ...attrs].map((hit) => ({ ...hit, ...contextOf(doc, hit, raw) }));
}

function contextOf(doc: ProseNode, hit: Hit, query: string) {
  const pos = hit.kind === "text" ? hit.from : hit.pos;
  const $pos = doc.resolve(Math.min(pos, doc.content.size));
  let headingId: string | null = null;
  let headingTitle = "";
  doc.nodesBetween(0, Math.min(pos + 1, doc.content.size), (node) => {
    if (node.type.name !== "heading") return;
    headingTitle = node.textContent;
    if (typeof node.attrs.id === "string") headingId = node.attrs.id;
  });
  let nodeType = "paragraph";
  let anchorId: string | null = headingId;
  for (let depth = $pos.depth; depth > 0; depth -= 1) {
    const node = $pos.node(depth);
    const name = node.type.name;
    if (name !== "heading" && name !== "section" && name !== "idea" && name !== "fiche") continue;
    nodeType = name;
    if (typeof node.attrs.id === "string") anchorId = node.attrs.id;
    if (name === "heading") break;
  }
  let excerpt = "";
  if (hit.kind === "text") excerpt = doc.textBetween(Math.max(0, hit.from - 24), Math.min(doc.content.size, hit.to + 24), " ");
  else if (hit.kind === "title") excerpt = typeof doc.nodeAt(hit.pos)?.attrs.title === "string" ? doc.nodeAt(hit.pos)?.attrs.title : "";
  else {
    const fields = doc.nodeAt(hit.pos)?.attrs.fields;
    const field = Array.isArray(fields) ? (fields as FicheField[]).find((item) => item.id === hit.fieldId) : undefined;
    excerpt = field ? field[hit.part] : "";
  }
  return { anchorId, nodeType, parentTitle: nodeType === "heading" ? "" : headingTitle, excerpt: excerpt.replace(/\s+/g, " ").trim() || query };
}

function rangesBefore(hits: Hit[], index: number) {
  return hits.slice(0, index).filter((hit) => hit.kind === "text").length;
}

function reveal(editor: NonNullable<ReturnType<typeof useEditorSession.getState>["editor"]>, hit: Hit, query: string, caseSensitive: boolean) {
  if (hit.kind === "text") {
    selectBodyMatch(editor, query, bodyMatchRanges(editor.state.doc, query, caseSensitive).findIndex((range) => range.from === hit.from), caseSensitive);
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

function replaceAttr(editor: NonNullable<ReturnType<typeof useEditorSession.getState>["editor"]>, hit: Exclude<Hit, { kind: "text" }>, query: string, replacement: string, caseSensitive = false) {
  const node = editor.state.doc.nodeAt(hit.pos);
  if (!node) return;
  if (hit.kind === "title" && typeof node.attrs.title === "string") {
    editor.view.dispatch(
      editor.state.tr.setNodeMarkup(hit.pos, undefined, {
        ...node.attrs,
        title: node.attrs.title.replace(new RegExp(escapeRegExp(query.trim()), caseSensitive ? "" : "i"), replacement),
      }),
    );
    return;
  }
  if (hit.kind !== "field" || !Array.isArray(node.attrs.fields)) return;
  const fields = (node.attrs.fields as FicheField[]).map((field) => {
    if (field.id !== hit.fieldId) return field;
    const key = hit.part;
    return { ...field, [key]: field[key].replace(new RegExp(escapeRegExp(query.trim()), caseSensitive ? "" : "i"), replacement) };
  });
  editor.view.dispatch(editor.state.tr.setNodeMarkup(hit.pos, undefined, { ...node.attrs, fields }));
}

function replaceAttrs(editor: NonNullable<ReturnType<typeof useEditorSession.getState>["editor"]>, query: string, replacement: string, caseSensitive = false) {
  let tr = editor.state.tr;
  let changed = false;
  editor.state.doc.descendants((node, pos) => {
    const title = typeof node.attrs.title === "string" ? node.attrs.title : null;
    const fields = Array.isArray(node.attrs.fields) ? (node.attrs.fields as FicheField[]) : null;
    if (!title && !fields) return;
    const pattern = new RegExp(escapeRegExp(query.trim()), caseSensitive ? "g" : "ig");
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
