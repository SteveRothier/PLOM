import { Extension } from "@tiptap/core";
import { allowedParagraphSpace } from "./palette";

export const ParagraphSpacing = Extension.create({
  name: "paragraphSpacing",
  addGlobalAttributes() {
    return [
      {
        types: ["paragraph", "heading"],
        attributes: {
          spaceBefore: {
            default: null,
            parseHTML: (element) => allowedParagraphSpace(element.style.marginTop),
            renderHTML: (attributes) => {
              const value = allowedParagraphSpace(attributes.spaceBefore);
              return value ? { style: `margin-top: ${value}` } : {};
            },
          },
          spaceAfter: {
            default: null,
            parseHTML: (element) => allowedParagraphSpace(element.style.marginBottom),
            renderHTML: (attributes) => {
              const value = allowedParagraphSpace(attributes.spaceAfter);
              return value ? { style: `margin-bottom: ${value}` } : {};
            },
          },
        },
      },
    ];
  },
});
