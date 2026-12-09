import { describe, expect, it } from "vitest";
import { emptyContent, type Compartment } from "../types/compartments";
import { collectHits, replaceInContent, replaceText } from "./find";
import { documentMarkdown } from "./markdown";

function compartment(partial: Partial<Compartment> & Pick<Compartment, "id" | "parentId" | "position">): Compartment {
  return {
    documentId: "doc",
    type: "section",
    title: "",
    content: emptyContent,
    fields: [],
    collapsed: false,
    createdAt: "",
    updatedAt: "",
    ...partial,
  };
}

describe("recherche dans les compartiments", () => {
  const items = [
    compartment({
      id: "section",
      parentId: null,
      position: 0,
      title: "Intro",
      content: {
        type: "doc",
        content: [{ type: "paragraph", content: [{ type: "text", text: "Une idée claire" }] }],
      },
    }),
    compartment({
      id: "idea",
      parentId: "section",
      position: 0,
      type: "idea",
      title: "Idée",
      content: {
        type: "doc",
        content: [{ type: "paragraph", content: [{ type: "text", text: "idée suivante" }] }],
      },
    }),
  ];

  it("parcourt le document dans l’ordre de l’arbre", () => {
    expect(collectHits(items, "idée").map((hit) => [hit.compartmentId, hit.kind])).toEqual([
      ["section", "body"],
      ["idea", "title"],
      ["idea", "body"],
    ]);
  });

  it("remplace une occurrence puis toutes les autres", () => {
    expect(replaceText("Idée et idée", "idée", "note", 1)).toBe("Idée et note");
    expect(replaceText("Idée et idée", "idée", "note", "all")).toBe("note et note");
    const next = replaceInContent(items[0]?.content ?? emptyContent, "idée", "note", 0);
    expect(next.content?.[0]?.content?.[0]?.text).toBe("Une note claire");
  });
});

describe("export markdown", () => {
  it("écrit le titre, le texte marqué, la liste et les champs", () => {
    const items = [
      compartment({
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
                { type: "text", text: "Une " },
                { type: "text", text: "idée", marks: [{ type: "bold" }] },
                { type: "text", text: " claire" },
              ],
            },
            {
              type: "bulletList",
              content: [
                { type: "listItem", content: [{ type: "paragraph", content: [{ type: "text", text: "premier" }] }] },
              ],
            },
          ],
        },
      }),
      compartment({
        id: "fiche",
        parentId: "section",
        position: 0,
        type: "fiche",
        title: "Fiche",
        fields: [{ id: "name", label: "Nom", value: "Atlas" }],
      }),
    ];

    expect(documentMarkdown("Carnet", items)).toBe(
      "# Carnet\n\n## Ouverture\n\nUne **idée** claire\n\n- premier\n\n### Fiche\n\n**Nom**\n\nAtlas\n",
    );
  });

  it("écrit une tâche, une image et un texte coloré", () => {
    const items = [
      compartment({
        id: "page",
        parentId: null,
        position: 0,
        title: "Page",
        content: {
          type: "doc",
          content: [
            {
              type: "paragraph",
              content: [
                { type: "text", text: "encre " },
                { type: "text", text: "verte", marks: [{ type: "textStyle", attrs: { color: "#234237" } }] },
                { type: "text", text: " et " },
                { type: "text", text: "note", marks: [{ type: "highlight", attrs: { color: "#e4efe8" } }] },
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
                {
                  type: "taskItem",
                  attrs: { checked: true },
                  content: [{ type: "paragraph", content: [{ type: "text", text: "noter" }] }],
                },
              ],
            },
            { type: "image", attrs: { src: "https://example.com/carte.png", alt: "Carte" } },
            { type: "image", attrs: { src: "javascript:alert(1)" } },
          ],
        },
      }),
    ];

    expect(documentMarkdown("Carnet", items)).toBe(
      "# Carnet\n\n## Page\n\nencre <span style=\"color:#234237\">verte</span> et <mark style=\"background-color:#e4efe8\">note</mark>\n\n- [ ] ouvrir\n- [x] noter\n\n![Carte](https://example.com/carte.png)\n",
    );
  });
});
