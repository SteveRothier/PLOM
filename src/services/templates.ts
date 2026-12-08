import { duplicateTitle } from "../lib/documents";
import { instantiateTemplate, placeTemplateRoots, templateInsertOrder } from "../lib/templates";
import { emptyContent, type CompartmentType, type FicheField } from "../types/compartments";
import type { JSONContent } from "@tiptap/core";
import type { TemplateKind, TemplateNode, TemplateRecord } from "../types/templates";
import { insertCompartment } from "./compartments";
import { createDocument, softDeleteDocument, updateDocument } from "./documents";
import { getSupabase } from "./supabase";

const columns = "id, owner_id, kind, title, description, body, built_in, created_at, updated_at";

type TemplateRow = {
  id: string;
  owner_id: string | null;
  kind: TemplateKind;
  title: string;
  description: string;
  body: unknown;
  built_in: boolean;
  created_at: string;
  updated_at: string;
};

function isType(value: string): value is CompartmentType {
  return value === "section" || value === "idea" || value === "fiche";
}

function asFields(value: unknown): FicheField[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item) => {
    if (!item || typeof item !== "object") return [];
    const field = item as Partial<FicheField>;
    if (typeof field.id !== "string" || typeof field.label !== "string" || typeof field.value !== "string") return [];
    return [{ id: field.id, label: field.label, value: field.value }];
  });
}

export function asTemplateNodes(value: unknown): TemplateNode[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item) => {
    if (!item || typeof item !== "object") return [];
    const node = item as Partial<TemplateNode>;
    if (typeof node.id !== "string" || typeof node.type !== "string" || !isType(node.type)) return [];
    if (typeof node.title !== "string" || typeof node.position !== "number") return [];
    const content = node.content && typeof node.content === "object" ? (node.content as JSONContent) : emptyContent;
    return [
      {
        id: node.id,
        parentId: typeof node.parentId === "string" ? node.parentId : null,
        type: node.type,
        title: node.title,
        position: node.position,
        content,
        fields: asFields(node.fields),
        collapsed: node.collapsed === true,
      },
    ];
  });
}

function toTemplate(row: TemplateRow): TemplateRecord {
  return {
    id: row.id,
    ownerId: row.owner_id,
    kind: row.kind,
    title: row.title,
    description: row.description,
    body: asTemplateNodes(row.body),
    builtIn: row.built_in,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export async function listTemplates() {
  const { data, error } = await getSupabase()
    .from("templates")
    .select(columns)
    .order("built_in", { ascending: false })
    .order("title", { ascending: true });
  if (error) throw new Error("Impossible de charger les modèles.");
  return ((data ?? []) as TemplateRow[]).map(toTemplate);
}

export async function getTemplate(id: string) {
  const { data, error } = await getSupabase().from("templates").select(columns).eq("id", id).maybeSingle();
  if (error) throw new Error("Impossible d’ouvrir ce modèle.");
  if (!data) return null;
  return toTemplate(data as TemplateRow);
}

async function currentUserId() {
  const { data, error } = await getSupabase().auth.getUser();
  if (error || !data.user) throw new Error("La session a expiré. Reconnectez-vous.");
  return data.user.id;
}

export async function createTemplate(input: {
  kind: TemplateKind;
  title: string;
  description: string;
  body: TemplateNode[];
}) {
  const ownerId = await currentUserId();
  const { data, error } = await getSupabase()
    .from("templates")
    .insert({
      owner_id: ownerId,
      kind: input.kind,
      title: input.title.trim() || "Sans titre",
      description: input.description,
      body: input.body,
      built_in: false,
    })
    .select(columns)
    .single();
  if (error || !data) throw new Error("Impossible d’enregistrer ce modèle.");
  return toTemplate(data as TemplateRow);
}

export async function updateTemplate(
  id: string,
  fields: { title: string; description: string; body: TemplateNode[] },
) {
  const { error } = await getSupabase()
    .from("templates")
    .update({
      title: fields.title.trim() || "Sans titre",
      description: fields.description,
      body: fields.body,
    })
    .eq("id", id);
  if (error) throw new Error("Impossible d’enregistrer ce modèle.");
}

export async function deleteTemplate(id: string) {
  const { error } = await getSupabase().from("templates").delete().eq("id", id);
  if (error) throw new Error("Impossible de supprimer ce modèle.");
}

export async function insertTemplateNodes(documentId: string, nodes: TemplateNode[]) {
  const created = [];
  for (const node of templateInsertOrder(nodes)) {
    created.push(
      await insertCompartment({
        id: node.id,
        documentId,
        parentId: node.parentId,
        type: node.type,
        title: node.title,
        position: node.position,
        content: node.content,
        fields: node.fields,
        collapsed: node.collapsed,
      }),
    );
  }
  return created;
}

export async function createDocumentFromTemplate(template: TemplateRecord) {
  const document = await createDocument();
  try {
    const titled = await updateDocument(document.id, {
      title: template.title,
      description: template.description,
    });
    const nodes = placeTemplateRoots(
      instantiateTemplate(template.body, () => crypto.randomUUID()),
      null,
      0,
    );
    if (nodes.length > 0) await insertTemplateNodes(document.id, nodes);
    return titled;
  } catch (caught) {
    await softDeleteDocument(document.id).catch(() => undefined);
    throw caught instanceof Error ? caught : new Error("Impossible de créer le document.");
  }
}

export async function copyTemplate(template: TemplateRecord) {
  return createTemplate({
    kind: template.kind,
    title: duplicateTitle(template.title),
    description: template.description,
    body: instantiateTemplate(template.body, () => crypto.randomUUID()),
  });
}
