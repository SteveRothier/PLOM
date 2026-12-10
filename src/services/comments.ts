import { getSupabase } from "./supabase";

export type CommentRecord = {
  id: string;
  documentId: string;
  parentId: string | null;
  authorId: string;
  authorName: string;
  body: string;
  quote: string;
  resolvedAt: string | null;
  createdAt: string;
};

type CommentRow = {
  id: string;
  document_id: string;
  parent_id: string | null;
  author_id: string;
  body: string;
  quote: string;
  resolved_at: string | null;
  created_at: string;
  profiles: { username: string } | { username: string }[] | null;
};

function authorName(profiles: CommentRow["profiles"]) {
  const profile = Array.isArray(profiles) ? profiles[0] : profiles;
  return profile?.username?.trim() || "Quelqu’un";
}

function toRecord(row: CommentRow): CommentRecord {
  return {
    id: row.id,
    documentId: row.document_id,
    parentId: row.parent_id,
    authorId: row.author_id,
    authorName: authorName(row.profiles),
    body: row.body,
    quote: row.quote,
    resolvedAt: row.resolved_at,
    createdAt: row.created_at,
  };
}

async function currentUserId() {
  const { data, error } = await getSupabase().auth.getUser();
  if (error || !data.user) throw new Error("La session a expiré. Reconnectez-vous.");
  return data.user.id;
}

export async function listComments(documentId: string) {
  const { data, error } = await getSupabase()
    .from("comments")
    .select("id, document_id, parent_id, author_id, body, quote, resolved_at, created_at, profiles(username)")
    .eq("document_id", documentId)
    .order("created_at", { ascending: true });
  if (error) throw new Error("Impossible de charger les commentaires.");
  return ((data ?? []) as CommentRow[]).map(toRecord);
}

export async function addComment(input: {
  id: string;
  documentId: string;
  parentId?: string | null;
  body: string;
  quote: string;
}) {
  const authorId = await currentUserId();
  const { error } = await getSupabase().from("comments").insert({
    id: input.id,
    document_id: input.documentId,
    parent_id: input.parentId ?? null,
    author_id: authorId,
    body: input.body.trim(),
    quote: input.quote,
  });
  if (error) throw new Error("Impossible d’enregistrer le commentaire.");
}

export async function setCommentResolved(id: string, resolved: boolean) {
  const { error } = await getSupabase()
    .from("comments")
    .update({ resolved_at: resolved ? new Date().toISOString() : null })
    .eq("id", id);
  if (error) throw new Error("Impossible de mettre à jour le commentaire.");
}

export async function deleteComment(id: string) {
  const { error } = await getSupabase().from("comments").delete().eq("id", id);
  if (error) throw new Error("Impossible de supprimer le commentaire.");
}
