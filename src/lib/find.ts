import type { JSONContent } from "@tiptap/core";
import { childrenOf } from "./compartments";
import type { Compartment, FicheField } from "../types/compartments";

export type HitKind = "title" | "body" | "field-label" | "field-value";

export type Hit = {
  compartmentId: string;
  kind: HitKind;
  fieldId?: string;
  index: number;
};

function needleOf(query: string) {
  return query.trim().toLowerCase();
}

export function matchCount(text: string, query: string) {
  const needle = needleOf(query);
  if (!needle) return 0;
  const hay = text.toLowerCase();
  let count = 0;
  let from = 0;
  while (from < hay.length) {
    const at = hay.indexOf(needle, from);
    if (at < 0) break;
    count += 1;
    from = at + needle.length;
  }
  return count;
}

export function matchIndex(text: string, query: string, index: number) {
  const needle = needleOf(query);
  if (!needle || index < 0) return -1;
  const hay = text.toLowerCase();
  let seen = 0;
  let from = 0;
  while (from < hay.length) {
    const at = hay.indexOf(needle, from);
    if (at < 0) return -1;
    if (seen === index) return at;
    seen += 1;
    from = at + needle.length;
  }
  return -1;
}

export function replaceText(source: string, query: string, replacement: string, target: number | "all") {
  const needle = needleOf(query);
  if (!needle) return source;
  const width = query.trim().length;
  let result = "";
  let seen = 0;
  let from = 0;
  const hay = source.toLowerCase();
  while (from < source.length) {
    const at = hay.indexOf(needle, from);
    if (at < 0) {
      result += source.slice(from);
      break;
    }
    result += source.slice(from, at);
    result += target === "all" || target === seen ? replacement : source.slice(at, at + width);
    seen += 1;
    from = at + width;
  }
  return result;
}

function countInContent(content: JSONContent | null | undefined, query: string): number {
  if (!content) return 0;
  const own = typeof content.text === "string" ? matchCount(content.text, query) : 0;
  const nested = (content.content ?? []).reduce((sum: number, child) => sum + countInContent(child, query), 0);
  return own + nested;
}

export function replaceInContent(content: JSONContent, query: string, replacement: string, target: number | "all") {
  let seen = 0;
  function walk(node: JSONContent): JSONContent {
    if (typeof node.text === "string") {
      const count = matchCount(node.text, query);
      let text = node.text;
      if (target === "all") text = replaceText(text, query, replacement, "all");
      else if (target >= seen && target < seen + count) text = replaceText(text, query, replacement, target - seen);
      seen += count;
      return text === node.text ? node : { ...node, text };
    }
    if (!node.content) return node;
    let changed = false;
    const nextContent = node.content.map((child) => {
      const next = walk(child);
      if (next !== child) changed = true;
      return next;
    });
    return changed ? { ...node, content: nextContent } : node;
  }
  return walk(content);
}

export function compartmentMatches(item: Compartment, query: string) {
  if (!needleOf(query)) return false;
  if (matchCount(item.title, query) > 0) return true;
  if (countInContent(item.content, query) > 0) return true;
  return item.fields.some((field) => matchCount(field.label, query) > 0 || matchCount(field.value, query) > 0);
}

export function collectHits(items: Compartment[], query: string): Hit[] {
  if (!needleOf(query)) return [];
  const hits: Hit[] = [];
  function walk(parentId: string | null) {
    for (const item of childrenOf(items, parentId)) {
      for (let index = 0; index < matchCount(item.title, query); index += 1) {
        hits.push({ compartmentId: item.id, kind: "title", index });
      }
      for (let index = 0; index < countInContent(item.content, query); index += 1) {
        hits.push({ compartmentId: item.id, kind: "body", index });
      }
      for (const field of item.fields) {
        for (let index = 0; index < matchCount(field.label, query); index += 1) {
          hits.push({ compartmentId: item.id, kind: "field-label", fieldId: field.id, index });
        }
        for (let index = 0; index < matchCount(field.value, query); index += 1) {
          hits.push({ compartmentId: item.id, kind: "field-value", fieldId: field.id, index });
        }
      }
      walk(item.id);
    }
  }
  walk(null);
  return hits;
}

export function replacedCompartment(item: Compartment, query: string, replacement: string, target: Hit | "all") {
  if (target !== "all" && target.compartmentId !== item.id) return null;
  if (target === "all") {
    return {
      title: replaceText(item.title, query, replacement, "all"),
      content: replaceInContent(item.content, query, replacement, "all"),
      fields: item.fields.map((field) => ({
        ...field,
        label: replaceText(field.label, query, replacement, "all"),
        value: replaceText(field.value, query, replacement, "all"),
      })),
    };
  }
  if (target.kind === "title") {
    return {
      title: replaceText(item.title, query, replacement, target.index),
      content: item.content,
      fields: item.fields,
    };
  }
  if (target.kind === "body") {
    return {
      title: item.title,
      content: replaceInContent(item.content, query, replacement, target.index),
      fields: item.fields,
    };
  }
  return {
    title: item.title,
    content: item.content,
    fields: item.fields.map((field) => replaceField(field, query, replacement, target)),
  };
}

function replaceField(field: FicheField, query: string, replacement: string, target: Hit) {
  if (field.id !== target.fieldId) return field;
  if (target.kind === "field-label") return { ...field, label: replaceText(field.label, query, replacement, target.index) };
  if (target.kind === "field-value") return { ...field, value: replaceText(field.value, query, replacement, target.index) };
  return field;
}
