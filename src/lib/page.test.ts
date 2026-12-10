import { describe, expect, it } from "vitest";
import { emptyContent } from "../types/compartments";
import { pageMarkdown } from "./markdown";
import { isBlankPage, moveOutlineNode, moveOutlinePiece, outlineFromPage, pageFromCompartments, removeOutlinePiece, type PageSource } from "./page";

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
