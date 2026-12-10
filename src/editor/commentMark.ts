import { Mark, mergeAttributes, type Editor } from "@tiptap/core";
import { bodyMatchRanges } from "./find";

export const commentMark = Mark.create({
  name: "comment",
  inclusive: false,
  excludes: "",
  keepOnSplit: false,
  addAttributes() {
    return {
      id: {
        default: null,
        parseHTML: (element) => element.getAttribute("data-comment-id"),
        renderHTML: (attributes) => (attributes.id ? { "data-comment-id": attributes.id } : {}),
      },
    };
  },
  parseHTML() {
    return [{ tag: "span[data-comment-id]" }];
  },
  renderHTML({ HTMLAttributes }) {
    return ["span", mergeAttributes(HTMLAttributes, { class: "plom-comment" }), 0];
  },
});

export function anchorComment(editor: Editor, id: string, from: number, to: number, quote: string) {
  if (from >= to || from < 0 || to > editor.state.doc.content.size) return false;
  const current = editor.state.doc.textBetween(from, to, " ").trim();
  if (current !== quote.trim()) return false;
  const type = editor.schema.marks.comment;
  if (!type) return false;
  editor.view.dispatch(editor.state.tr.addMark(from, to, type.create({ id })));
  return true;
}

export function revealComment(editor: Editor, id: string, quote: string) {
  let range: { from: number; to: number } | null = null;
  editor.state.doc.descendants((node, pos) => {
    if (range || !node.isText) return;
    const mark = node.marks.find((item) => item.type.name === "comment" && item.attrs.id === id);
    if (!mark) return;
    range = { from: pos, to: pos + node.nodeSize };
  });
  if (!range) {
    const found = bodyMatchRanges(editor.state.doc, quote)[0];
    if (found) range = found;
  }
  if (!range) return false;
  const next = range;
  editor.chain().setTextSelection(next).scrollIntoView().run();
  editor.view.dom.querySelector(`[data-comment-id="${CSS.escape(id)}"]`)?.scrollIntoView({ behavior: "smooth", block: "center" });
  return true;
}
