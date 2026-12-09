import { describe, expect, it } from "vitest";
import {
  canDeleteDocument,
  canDuplicateDocument,
  canEditMetadata,
  canInvite,
  canRestoreDocument,
  duplicateTitle,
  matchesSearch,
  partitionDocuments,
} from "./documents";
import type { DocumentRecord } from "../types/documents";

function document(overrides: Partial<DocumentRecord> = {}): DocumentRecord {
  return {
    id: "1",
    owner_id: "user-a",
    title: "Idée",
    description: "Une piste",
    visibility: "private",
    created_at: "2026-12-01T10:00:00.000Z",
    updated_at: "2026-12-02T10:00:00.000Z",
    deleted_at: null,
    role: "owner",
    ...overrides,
  };
}

describe("droits d’affichage", () => {
  it("laisse écrire au propriétaire et à l’éditeur, et réserver le reste au propriétaire", () => {
    expect(canEditMetadata("owner")).toBe(true);
    expect(canEditMetadata("editor")).toBe(true);
    expect(canEditMetadata("reader")).toBe(false);
    expect(canInvite("owner")).toBe(true);
    expect(canInvite("editor")).toBe(false);
    expect(canDeleteDocument("owner")).toBe(true);
    expect(canDeleteDocument("editor")).toBe(false);
    expect(canRestoreDocument("reader")).toBe(false);
    expect(canDuplicateDocument("reader")).toBe(true);
  });
});

describe("accueil", () => {
  const docs = [
    document({ id: "recent", title: "Récent", updated_at: "2026-12-08T10:00:00.000Z" }),
    document({
      id: "shared",
      owner_id: "user-b",
      role: "reader",
      title: "Partagé",
      description: "Notes communes",
      updated_at: "2026-12-07T10:00:00.000Z",
    }),
    document({
      id: "old",
      title: "Ancien",
      description: "Archive",
      updated_at: "2026-11-01T10:00:00.000Z",
    }),
    document({ id: "gone", title: "Supprimé", deleted_at: "2026-12-03T10:00:00.000Z" }),
  ];

  it("sépare récents, personnels et partagés, sans la corbeille", () => {
    const groups = partitionDocuments(docs, "user-a", "");
    expect(groups.recent.map((item) => item.id)).toEqual(["recent", "shared", "old"]);
    expect(groups.personal.map((item) => item.id)).toEqual(["recent", "old"]);
    expect(groups.shared.map((item) => item.id)).toEqual(["shared"]);
  });

  it("cherche dans le titre et la description", () => {
    expect(matchesSearch(document(), "piste")).toBe(true);
    const groups = partitionDocuments(docs, "user-a", "communes");
    expect(groups.shared.map((item) => item.id)).toEqual(["shared"]);
    expect(groups.personal).toEqual([]);
  });

  it("cherche aussi dans le texte des compartiments", () => {
    const groups = partitionDocuments(docs, "user-a", "serre", { recent: "notes de serre" });
    expect(groups.personal.map((item) => item.id)).toEqual(["recent"]);
    expect(matchesSearch(document(), "serre")).toBe(false);
    expect(matchesSearch(document(), "serre", "la serre")).toBe(true);
  });

  it("préfixe le titre d’une copie", () => {
    expect(duplicateTitle("  Concept  ")).toBe("Copie de Concept");
    expect(duplicateTitle("   ")).toBe("Copie de Sans titre");
  });
});
