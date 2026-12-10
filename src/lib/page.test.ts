import { describe, expect, it } from "vitest";
import { emptyContent } from "../types/compartments";
import { pageMarkdown } from "./markdown";
import { emptyBlock, insertOutlineChild, isBlankPage, moveOutlineNode, moveOutlinePiece, outlineFromPage, pageFromCompartments, removeOutlinePiece, summaryFromPage, tocHeadingFromPage, type PageSource } from "./page";

function source(partial: Partial<PageSource> & Pick<PageSource, "id" | "parentId" | "position">): PageSource {
  return {
    type: "section",
    title: "",
    content: emptyContent,
    fields: [],
    collapsed: false,
    ...partial,
  };
}

describe("page depuis les compartiments", () => {
  const items: PageSource[] = [
    source({
      id: "section",
      parentId: null,
      position: 0,
      title: "Ouverture",
      content: {
        type: "doc",
        content: [
          {
            type: "paragraph",
            content: [
              { type: "text", text: "encre " },
              { type: "text", text: "verte", marks: [{ type: "textStyle", attrs: { color: "#234237" } }] },
            ],
          },
          {
            type: "taskList",
            content: [
              {
                type: "taskItem",
                attrs: { checked: false },
                content: [{ type: "paragraph", content: [{ type: "text", text: "ouvrir" }] }],
              },
            ],
          },
          { type: "image", attrs: { src: "https://example.com/carte.png", alt: "Carte" } },
        ],
      },
    }),
    source({
      id: "idea",
      parentId: "section",
      position: 0,
      type: "idea",
      title: "Piste",
    }),
    source({
      id: "fiche",
      parentId: null,
      position: 1,
      type: "fiche",
      title: "Fiche",
      fields: [{ id: "name", label: "Nom", value: "Atlas" }],
    }),
  ];

  it("déplie l’arbre dans une seule page", () => {
    const page = pageFromCompartments(items);
    expect(page.content?.map((node) => node.type)).toEqual(["section", "fiche"]);
    expect(page.content?.[0]?.content?.some((node) => node.type === "idea")).toBe(true);
    expect(isBlankPage(page)).toBe(false);
    expect(pageMarkdown("Carnet", page)).toBe(
      "# Carnet\n\n## Ouverture\n\nencre <span style=\"color:#234237\">verte</span>\n\n- [ ] ouvrir\n\n![Carte](https://example.com/carte.png)\n\n### Piste\n\n## Fiche\n\n**Nom**\n\nAtlas\n",
    );
  });

  it("déplace un bloc dans l’ordre du plan", () => {
    const page = pageFromCompartments(items);
    const moved = moveOutlineNode(page, "fiche", null, 0);
    expect(moved.content?.map((node) => node.attrs?.id)).toEqual(["fiche", "section"]);
  });
});

function heading(id: string, level: number, text: string) {
  return { type: "heading", attrs: { id, level }, content: [{ type: "text", text }] };
}

function paragraph(text: string) {
  return { type: "paragraph", content: [{ type: "text", text }] };
}

describe("plan des titres", () => {
  const page = {
    type: "doc",
    content: [
      heading("title", 2, "Titre"),
      paragraph("intro"),
      heading("one", 3, "Un"),
      paragraph("alpha"),
      heading("two", 3, "Deux"),
      paragraph("beta"),
      {
        type: "section",
        attrs: { id: "block", title: "Bloc", collapsed: false, fields: [] },
        content: [heading("inside", 2, "Dedans")],
      },
    ],
  };

  it("emboîte les titres selon leur niveau", () => {
    const items = outlineFromPage(page);
    expect(items.find((item) => item.id === "title")?.parentId).toBeNull();
    expect(items.find((item) => item.id === "one")?.parentId).toBe("title");
    expect(items.find((item) => item.id === "two")?.parentId).toBe("title");
    expect(items.find((item) => item.id === "block")?.parentId).toBe("two");
    expect(items.find((item) => item.id === "inside")?.parentId).toBe("block");
  });

  it("insère un enfant dans le titre ou le compartiment", () => {
    const withHeading = insertOutlineChild(page, "one", { type: "heading", attrs: { id: "child", level: 3 } });
    const ids = withHeading.content?.map((node) => node.attrs?.id);
    expect(ids?.indexOf("child")).toBe((ids?.indexOf("one") ?? 0) + 1);
    const withBlock = insertOutlineChild(page, "block", emptyBlock("idea"));
    const block = withBlock.content?.find((node) => node.attrs?.id === "block");
    expect(block?.content?.[block.content.length - 1]?.type).toBe("idea");
  });

  it("déplace un sous-titre avec son paragraphe", () => {
    const moved = moveOutlinePiece(page, "two", "one", "before", "section");
    expect(moved.content?.map((node) => node.attrs?.id ?? node.content?.[0]?.text)).toEqual([
      "title",
      "intro",
      "two",
      "beta",
      "block",
      "one",
      "alpha",
    ]);
  });

  it("regroupe les numéros et ajoute les chapitres manquants", () => {
    const numbered = {
      type: "doc",
      content: [
        heading("a", 2, "2.1 Vision"),
        heading("b", 2, "2.2 Positionnement"),
        paragraph("3. Objectifs du produit"),
        heading("c", 3, "3.1 Objectifs principaux"),
        heading("d", 2, "5.1 Pas de page d'accueil"),
        paragraph("3. " + "phrase ".repeat(20)),
      ],
    };
    const summary = summaryFromPage(numbered);
    expect(summary.map((node) => node.number)).toEqual(["1", "2", "3", "5"]);
    expect(summary[0]).toMatchObject({ synthetic: true, label: "", count: 0 });
    expect(summary[1]?.children.map((node) => node.label)).toEqual(["Vision", "Positionnement"]);
    expect(summary[2]).toMatchObject({ label: "Objectifs du produit", synthetic: false, anchorId: null });
    expect(summary[2]?.children[0]).toMatchObject({ number: "3.1", anchorId: "c" });
    expect(summary.find((node) => node.number === "4")).toBeUndefined();
    expect(summaryFromPage(page)).toEqual([]);
  });

  it("range un sous-titre sous le titre, et laisse deux titres côte à côte", () => {
    const ranked = {
      type: "doc",
      content: [
        heading("chapter", 2, "1. Chapitre"),
        heading("note", 3, "Note"),
        heading("next", 2, "2. Suite"),
        heading("small", 3, "3. Petit"),
        heading("large", 2, "3.1 Grand"),
      ],
    };
    const summary = summaryFromPage(ranked);
    const chapter = summary.find((node) => node.anchorId === "chapter");
    expect(chapter?.children.map((node) => node.anchorId)).toEqual(["note"]);
    expect(summary.find((node) => node.anchorId === "next")?.children.map((node) => node.anchorId)).toEqual(["small"]);
    expect(summary.find((node) => node.anchorId === "large")).toBeTruthy();
    expect(summary.find((node) => node.anchorId === "small")?.children.map((node) => node.anchorId) ?? []).not.toContain("large");
  });

  it("reprend le titre réel qui précède la liste des chapitres", () => {
    const listed = {
      type: "doc",
      content: [
        heading("toc", 2, "Titre"),
        paragraph("Présentation du projet"),
        paragraph("Vision et positionnement"),
        heading("one", 2, "1. Présentation du projet"),
        heading("two", 2, "2. Vision et positionnement"),
      ],
    };
    expect(tocHeadingFromPage(listed)).toEqual({ id: "toc", text: "Titre" });
    expect(summaryFromPage(listed).some((node) => node.anchorId === "toc")).toBe(false);
  });

  it("retire le texte qui suit le titre", () => {
    const removed = removeOutlinePiece(page, "one", "section");
    expect(removed.content?.map((node) => node.attrs?.id ?? node.content?.[0]?.text)).toEqual([
      "title",
      "intro",
      "two",
      "beta",
      "block",
    ]);
  });
});
