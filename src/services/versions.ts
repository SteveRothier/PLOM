import type { JSONContent } from "@tiptap/core";
import { create } from "zustand";
import { getSupabase } from "./supabase";

export type DocumentVersion = {
  id: string;
  authorName: string;
  createdAt: string;
};

type VersionRow = {
  id: string;
  created_at: string;
  profiles: { username: string } | { username: string }[] | null;
};

const useVersionClock = create<{ tick: number; bump: () => void }>((set) => ({
  tick: 0,
  bump: () => set((state) => ({ tick: state.tick + 1 })),
}));

export function useVersionTick() {
  return useVersionClock((state) => state.tick);
}

function authorName(profiles: VersionRow["profiles"]) {
  const profile = Array.isArray(profiles) ? profiles[0] : profiles;
  return profile?.username?.trim() || "Quelqu’un";
}

export async function recordDocumentVersion(documentId: string, body: JSONContent) {
  try {
    const { error } = await getSupabase().rpc("record_document_version", {
      target_document: documentId,
      payload: body,
    });
    if (error) return;
    useVersionClock.getState().bump();
  } catch {
    return;
  }
}

export async function listDocumentVersions(documentId: string): Promise<DocumentVersion[]> {
  const { data, error } = await getSupabase()
    .from("document_versions")
    .select("id, created_at, profiles(username)")
    .eq("document_id", documentId)
    .order("created_at", { ascending: false });
  if (error) throw new Error("Impossible de charger l’historique.");
  return ((data ?? []) as VersionRow[]).map((row) => ({
    id: row.id,
    authorName: authorName(row.profiles),
    createdAt: row.created_at,
  }));
}

export async function getDocumentVersion(id: string) {
  const { data, error } = await getSupabase().from("document_versions").select("body").eq("id", id).maybeSingle();
  if (error || !data || typeof data !== "object" || !("body" in data)) throw new Error("Impossible d’ouvrir cette version.");
  const body = data.body as JSONContent | null;
  if (!body || body.type !== "doc") throw new Error("Impossible d’ouvrir cette version.");
  return body;
}
