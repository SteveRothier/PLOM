import { describe, expect, it } from "vitest";
import { combineStatus } from "./saveStatus";
import { compartmentPlainText, plainText } from "./tiptapText";
import { emptyContent } from "../types/compartments";
import {
  deleteSubtree,
  dropDestination,
  moveCompartment,
  promoteChildren,
  transformIdeaToSection,
  wouldCycle,
} from "./compartments";

function node(id: string, parentId: string | null, position: number) {
  return { id, parentId, position };
}

const tree = [
  node("a", null, 0),
  node("b", null, 1),
  node("c", "a", 0),
  node("d", "c", 0),
];

describe("arbre de compartiments", () => {
  it("supprime un parent et ses enfants, puis resserre les voisins", () => {
    const next = deleteSubtree(tree, "a");
    expect(next.map((item) => item.id)).toEqual(["b"]);
    expect(next[0]?.position).toBe(0);
  });

  it("remonte les enfants à la place du parent", () => {
    const next = promoteChildren(tree, "a");
    const roots = next
      .filter((item) => item.parentId === null)
      .sort((left, right) => left.position - right.position);
    expect(roots.map((item) => item.id)).toEqual(["c", "b"]);
    expect(next.find((item) => item.id === "d")?.parentId).toBe("c");
    expect(next.find((item) => item.id === "a")).toBeUndefined();
  });

  it("refuse de déplacer un parent dans son descendant", () => {
    expect(wouldCycle(tree, "a", "d")).toBe(true);
    expect(moveCompartment(tree, "a", "d", 0)).toBe(tree);
  });

  it("réordonne les voisins et peut changer de parent", () => {
    const reordered = moveCompartment(tree, "b", null, 0);
    expect(
      reordered
        .filter((item) => item.parentId === null)
        .sort((left, right) => left.position - right.position)
        .map((item) => item.id),
    ).toEqual(["b", "a"]);

    const nested = moveCompartment(tree, "b", "a", 1);
    expect(nested.find((item) => item.id === "b")).toMatchObject({ parentId: "a", position: 1 });
    expect(nested.find((item) => item.id === "c")?.position).toBe(0);
  });

  it("calcule la destination d’un dépôt", () => {
    expect(dropDestination(tree, "b", "a", "before")).toEqual({ parentId: null, index: 0 });
    expect(dropDestination(tree, "b", "a", "inside")).toEqual({ parentId: "a", index: 1 });
    expect(dropDestination(tree, "a", "d", "inside")).toBeNull();
  });

  it("transforme une idée en section sans toucher au texte", () => {
    const idea = {
      id: "idea",
      type: "idea" as const,
      title: "Graine",
      content: { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "texte" }] }] },
    };
    const [next] = transformIdeaToSection([idea], "idea");
    expect(next?.type).toBe("section");
    expect(next?.title).toBe("Graine");
    expect(next?.content).toBe(idea.content);
  });
});

describe("texte et sauvegarde", () => {
  it("lit le texte d’un document Tiptap et des champs", () => {
    expect(
      plainText({
        type: "doc",
        content: [{ type: "paragraph", content: [{ type: "text", text: "rivière" }] }],
      }),
    ).toBe("rivière");
    expect(
      compartmentPlainText({
        title: "Fiche",
        content: emptyContent,
        fields: [{ id: "1", label: "Lieu", value: "serre" }],
      }),
    ).toContain("serre");
  });

  it("donne la priorité à l’erreur, puis au hors-ligne", () => {
    expect(combineStatus("saved", "saving")).toBe("saving");
    expect(combineStatus("saving", "offline")).toBe("offline");
    expect(combineStatus("offline", "error")).toBe("error");
  });
});
