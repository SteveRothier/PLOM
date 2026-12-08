import { describe, expect, it } from "vitest";
import { clearDraft, draftIsNewer, readDraft, writeDraft, type DraftStorage } from "./drafts";

function memoryStorage(): DraftStorage {
  const values = new Map<string, string>();
  return {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => {
      values.set(key, value);
    },
    removeItem: (key) => {
      values.delete(key);
    },
  };
}

describe("brouillon local", () => {
  it("conserve un brouillon plus récent que le serveur", () => {
    const storage = memoryStorage();
    writeDraft(storage, "doc", {
      title: "Nouveau",
      description: "Détail",
      savedAt: "2026-12-08T12:00:00.000Z",
    });
    const draft = readDraft(storage, "doc");
    expect(draft?.title).toBe("Nouveau");
    expect(draftIsNewer(draft!, "2026-12-08T11:00:00.000Z")).toBe(true);
    expect(draftIsNewer(draft!, "2026-12-08T13:00:00.000Z")).toBe(false);
    clearDraft(storage, "doc");
    expect(readDraft(storage, "doc")).toBeNull();
  });

  it("ignore un brouillon illisible", () => {
    const storage = memoryStorage();
    storage.setItem("plom:draft:doc", "{");
    expect(readDraft(storage, "doc")).toBeNull();
    storage.setItem("plom:draft:doc", JSON.stringify({ title: 1 }));
    expect(readDraft(storage, "doc")).toBeNull();
  });
});
