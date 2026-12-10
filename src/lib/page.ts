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

export function outlineSignature(body: JSONContent) {
  const parts: string[] = [];
  function walk(nodes: JSONContent[] | undefined) {
    for (const node of nodes ?? []) {
      if (node.type === "heading" || isPageBlock(node)) {
        const id = typeof node.attrs?.id === "string" ? node.attrs.id : "";
        const title = node.type === "heading" ? plainText(node) : typeof node.attrs?.title === "string" ? node.attrs.title : "";
        const level = typeof node.attrs?.level === "number" ? node.attrs.level : "";
        parts.push(`${node.type}:${id}:${level}:${title}`);
      }
      if (node.type !== "paragraph" && node.type !== "heading") walk(node.content);
    }
  }
  walk(body.content);
  return parts.join("\n");
}

export function compartmentDestinations(body: JSONContent, selfId: string) {
  const targets: { id: string; title: string }[] = [];
  function walk(nodes: JSONContent[] | undefined, insideSelf: boolean) {
    for (const node of nodes ?? []) {
      const nodeId = typeof node.attrs?.id === "string" ? node.attrs.id : "";
      const self = nodeId === selfId;
      if (isPageBlock(node) && nodeId && !insideSelf && !self) {
        targets.push({ id: nodeId, title: typeof node.attrs?.title === "string" ? node.attrs.title : "" });
      }
      walk(node.content, insideSelf || self);
    }
  }
  walk(body.content, false);
  return targets;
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

export type SummaryNode = {
  key: string;
  number: string;
  label: string;
  anchorId: string | null;
  anchorText: string | null;
  synthetic: boolean;
  count: number;
  children: SummaryNode[];
};

const numberedTitle = /^(\d+(?:\.\d+)*)(?:\s*[.)]\s*|\s*[-–—]\s+|\s+|(?=\s*$))(.*)$/;

export type TocHeading = { id: string | null; text: string };

type PlanHit = {
  parts: number[] | null;
  level: number;
  label: string;
  anchorId: string | null;
  anchorText: string;
};

type FlowBlock = PlanHit & { kind: "heading" | "paragraph" };

export function summaryFromPage(body: JSONContent): SummaryNode[] {
  const flow = collectFlow(body);
  const hits = flow.filter((block) => block.parts || block.kind === "heading");
  if (!hits.some((hit) => hit.parts)) return [];
  const toc = tocFromFlow(flow);
  const visible = hits.filter((hit) => !isTocHeading(hit, toc));
  return summaryTree(visible);
}

export function tocHeadingFromPage(body: JSONContent): TocHeading | null {
  return tocFromFlow(collectFlow(body));
}

function collectFlow(body: JSONContent): FlowBlock[] {
  const blocks: FlowBlock[] = [];
  function walk(nodes: JSONContent[] | undefined) {
    for (const node of nodes ?? []) {
      if (node.type === "heading" || node.type === "paragraph") {
        const text = plainText(node).trim().replace(/\s+/g, " ");
        const heading = node.type === "heading";
        const parsed = parseNumberedTitle(text, heading);
        const id = typeof node.attrs?.id === "string" && node.attrs.id ? node.attrs.id : null;
        blocks.push({
          kind: heading ? "heading" : "paragraph",
          parts: parsed?.parts ?? null,
          level: heading ? headingLevel(node) : 2,
          label: parsed?.label ?? text,
          anchorId: id,
          anchorText: text,
        });
        continue;
      }
      if (isPageBlock(node)) walk(node.content);
    }
  }
  walk(body.content);
  return blocks;
}

function tocFromFlow(flow: FlowBlock[]): TocHeading | null {
  const labels = new Set(flow.filter((block) => block.parts && block.label).map((block) => normalizePlanText(block.label)));
  if (labels.size < 2) return null;
  for (let index = 0; index < flow.length; index += 1) {
    const head = flow[index];
    if (!head || head.parts || head.kind !== "heading" || head.anchorText.length === 0 || head.anchorText.length > 80) continue;
    let matches = 0;
    let seen = 0;
    for (let cursor = index + 1; cursor < flow.length && seen < 40; cursor += 1) {
      const line = flow[cursor];
      if (!line || !line.anchorText) continue;
      if (line.anchorText.length > 80) break;
      if (line.parts) break;
      if (line.kind === "heading" && line.level <= head.level) break;
      seen += 1;
      const bare = normalizePlanText(line.anchorText);
      if (bare && labels.has(bare)) matches += 1;
    }
    if (matches >= 2) return { id: head.anchorId, text: head.anchorText };
  }
  return null;
}

function isTocHeading(hit: PlanHit, toc: TocHeading | null) {
  if (!toc || hit.parts) return false;
  if (toc.id && hit.anchorId === toc.id) return true;
  return normalizePlanText(hit.anchorText) === normalizePlanText(toc.text);
}

function normalizePlanText(text: string) {
  return text.trim().replace(/\s+/g, " ").toLowerCase();
}

function parseNumberedTitle(text: string, heading: boolean) {
  const match = text.match(numberedTitle);
  if (!match?.[1]) return null;
  const label = (match[2] ?? "").trim();
  if (!heading && (label.length === 0 || label.length > 80)) return null;
  const parts = match[1].split(".").map(Number);
  if (parts.some((part) => !Number.isInteger(part))) return null;
  return { parts, label };
}

function summaryTree(hits: PlanHit[]): SummaryNode[] {
  const nodes = new Map<string, SummaryNode>();
  const levels = new Map<SummaryNode, number>();
  const order = new Map<SummaryNode, number>();
  const placed = new Set<SummaryNode>();
  const roots: SummaryNode[] = [];
  const stack: SummaryNode[] = [];
  let sequence = 0;

  function make(key: string, number: string): SummaryNode {
    const existing = nodes.get(key);
    if (existing) return existing;
    const node: SummaryNode = {
      key,
      number,
      label: "",
      anchorId: null,
      anchorText: null,
      synthetic: true,
      count: 0,
      children: [],
    };
    nodes.set(key, node);
    order.set(node, sequence);
    sequence += 1;
    return node;
  }

  function place(node: SummaryNode, parent: SummaryNode | null) {
    if (placed.has(node)) return;
    placed.add(node);
    if (parent) parent.children.push(node);
    else roots.push(node);
  }

  function ensureSynthetic(parts: number[]): SummaryNode {
    const number = parts.join(".");
    const node = make(`num:${number}`, number);
    if (placed.has(node)) return node;
    if (parts.length === 1) place(node, null);
    else place(node, ensureSynthetic(parts.slice(0, -1)));
    return node;
  }

  function fill(node: SummaryNode, hit: PlanHit) {
    if (node.synthetic || (node.anchorText === null && node.label === "")) {
      node.label = hit.label;
      node.anchorId = hit.anchorId;
      node.anchorText = hit.anchorText;
      node.synthetic = false;
    }
    levels.set(node, hit.level);
  }

  function trimStack(level: number) {
    while (stack.length > 0 && (levels.get(stack[stack.length - 1]!) ?? 0) >= level) stack.pop();
  }

  for (const hit of hits) {
    const node = hit.parts ? make(`num:${hit.parts.join(".")}`, hit.parts.join(".")) : make(`plain:${hit.anchorId ?? hit.anchorText}`, "");
    fill(node, hit);
    if (placed.has(node)) {
      trimStack(hit.level);
      stack.push(node);
      continue;
    }
    const numberParent = hit.parts && hit.parts.length > 1 ? ensureSynthetic(hit.parts.slice(0, -1)) : null;
    const parentLevel = numberParent ? levels.get(numberParent) : undefined;
    const nestByNumber = Boolean(numberParent) && (parentLevel === undefined || hit.level >= parentLevel);
    if (nestByNumber && numberParent) place(node, numberParent);
    else {
      trimStack(hit.level);
      const rankParent = stack[stack.length - 1] ?? null;
      const rankLevel = rankParent ? levels.get(rankParent) : undefined;
      place(node, rankParent && rankLevel !== undefined && hit.level > rankLevel ? rankParent : null);
    }
    trimStack(hit.level);
    stack.push(node);
  }

  const first = Math.min(
    ...roots.filter((node) => node.number && !node.number.includes(".")).map((node) => Number(node.number)),
  );
  if (Number.isFinite(first) && first > 1) {
    for (let index = 1; index < first; index += 1) ensureSynthetic([index]);
  }
  const ordered = arrange(roots, order);
  for (const node of ordered) sortSummary(node, order);
  return ordered.map(withCount);
}

function arrange(nodes: SummaryNode[], order: Map<SummaryNode, number>) {
  const numbered = nodes.filter((node) => node.number).sort(compareSummary);
  const plain = nodes.filter((node) => !node.number).sort((left, right) => (order.get(left) ?? 0) - (order.get(right) ?? 0));
  const arranged = [...numbered];
  for (const node of plain) {
    const at = order.get(node) ?? 0;
    const index = arranged.findIndex((item) => (order.get(item) ?? 0) > at);
    arranged.splice(index < 0 ? arranged.length : index, 0, node);
  }
  return arranged;
}

function compareSummary(a: SummaryNode, b: SummaryNode) {
  const left = a.number.split(".").map(Number);
  const right = b.number.split(".").map(Number);
  const length = Math.max(left.length, right.length);
  for (let index = 0; index < length; index += 1) {
    const gap = (left[index] ?? -1) - (right[index] ?? -1);
    if (gap !== 0) return gap;
  }
  return 0;
}

function sortSummary(node: SummaryNode, order: Map<SummaryNode, number>) {
  node.children.sort((left, right) => {
    if (left.number && right.number) return compareSummary(left, right);
    return (order.get(left) ?? 0) - (order.get(right) ?? 0);
  });
  for (const child of node.children) sortSummary(child, order);
}

function withCount(node: SummaryNode): SummaryNode {
  const children = node.children.map(withCount);
  return { ...node, children, count: children.length };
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

export function insertOutlineChild(body: JSONContent, id: string, child: JSONContent): JSONContent {
  const next = structuredClone(body);
  const from = locate(next, id);
  const node = from?.list[from.index];
  if (!from || !node) return body;
  if (node.type === "heading") {
    from.list.splice(from.index + 1, 0, child);
    return next;
  }
  if (!isPageBlock(node)) return body;
  node.content = [...(node.content ?? []), child];
  return next;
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
