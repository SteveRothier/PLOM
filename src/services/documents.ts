import type { JSONContent } from "@tiptap/core";
import { duplicateTitle } from "../lib/documents";
import { emptyPage } from "../lib/page";
import { copyCompartmentTree } from "./compartments";
import type { DocumentRecord, MemberRole, Visibility } from "../types/documents";
import { getSupabase } from "./supabase";

const columns =
  "id, owner_id, title, description, visibility, created_at, updated_at, deleted_at, document_members(user_id, role)";

type MemberEmbed = { user_id: string; role: MemberRole };

type DocumentRow = {
  id: string;
  owner_id: string;
  title: string;
  description: string;
  visibility: Visibility;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
  document_members: MemberEmbed[] | MemberEmbed | null;
};

function asMembers(value: DocumentRow["document_members"]) {
  if (!value) return [];
  return Array.isArray(value) ? value : [value];
}

function toRecord(row: DocumentRow, userId: string): DocumentRecord {
  const membership = asMembers(row.document_members).find((member) => member.user_id === userId);
  const role = membership?.role ?? (row.owner_id === userId ? "owner" : "reader");
  return {
    id: row.id,
    owner_id: row.owner_id,
    title: row.title,
    description: row.description,
    visibility: row.visibility,
    created_at: row.created_at,
    updated_at: row.updated_at,
    deleted_at: row.deleted_at,
    role,
  };
}

async function currentUserId() {
  const { data, error } = await getSupabase().auth.getUser();
  if (error || !data.user) {
    throw new Error("La session a expiré. Reconnectez-vous.");
  }
  return data.user.id;
}

function assertRow(data: unknown, userId: string) {
  if (!data || typeof data !== "object") {
    throw new Error("La réponse du serveur est incomplète.");
  }
  return toRecord(data as DocumentRow, userId);
}

export async function listDocuments(scope: "active" | "trash") {
  const userId = await currentUserId();
  let query = getSupabase().from("documents").select(columns);
  query =
    scope === "trash"
      ? query.not("deleted_at", "is", null).eq("owner_id", userId).order("deleted_at", { ascending: false })
      : query.is("deleted_at", null).order("updated_at", { ascending: false });

  const { data, error } = await query;
  if (error) throw new Error("Impossible de charger les documents.");
  return ((data ?? []) as DocumentRow[]).map((row) => toRecord(row, userId));
}

export async function getDocumentBody(id: string) {
  const { data, error } = await getSupabase().from("documents").select("body").eq("id", id).maybeSingle();
  if (error) throw new Error("Impossible d’ouvrir ce document.");
  const body = data && typeof data === "object" && "body" in data ? (data.body as JSONContent | null) : null;
  if (!body || body.type !== "doc") return emptyPage();
  return body;
}

export async function saveDocumentBody(id: string, body: JSONContent) {
  const { error } = await getSupabase().from("documents").update({ body }).eq("id", id);
  if (error) throw new Error("Impossible d’enregistrer le document.");
}

export async function getDocument(id: string) {
  const userId = await currentUserId();
  const { data, error } = await getSupabase().from("documents").select(columns).eq("id", id).maybeSingle();
  if (error) throw new Error("Impossible d’ouvrir ce document.");
  if (!data) return null;
  return toRecord(data as DocumentRow, userId);
}

export async function createDocument() {
  const userId = await currentUserId();
  const { data, error } = await getSupabase()
    .from("documents")
    .insert({
      title: "Sans titre",
      description: "",
      owner_id: userId,
      visibility: "private",
    })
    .select(columns)
    .single();
  if (error) throw new Error("Impossible de créer le document.");
  return assertRow(data, userId);
}

export async function updateDocument(id: string, fields: { title: string; description: string }) {
  const userId = await currentUserId();
  const { data, error } = await getSupabase()
    .from("documents")
    .update({ title: fields.title, description: fields.description })
    .eq("id", id)
    .select(columns)
    .single();
  if (error) throw new Error("Impossible d’enregistrer le document.");
  return assertRow(data, userId);
}

export async function duplicateDocument(source: Pick<DocumentRecord, "id" | "title" | "description">) {
  const userId = await currentUserId();
  const { data, error } = await getSupabase()
    .from("documents")
    .insert({
      title: duplicateTitle(source.title),
      description: source.description,
      owner_id: userId,
      visibility: "private",
    })
    .select(columns)
    .single();
  if (error) throw new Error("Impossible de dupliquer le document.");
  const copy = assertRow(data, userId);
  try {
    const sourceBody = await getDocumentBody(source.id);
    await saveDocumentBody(copy.id, sourceBody);
    await copyCompartmentTree(source.id, copy.id);
  } catch (caught) {
    await softDeleteDocument(copy.id).catch(() => undefined);
    throw caught instanceof Error ? caught : new Error("Impossible de dupliquer le document.");
  }
  return copy;
}

export async function softDeleteDocument(id: string) {
  const { error } = await getSupabase()
    .from("documents")
    .update({ deleted_at: new Date().toISOString() })
    .eq("id", id);
  if (error) throw new Error("Impossible de supprimer le document.");
}

export async function restoreDocument(id: string) {
  const { error } = await getSupabase().from("documents").update({ deleted_at: null }).eq("id", id);
  if (error) throw new Error("Impossible de restaurer le document.");
}
