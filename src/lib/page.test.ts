import { describe, expect, it } from "vitest";
import { emptyContent } from "../types/compartments";
import { pageMarkdown } from "./markdown";
import { isBlankPage, moveOutlineNode, pageFromCompartments, type PageSource } from "./page";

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
