import type { JSONContent } from "@tiptap/core";
import type { DraftStorage } from "./drafts";
import type { FicheField } from "../types/compartments";

export type CompartmentDraft = {
  title: string;
  content: JSONContent;
  fields: FicheField[];
  savedAt: string;
};

function key(id: string) {
  return `plom:compartment:${id}`;
}

function isField(value: unknown): value is FicheField {
  if (!value || typeof value !== "object") return false;
  const field = value as Partial<FicheField>;
  return typeof field.id === "string" && typeof field.label === "string" && typeof field.value === "string";
}

export function readCompartmentDraft(storage: DraftStorage, id: string): CompartmentDraft | null {
  const raw = storage.getItem(key(id));
  if (!raw) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return null;
    const draft = parsed as Partial<CompartmentDraft>;
    if (typeof draft.title !== "string" || typeof draft.savedAt !== "string") return null;
    if (!draft.content || typeof draft.content !== "object") return null;
    if (!Array.isArray(draft.fields) || !draft.fields.every(isField)) return null;
    return {
      title: draft.title,
      content: draft.content,
      fields: draft.fields,
      savedAt: draft.savedAt,
    };
  } catch {
    return null;
  }
}

export function writeCompartmentDraft(storage: DraftStorage, id: string, draft: CompartmentDraft) {
  storage.setItem(key(id), JSON.stringify(draft));
}

export function clearCompartmentDraft(storage: DraftStorage, id: string) {
  storage.removeItem(key(id));
}
