import type { JSONContent } from "@tiptap/core";
import type { CompartmentType, FicheField } from "../types/compartments";
import { plainText } from "./tiptapText";
import { childrenOf } from "./compartments";

export type PageBlockType = CompartmentType;

export type PageSource = {
  id: string;
  parentId: string | null;
  position: number;
  type: PageBlockType;
  title: string;
  content: JSONContent;
  fields: FicheField[];
  collapsed: boolean;
};

export type OutlineNode = {
  id: string;
  parentId: string | null;
  position: number;
  type: PageBlockType | "heading";
  title: string;
  collapsed: boolean;
};

export function emptyPage(): JSONContent {
  return { type: "doc", content: [{ type: "paragraph" }] };
}

export function isPageBlock(node: JSONContent | undefined): node is JSONContent & { type: PageBlockType } {
  return node?.type === "section" || node?.type === "idea" || node?.type === "fiche";
}

export function isBlankPage(body: JSONContent | null | undefined) {
  const content = body?.content ?? [];
  if (content.length === 0) return true;
  return content.every((node) => node.type === "paragraph" && plainText(node).trim() === "");
}

export function emptyBlock(type: PageBlockType, fieldLabel = "Nom"): JSONContent {
  return {
    type,
    attrs: {
      id: crypto.randomUUID(),
      title: "",
      collapsed: false,
      fields: type === "fiche" ? [{ id: crypto.randomUUID(), label: fieldLabel, value: "" }] : [],
    },
    content: [{ type: "paragraph" }],
  };
}

export function pageFromCompartments(items: PageSource[]): JSONContent {
  function walk(parentId: string | null): JSONContent[] {
    return childrenOf(items, parentId).map((item) => {
      const nested = walk(item.id);
      const text = (item.content.content ?? []).filter((node) => node.type);
      const content = [...(text.length > 0 ? text : [{ type: "paragraph" }]), ...nested];
      return {
        type: item.type,
        attrs: {
          id: item.id,
          title: item.title,
          collapsed: item.collapsed,
          fields: item.type === "fiche" ? item.fields.map((field) => ({ ...field })) : [],
        },
        content,
      };
    });
  }
  const content = walk(null);
  return content.length > 0 ? { type: "doc", content } : emptyPage();
}

function headingLevel(node: JSONContent) {
  const level = node.attrs?.level;
  return typeof level === "number" && level >= 1 && level <= 5 ? level : 1;
}

export function outlineFromPage(body: JSONContent): OutlineNode[] {
  const items: OutlineNode[] = [];
  const positions = new Map<string | null, number>();
  function add(item: Omit<OutlineNode, "position">) {
    const position = positions.get(item.parentId) ?? 0;
    positions.set(item.parentId, position + 1);
    items.push({ ...item, position });
  }
  function walk(nodes: JSONContent[] | undefined, parentId: string | null) {
    const stack: { id: string; level: number }[] = [];
    for (const node of nodes ?? []) {
      const id = typeof node.attrs?.id === "string" ? node.attrs.id : "";
      if (node.type === "heading") {
        if (!id) continue;
        const level = headingLevel(node);
        while (stack.length > 0 && stack[stack.length - 1]!.level >= level) stack.pop();
        const parent = stack[stack.length - 1]?.id ?? parentId;
        add({
          id,
          parentId: parent,
          type: "heading",
          title: plainText(node),
          collapsed: false,
        });
        stack.push({ id, level });
        continue;
      }
      if (!isPageBlock(node) || !id) continue;
      const collapsed = node.attrs?.collapsed === true;
      const parent = stack[stack.length - 1]?.id ?? parentId;
      add({
        id,
        parentId: parent,
        type: node.type,
        title: typeof node.attrs?.title === "string" ? node.attrs.title : "",
        collapsed,
      });
      if (!collapsed) walk(node.content, id);
    }
  }
  walk(body.content, null);
  return items;
}

export function headingSectionEnd(list: JSONContent[], index: number) {
  const node = list[index];
  if (!node || node.type !== "heading") return index + 1;
  const level = headingLevel(node);
  let end = index + 1;
  while (end < list.length) {
    const next = list[end];
    if (next?.type === "heading" && headingLevel(next) <= level) break;
    end += 1;
  }
  return end;
}

function locate(body: JSONContent, id: string): { list: JSONContent[]; index: number } | null {
  function walk(list: JSONContent[]): { list: JSONContent[]; index: number } | null {
    for (let index = 0; index < list.length; index += 1) {
      const node = list[index];
      if (!node) continue;
      if (node.attrs?.id === id && (node.type === "heading" || isPageBlock(node))) return { list, index };
      const nested = walk(node.content ?? []);
      if (nested) return nested;
    }
    return null;
  }
  return walk(body.content ?? []);
}

function containsId(node: JSONContent, id: string | null): boolean {
  if (!id) return false;
  if (node.attrs?.id === id) return true;
  return (node.content ?? []).some((child) => containsId(child, id));
}

function outlineIndexes(list: JSONContent[]) {
  const indexes: number[] = [];
  list.forEach((node, index) => {
    if (node.type === "heading" || isPageBlock(node)) indexes.push(index);
  });
  return indexes;
}

function pieceEnd(list: JSONContent[], index: number, scope: "node" | "section") {
  if (scope === "section" && list[index]?.type === "heading") return headingSectionEnd(list, index);
  return index + 1;
}

function sliceContains(list: JSONContent[], start: number, end: number, id: string) {
  for (let index = start; index < end; index += 1) {
    const node = list[index];
    if (!node) continue;
    if (node.attrs?.id === id || containsId(node, id)) return true;
  }
  return false;
}

export function moveOutlinePiece(
  body: JSONContent,
  id: string,
  targetId: string | null,
  place: "before" | "after" | "into",
  scope: "node" | "section",
): JSONContent {
  const next = structuredClone(body);
  const from = locate(next, id);
  if (!from || !from.list[from.index]) return body;
  const start = from.index;
  const end = pieceEnd(from.list, start, scope);
  if (targetId && sliceContains(from.list, start, end, targetId)) return body;
  const slice = from.list.slice(start, end);
  let destList = next.content ?? [];
  let insertAt = destList.length;
  if (targetId) {
    const target = locate(next, targetId);
    const targetNode = target?.list[target.index];
    if (!target || !targetNode) return body;
    if (place === "into" && isPageBlock(targetNode)) {
      destList = targetNode.content ?? [];
      if (!targetNode.content) targetNode.content = destList;
      insertAt = destList.length;
    } else if (place === "into") {
      destList = target.list;
      insertAt = target.index + 1;
    } else if (place === "before") {
      destList = target.list;
      insertAt = target.index;
    } else {
      destList = target.list;
      insertAt = targetNode.type === "heading" ? headingSectionEnd(target.list, target.index) : target.index + 1;
    }
  }
  if (!next.content) next.content = destList;
  from.list.splice(start, end - start);
  if (from.list === destList && insertAt > start) insertAt -= end - start;
  destList.splice(Math.max(0, Math.min(insertAt, destList.length)), 0, ...slice);
  if ((next.content ?? []).length === 0) next.content = [{ type: "paragraph" }];
  return next;
}

export function duplicateOutlinePiece(body: JSONContent, id: string, scope: "node" | "section"): JSONContent {
  const next = structuredClone(body);
  const from = locate(next, id);
  if (!from || !from.list[from.index]) return body;
  const end = pieceEnd(from.list, from.index, scope);
  const slice = from.list.slice(from.index, end).map((node) => reassignIds(node));
  from.list.splice(end, 0, ...slice);
  return next;
}

export function removeOutlinePiece(body: JSONContent, id: string, scope: "node" | "section"): JSONContent {
  const next = structuredClone(body);
  const from = locate(next, id);
  if (!from || !from.list[from.index]) return body;
  const end = pieceEnd(from.list, from.index, scope);
  from.list.splice(from.index, end - from.index);
  if ((next.content ?? []).length === 0) next.content = [{ type: "paragraph" }];
  return next;
}

export function moveOutlineNode(body: JSONContent, id: string, parentId: string | null, index: number): JSONContent {
  const next = structuredClone(body);
  const from = locate(next, id);
  if (!from) return body;
  const node = from.list[from.index];
  if (!node || containsId(node, parentId)) return body;
  from.list.splice(from.index, 1);
  const parent = parentId ? locate(next, parentId) : null;
  if (parentId && (!parent || !isPageBlock(parent.list[parent.index]))) return body;
  const list = parentId ? (parent?.list[parent.index]?.content ?? []) : (next.content ?? []);
  if (parentId && parent?.list[parent.index] && !parent.list[parent.index]?.content) {
    parent.list[parent.index]!.content = list;
  }
  const slots = outlineIndexes(list);
  const at = index >= slots.length ? list.length : (slots[index] ?? list.length);
  list.splice(at, 0, node);
  return next;
}

export function removePageNode(body: JSONContent, id: string, mode: "subtree" | "promote"): JSONContent {
  const next = structuredClone(body);
  const from = locate(next, id);
  if (!from) return body;
  const node = from.list[from.index];
  if (!node) return body;
  if (mode === "promote") from.list.splice(from.index, 1, ...(node.content ?? []));
  else from.list.splice(from.index, 1);
  if ((next.content ?? []).length === 0) next.content = [{ type: "paragraph" }];
  return next;
}

export function hasNestedBlocks(body: JSONContent, id: string) {
  const from = locate(structuredClone(body), id);
  const node = from?.list[from.index];
  if (!node) return false;
  return (node.content ?? []).some((child) => isPageBlock(child) || hasBlockDeep(child));
}

function hasBlockDeep(node: JSONContent): boolean {
  if (isPageBlock(node)) return true;
  return (node.content ?? []).some((child) => hasBlockDeep(child));
}

export function reassignIds(node: JSONContent): JSONContent {
  const next = structuredClone(node);
  if (next.type === "heading" || isPageBlock(next)) {
    next.attrs = { ...(next.attrs ?? {}), id: crypto.randomUUID() };
  }
  if (next.content) next.content = next.content.map((child) => reassignIds(child));
  return next;
}

export function blockPlainText(node: JSONContent): string {
  const title = typeof node.attrs?.title === "string" ? node.attrs.title : "";
  const fields = Array.isArray(node.attrs?.fields) ? (node.attrs.fields as FicheField[]) : [];
  return [title, plainText(node), ...fields.flatMap((field) => [field.label, field.value])]
    .map((part) => part.trim())
    .filter(Boolean)
    .join(" ");
}

export function pageCounts(body: JSONContent) {
  const text = [plainText(body), ...collectTitles(body)].join(" ");
  const characters = [...text].length;
  const words = text.trim() ? text.trim().split(/\s+/).length : 0;
  return { words, characters };
}

function collectTitles(body: JSONContent): string[] {
  const parts: string[] = [];
  function walk(nodes: JSONContent[] | undefined) {
    for (const node of nodes ?? []) {
      if (typeof node.attrs?.title === "string") parts.push(node.attrs.title);
      const fields = node.attrs?.fields;
      if (Array.isArray(fields)) {
        for (const field of fields as FicheField[]) parts.push(field.label, field.value);
      }
      walk(node.content);
    }
  }
  walk(body.content);
  return parts;
}
