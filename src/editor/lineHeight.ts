import { Extension } from "@tiptap/core";
import { allowedLineHeight } from "./palette";

export const LineHeight = Extension.create({
  name: "lineHeight",
  addGlobalAttributes() {
    return [
      {
        types: ["paragraph", "heading"],
        attributes: {
          lineHeight: {
            default: null,
            parseHTML: (element) => allowedLineHeight(element.style.lineHeight),
            renderHTML: (attributes) => {
              const value = allowedLineHeight(attributes.lineHeight);
              return value ? { style: `line-height: ${value}` } : {};
            },
          },
        },
      },
    ];
  },
});
