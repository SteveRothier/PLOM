export type Draft = {
  title: string;
  description: string;
  savedAt: string;
};

export type DraftStorage = Pick<Storage, "getItem" | "setItem" | "removeItem">;

function key(id: string) {
  return `plom:draft:${id}`;
}

export function readDraft(storage: DraftStorage, id: string): Draft | null {
  const raw = storage.getItem(key(id));
  if (!raw) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return null;
    const draft = parsed as Partial<Draft>;
    if (
      typeof draft.title !== "string" ||
      typeof draft.description !== "string" ||
      typeof draft.savedAt !== "string"
    ) {
      return null;
    }
    return {
      title: draft.title,
      description: draft.description,
      savedAt: draft.savedAt,
    };
  } catch {
    return null;
  }
}

export function writeDraft(storage: DraftStorage, id: string, draft: Draft) {
  storage.setItem(key(id), JSON.stringify(draft));
}

export function clearDraft(storage: DraftStorage, id: string) {
  storage.removeItem(key(id));
}

export function draftIsNewer(draft: { savedAt: string }, serverUpdatedAt: string) {
  const draftTime = Date.parse(draft.savedAt);
  const serverTime = Date.parse(serverUpdatedAt);
  if (Number.isNaN(draftTime)) return false;
  if (Number.isNaN(serverTime)) return true;
  return draftTime > serverTime;
}
