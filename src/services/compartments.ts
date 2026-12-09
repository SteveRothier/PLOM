import { childrenOf } from "../lib/compartments";
import { compartmentPlainText, plainText } from "../lib/tiptapText";
import {
  emptyContent,
  type Compartment,
  type CompartmentType,
  type FicheField,
} from "../types/compartments";
import type { JSONContent } from "@tiptap/core";
import { getSupabase } from "./supabase";

const columns =
  "id, document_id, parent_id, type, title, position, content, fields, collapsed, created_at, updated_at";

type CompartmentRow = {
  id: string;
  document_id: string;
  parent_id: string | null;
  type: CompartmentType;
  title: string;
  position: number;
  content: JSONContent;
  fields: unknown;
  collapsed: boolean;
  created_at: string;
  updated_at: string;
};

export type CompartmentInsert = {
  id?: string;
  documentId: string;
  parentId: string | null;
  type: CompartmentType;
  title: string;
  position: number;
  content: JSONContent;
  fields: FicheField[];
  collapsed: boolean;
};

export type CompartmentPatch = {
  title?: string;
  content?: JSONContent;
  fields?: FicheField[];
  parentId?: string | null;
  position?: number;
  type?: CompartmentType;
  collapsed?: boolean;
};

function asFields(value: unknown): FicheField[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item) => {
    if (!item || typeof item !== "object") return [];
    const field = item as Partial<FicheField>;
    if (typeof field.id !== "string" || typeof field.label !== "string" || typeof field.value !== "string") {
      return [];
    }
    return [{ id: field.id, label: field.label, value: field.value }];
  });
}

function toCompartment(row: CompartmentRow): Compartment {
  return {
    id: row.id,
    documentId: row.document_id,
    parentId: row.parent_id,
    type: row.type,
    title: row.title,
    position: row.position,
    content: row.content ?? emptyContent,
    fields: asFields(row.fields),
    collapsed: row.collapsed,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function patchRow(patch: CompartmentPatch) {
  const row: Record<string, unknown> = {};
  if (patch.title !== undefined) row.title = patch.title;
  if (patch.content !== undefined) row.content = patch.content;
  if (patch.fields !== undefined) row.fields = patch.fields;
  if ("parentId" in patch) row.parent_id = patch.parentId;
  if (patch.position !== undefined) row.position = patch.position;
  if (patch.type !== undefined) row.type = patch.type;
  if (patch.collapsed !== undefined) row.collapsed = patch.collapsed;
  return row;
}

export async function listCompartments(documentId: string) {
  const { data, error } = await getSupabase()
    .from("compartments")
    .select(columns)
    .eq("document_id", documentId)
    .order("position", { ascending: true });
  if (error) throw new Error("Impossible de charger le texte.");
  return ((data ?? []) as CompartmentRow[]).map(toCompartment);
}

export async function listCompartmentSearchText(documentIds: string[]) {
  if (documentIds.length === 0) return {} as Record<string, string>;
  const { data, error } = await getSupabase()
    .from("compartments")
    .select("document_id, title, content, fields")
    .in("document_id", documentIds);
  if (error) throw new Error("Impossible de charger la recherche.");

  const grouped = new Map<string, string[]>();
  for (const row of (data ?? []) as Pick<CompartmentRow, "document_id" | "title" | "content" | "fields">[]) {
    const text = compartmentPlainText({
      title: row.title,
      content: row.content ?? emptyContent,
      fields: asFields(row.fields),
    });
    const bucket = grouped.get(row.document_id) ?? [];
    bucket.push(text);
    grouped.set(row.document_id, bucket);
  }
  const text = Object.fromEntries([...grouped.entries()].map(([id, parts]) => [id, parts.join("\n")]));
  const { data: bodies, error: bodyError } = await getSupabase()
    .from("documents")
    .select("id, body")
    .in("id", documentIds);
  if (bodyError) return text;
  for (const row of (bodies ?? []) as { id: string; body: JSONContent | null }[]) {
    const page = plainText(row.body ?? undefined).trim();
    if (!page) continue;
    text[row.id] = text[row.id] ? `${text[row.id]}\n${page}` : page;
  }
  return text;
}

export async function insertCompartment(input: CompartmentInsert) {
  const { data, error } = await getSupabase()
    .from("compartments")
    .insert({
      ...(input.id ? { id: input.id } : {}),
      document_id: input.documentId,
      parent_id: input.parentId,
      type: input.type,
      title: input.title,
      position: input.position,
      content: input.content,
      fields: input.fields,
      collapsed: input.collapsed,
    })
    .select(columns)
    .single();
  if (error || !data) throw new Error("Impossible d’ajouter ce compartiment.");
  return toCompartment(data as CompartmentRow);
}

export async function updateCompartment(id: string, patch: CompartmentPatch) {
  const { error } = await getSupabase().from("compartments").update(patchRow(patch)).eq("id", id);
  if (error) throw new Error("Impossible d’enregistrer ce compartiment.");
}

export async function removeCompartment(id: string) {
  const { error } = await getSupabase().from("compartments").delete().eq("id", id);
  if (error) throw new Error("Impossible de supprimer ce compartiment.");
}

export async function copyCompartmentTree(sourceDocumentId: string, targetDocumentId: string) {
  const source = await listCompartments(sourceDocumentId);
  const pending = [...source];
  const idMap = new Map<string, string>();
  let guard = 0;
  while (pending.length > 0) {
    guard += 1;
    if (guard > source.length + 1) throw new Error("Impossible de dupliquer le document.");
    const readyIndex = pending.findIndex((item) => item.parentId === null || idMap.has(item.parentId));
    if (readyIndex < 0) throw new Error("Impossible de dupliquer le document.");
    const item = pending[readyIndex];
    if (!item) break;
    pending.splice(readyIndex, 1);
    const created = await insertCompartment({
      documentId: targetDocumentId,
      parentId: item.parentId ? (idMap.get(item.parentId) ?? null) : null,
      type: item.type,
      title: item.title,
      position: item.position,
      content: item.content,
      fields: item.fields,
      collapsed: item.collapsed,
    });
    idMap.set(item.id, created.id);
  }
}

export async function duplicateSubtree(documentId: string, items: Compartment[], sourceId: string) {
  const source = items.find((item) => item.id === sourceId);
  if (!source) throw new Error("Impossible de dupliquer ce compartiment.");
  const ordered = [source];
  const walk = (parentId: string) => {
    for (const child of childrenOf(items, parentId)) {
      ordered.push(child);
      walk(child.id);
    }
  };
  walk(sourceId);

  const created: Compartment[] = [];
  const idMap = new Map<string, string>();
  for (const item of ordered) {
    const copy = await insertCompartment({
      documentId,
      parentId: item.id === sourceId ? source.parentId : (idMap.get(item.parentId ?? "") ?? null),
      type: item.type,
      title: item.title,
      position: item.id === sourceId ? source.position + 1 : item.position,
      content: item.content,
      fields: item.fields,
      collapsed: item.collapsed,
    });
    idMap.set(item.id, copy.id);
    created.push(copy);
  }
  return created;
}
