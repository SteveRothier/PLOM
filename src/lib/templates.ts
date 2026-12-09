import type { JSONContent } from "@tiptap/core";
import { descendantIds } from "./compartments";
import { isPageBlock } from "./page";
import { plainText } from "./tiptapText";
import { emptyContent, type Compartment, type CompartmentType, type FicheField } from "../types/compartments";
import type { TemplateNode } from "../types/templates";
import type { DraftStorage } from "./drafts";

export type TemplateDraft = {
  title: string;
  description: string;
  body: TemplateNode[];
  savedAt: string;
};

function key(id: string) {
  return `plom:template:${id}`;
}

export function templateNodesFromPage(body: JSONContent): TemplateNode[] {
  const nodes: TemplateNode[] = [];
  function visit(list: JSONContent[], parentId: string | null) {
    const blocks = list.filter((node) => isPageBlock(node));
    const loose = list.filter((node) => !isPageBlock(node));
    let position = 0;
    if (!parentId && loose.some((node) => plainText(node).trim())) {
      nodes.push({
        id: crypto.randomUUID(),
        parentId: null,
        type: "section",
        title: "",
        position: position,
        content: { type: "doc", content: loose.length > 0 ? loose : [{ type: "paragraph" }] },
        fields: [],
        collapsed: false,
      });
      position += 1;
    }
    for (const node of blocks) {
      const id = typeof node.attrs?.id === "string" ? node.attrs.id : crypto.randomUUID();
      const inner = (node.content ?? []).filter((child) => !isPageBlock(child));
      nodes.push({
        id,
        parentId,
        type: node.type as CompartmentType,
        title: typeof node.attrs?.title === "string" ? node.attrs.title : "",
        position,
        content: { type: "doc", content: inner.length > 0 ? inner : [{ type: "paragraph" }] },
        fields: Array.isArray(node.attrs?.fields) ? (node.attrs.fields as FicheField[]) : [],
        collapsed: node.attrs?.collapsed === true,
      });
      position += 1;
      visit((node.content ?? []).filter((child) => isPageBlock(child)), id);
    }
  }
  visit(body.content ?? [], null);
  return nodes;
}

export function templateNodesFromCompartments(items: Compartment[]): TemplateNode[] {
  return items.map((item) => ({
    id: item.id,
    parentId: item.parentId,
    type: item.type,
    title: item.title,
    position: item.position,
    content: item.content,
    fields: item.fields.map((field) => ({ ...field })),
    collapsed: item.collapsed,
  }));
}

export function snapshotSubtree(items: Compartment[], rootId: string): TemplateNode[] {
  const keep = new Set([rootId, ...descendantIds(items, rootId)]);
  return templateNodesFromCompartments(items.filter((item) => keep.has(item.id))).map((node) =>
    node.id === rootId ? { ...node, parentId: null } : node,
  );
}

export function instantiateTemplate(nodes: TemplateNode[], nextId: () => string): TemplateNode[] {
  const ids = new Map(nodes.map((node) => [node.id, nextId()]));
  return nodes.map((node) => ({
    id: ids.get(node.id) ?? nextId(),
    parentId: node.parentId ? (ids.get(node.parentId) ?? null) : null,
    type: node.type,
    title: node.title,
    position: node.position,
    content: structuredClone(node.content ?? emptyContent),
    fields: node.fields.map((field) => ({ ...field, id: nextId() })),
    collapsed: node.collapsed,
  }));
}

export function placeTemplateRoots(nodes: TemplateNode[], parentId: string | null, index: number) {
  const roots = nodes
    .filter((node) => node.parentId === null)
    .sort((left, right) => left.position - right.position || left.id.localeCompare(right.id));
  const positions = new Map(roots.map((node, offset) => [node.id, index + offset]));
  return nodes.map((node) => {
    const position = positions.get(node.id);
    if (position === undefined) return node;
    return { ...node, parentId, position };
  });
}

export function templateInsertOrder(nodes: TemplateNode[]) {
  const ids = new Set(nodes.map((node) => node.id));
  const pending = [...nodes];
  const ordered: TemplateNode[] = [];
  while (pending.length > 0) {
    const index = pending.findIndex(
      (node) =>
        node.parentId === null ||
        !ids.has(node.parentId) ||
        ordered.some((done) => done.id === node.parentId),
    );
    if (index < 0) break;
    const node = pending[index];
    if (!node) break;
    pending.splice(index, 1);
    ordered.push(node);
  }
  return ordered;
}

export function cloneTemplateSubtree(nodes: TemplateNode[], rootId: string, nextId: () => string) {
  const root = nodes.find((node) => node.id === rootId);
  if (!root) return [];
  const keep = new Set([rootId, ...descendantIds(nodes, rootId)]);
  const subset = nodes
    .filter((node) => keep.has(node.id))
    .map((node) => (node.id === rootId ? { ...node, parentId: null } : node));
  return placeTemplateRoots(instantiateTemplate(subset, nextId), root.parentId, root.position + 1);
}

export function matchesTemplate(template: { title: string; description: string }, query: string) {
  const needle = query.trim().toLowerCase();
  if (!needle) return true;
  return template.title.toLowerCase().includes(needle) || template.description.toLowerCase().includes(needle);
}

export function readTemplateDraft(storage: DraftStorage, id: string): TemplateDraft | null {
  const raw = storage.getItem(key(id));
  if (!raw) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return null;
    const draft = parsed as Partial<TemplateDraft>;
    if (typeof draft.title !== "string" || typeof draft.description !== "string" || typeof draft.savedAt !== "string") {
      return null;
    }
    if (!Array.isArray(draft.body)) return null;
    return { title: draft.title, description: draft.description, body: draft.body, savedAt: draft.savedAt };
  } catch {
    return null;
  }
}

export function writeTemplateDraft(storage: DraftStorage, id: string, draft: TemplateDraft) {
  storage.setItem(key(id), JSON.stringify(draft));
}

export function clearTemplateDraft(storage: DraftStorage, id: string) {
  storage.removeItem(key(id));
}
