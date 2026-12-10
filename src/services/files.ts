import { getSupabase } from "./supabase";

export async function uploadDocumentFile(documentId: string, file: File) {
  const safe = file.name.replace(/[^\w.\- ()]+/g, "_").slice(0, 80) || "fichier";
  const path = `${documentId}/${crypto.randomUUID()}-${safe}`;
  const { error } = await getSupabase().storage.from("document-files").upload(path, file, { upsert: false });
  if (error) throw new Error("Impossible d’envoyer le fichier.");
  return { path, name: file.name };
}

export async function fileUrl(path: string) {
  const { data, error } = await getSupabase().storage.from("document-files").createSignedUrl(path, 60 * 60);
  if (error || !data?.signedUrl) throw new Error("Impossible d’ouvrir le fichier.");
  return data.signedUrl;
}
