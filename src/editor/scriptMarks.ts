import { Mark, mergeAttributes } from "@tiptap/core";

function scriptMark(name: "superscript" | "subscript", tag: "sup" | "sub", excludes: string) {
  return Mark.create({
    name,
    excludes,
    parseHTML() {
      return [{ tag }];
    },
    renderHTML({ HTMLAttributes }) {
      return [tag, mergeAttributes(HTMLAttributes), 0];
    },
  });
}

export const Superscript = scriptMark("superscript", "sup", "subscript");
export const Subscript = scriptMark("subscript", "sub", "superscript");
