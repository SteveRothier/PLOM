import { describe, expect, it } from "vitest";
import { emptyContent } from "../types/compartments";
import type { TemplateNode } from "../types/templates";
import {
  cloneTemplateSubtree,
  instantiateTemplate,
  matchesTemplate,
  placeTemplateRoots,
  snapshotSubtree,
  templateInsertOrder,
} from "./templates";
import type { Compartment } from "../types/compartments";

function node(partial: Partial<TemplateNode> & Pick<TemplateNode, "id" | "parentId" | "position">): TemplateNode {
  return {
    type: "section",
    title: partial.id,
    content: emptyContent,
    fields: [],
    collapsed: false,
    ...partial,
  };
}

function compartment(partial: Partial<Compartment> & Pick<Compartment, "id" | "parentId" | "position">): Compartment {
  return {
    documentId: "doc",
    type: "section",
    title: partial.id,
    content: { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "texte" }] }] },
    fields: [{ id: "field", label: "Nom", value: "origine" }],
    collapsed: false,
    createdAt: "2026-12-08T00:00:00.000Z",
    updatedAt: "2026-12-08T00:00:00.000Z",
    ...partial,
  };
}

describe("modèles", () => {
  const tree = [
    node({ id: "parent", parentId: null, position: 0, title: "Développement" }),
    node({ id: "child", parentId: "parent", position: 0, type: "idea", title: "Intuition" }),
  ];

  it("copie la structure avec de nouveaux identifiants", () => {
    let count = 0;
    const copy = instantiateTemplate(tree, () => `new-${count++}`);
    expect(copy.map((item) => item.id)).toEqual(["new-0", "new-1"]);
    expect(copy[1]?.parentId).toBe("new-0");
    expect(copy[0]?.title).toBe("Développement");
  });

  it("laisse le modèle d'origine intact quand la copie change", () => {
    const source = [
      node({
        id: "fiche",
        parentId: null,
        position: 0,
        type: "fiche",
        title: "Objectif",
        fields: [{ id: "nom", label: "Nom", value: "origine" }],
        content: { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "source" }] }] },
      }),
    ];
    const copy = instantiateTemplate(source, () => "copie");
    const copied = copy[0];
    if (!copied) throw new Error("copie absente");
    copied.title = "Autre";
    copied.fields[0] = { ...copied.fields[0], id: copied.fields[0]?.id ?? "", label: "Nom", value: "modifié" };
    const paragraph = copied.content.content?.[0];
    if (paragraph) paragraph.text = "changé";
    expect(source[0]?.title).toBe("Objectif");
    expect(source[0]?.fields[0]?.value).toBe("origine");
    expect(source[0]?.content.content?.[0]?.content?.[0]?.text).toBe("source");
  });

  it("insère les racines à l'index choisi et les enfants d'abord", () => {
    let count = 0;
    const placed = placeTemplateRoots(instantiateTemplate(tree, () => `id-${count++}`), "section", 2);
    expect(placed.find((item) => item.title === "Développement")).toMatchObject({ parentId: "section", position: 2 });
    expect(templateInsertOrder(placed).map((item) => item.title)).toEqual(["Développement", "Intuition"]);
  });

  it("détache un compartiment et ses enfants pour en faire un modèle", () => {
    const items = [
      compartment({ id: "a", parentId: null, position: 0 }),
      compartment({ id: "b", parentId: "a", position: 0, title: "Intuition" }),
      compartment({ id: "c", parentId: null, position: 1 }),
    ];
    const snapshot = snapshotSubtree(items, "a");
    expect(snapshot.map((item) => item.id).sort()).toEqual(["a", "b"]);
    expect(snapshot.find((item) => item.id === "a")?.parentId).toBeNull();
    expect(snapshot.find((item) => item.id === "b")?.parentId).toBe("a");
  });

  it("duplique un sous-arbre sans réutiliser les identifiants", () => {
    let count = 0;
    const copies = cloneTemplateSubtree(tree, "parent", () => `c-${count++}`);
    expect(copies).toHaveLength(2);
    expect(copies.map((item) => item.id)).not.toContain("parent");
    expect(copies.find((item) => item.title === "Développement")?.position).toBe(1);
    expect(copies.find((item) => item.title === "Intuition")?.parentId).toBe(
      copies.find((item) => item.title === "Développement")?.id,
    );
  });

  it("retrouve un modèle par son titre ou sa description", () => {
    const template = { title: "Plan de recherche", description: "Une question, des pistes" };
    expect(matchesTemplate(template, "pistes")).toBe(true);
    expect(matchesTemplate(template, "budget")).toBe(false);
  });
});
