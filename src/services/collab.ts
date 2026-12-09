import { bytesToBase64, bytesToHex, hexToBytes } from "../lib/bytes";
import { getSupabase } from "./supabase";

export type StoredOp = {
  id: number;
  bytes: Uint8Array;
};

async function currentUserId() {
  const { data, error } = await getSupabase().auth.getUser();
  if (error || !data.user) throw new Error("La session a expiré. Reconnectez-vous.");
  return data.user.id;
}

export async function listCompartmentOps(compartmentId: string) {
  const rows: { id: number; bytes: string }[] = [];
  const page = 500;
  let from = 0;
  for (;;) {
    const { data, error } = await getSupabase()
      .from("compartment_ops")
      .select("id, bytes")
      .eq("compartment_id", compartmentId)
      .order("id", { ascending: true })
      .range(from, from + page - 1);
    if (error) throw new Error("Impossible de charger le texte.");
    const batch = (data ?? []) as { id: number | string; bytes: string }[];
    for (const row of batch) rows.push({ id: Number(row.id), bytes: row.bytes });
    if (batch.length < page) break;
    from += page;
  }
  return rows.map((row) => ({ id: row.id, bytes: hexToBytes(row.bytes) }));
}

export async function insertCompartmentOp(input: {
  compartmentId: string;
  documentId: string;
  bytes: Uint8Array;
}) {
  const authorId = await currentUserId();
  const { error } = await getSupabase().from("compartment_ops").insert({
    compartment_id: input.compartmentId,
    document_id: input.documentId,
    author_id: authorId,
    bytes: bytesToHex(input.bytes),
  });
  if (error) throw new Error("Impossible d’enregistrer le texte.");
}

export async function listDocumentOps(documentId: string) {
  const rows: { id: number; bytes: string }[] = [];
  const page = 500;
  let from = 0;
  for (;;) {
    const { data, error } = await getSupabase()
      .from("document_ops")
      .select("id, bytes")
      .eq("document_id", documentId)
      .order("id", { ascending: true })
      .range(from, from + page - 1);
    if (error) throw new Error("Impossible de charger le texte.");
    const batch = (data ?? []) as { id: number | string; bytes: string }[];
    for (const row of batch) rows.push({ id: Number(row.id), bytes: row.bytes });
    if (batch.length < page) break;
    from += page;
  }
  return rows.map((row) => ({ id: row.id, bytes: hexToBytes(row.bytes) }));
}

export async function insertDocumentOp(input: { documentId: string; bytes: Uint8Array }) {
  const authorId = await currentUserId();
  const { error } = await getSupabase().from("document_ops").insert({
    document_id: input.documentId,
    author_id: authorId,
    bytes: bytesToHex(input.bytes),
  });
  if (error) throw new Error("Impossible d’enregistrer le texte.");
}

export async function ensureDocumentSeed(documentId: string, bytes: Uint8Array) {
  const { error } = await getSupabase().rpc("ensure_document_seed", {
    target_document: documentId,
    payload: bytesToBase64(bytes),
  });
  if (error) throw new Error("Impossible d’enregistrer le texte.");
}

export async function ensureCompartmentSeed(compartmentId: string, documentId: string, bytes: Uint8Array) {
  const { error } = await getSupabase().rpc("ensure_compartment_seed", {
    target_compartment: compartmentId,
    target_document: documentId,
    payload: bytesToBase64(bytes),
  });
  if (error) throw new Error("Impossible d’enregistrer le texte.");
}

export async function inviteDocumentMember(documentId: string, email: string, role: "editor" | "reader") {
  const { data, error } = await getSupabase().rpc("invite_document_member", {
    target_document: documentId,
    target_email: email,
    target_role: role,
  });
  if (error) {
    if (error.message.includes("unknown_account")) throw new Error("unknown_account");
    if (error.message.includes("already_owner")) throw new Error("already_owner");
    throw new Error("invite_failed");
  }
  return typeof data === "string" ? data : "";
}

export async function currentWriter() {
  const userId = await currentUserId();
  const { data, error } = await getSupabase()
    .from("profiles")
    .select("username")
    .eq("id", userId)
    .maybeSingle();
  if (error) throw new Error("Impossible de charger le profil.");
  const username = data && typeof data.username === "string" ? data.username : "";
  return { id: userId, name: username || "Quelqu’un" };
}
