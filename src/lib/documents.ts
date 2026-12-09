import type { DocumentRecord, MemberRole } from "../types/documents";

export function canEditMetadata(role: MemberRole) {
  return role === "owner" || role === "editor";
}

export function canInvite(role: MemberRole) {
  return role === "owner";
}

export function canDeleteDocument(role: MemberRole) {
  return role === "owner";
}

export function canRestoreDocument(role: MemberRole) {
  return role === "owner";
}

export function canDuplicateDocument(role: MemberRole) {
  return role === "owner" || role === "editor" || role === "reader";
}

export function duplicateTitle(title: string) {
  const base = title.trim() || "Sans titre";
  return `Copie de ${base}`;
}

export function matchesSearch(
  document: Pick<DocumentRecord, "title" | "description">,
  query: string,
  extra = "",
) {
  const needle = query.trim().toLowerCase();
  if (!needle) return true;
  return (
    document.title.toLowerCase().includes(needle) ||
    document.description.toLowerCase().includes(needle) ||
    extra.toLowerCase().includes(needle)
  );
}

function byUpdatedDesc(left: DocumentRecord, right: DocumentRecord) {
  return Date.parse(right.updated_at) - Date.parse(left.updated_at);
}

export function partitionDocuments(
  documents: DocumentRecord[],
  userId: string,
  query: string,
  extras: Record<string, string> = {},
) {
  const active = documents
    .filter(
      (document) =>
        document.deleted_at === null && matchesSearch(document, query, extras[document.id] ?? ""),
    )
    .sort(byUpdatedDesc);

  return {
    recent: active.slice(0, 8),
    personal: active.filter((document) => document.owner_id === userId),
    shared: active.filter((document) => document.owner_id !== userId),
  };
}
