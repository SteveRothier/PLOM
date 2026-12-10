import type { Editor } from "@tiptap/react";
import { useEditorState } from "@tiptap/react";
import { safeHttpUrl } from "../lib/httpUrl";
import type { TextAlignment } from "./palette";
import { allowedFontFamily, allowedFontSize, allowedLineHeight, allowedParagraphSpace, paragraphSpace } from "./palette";
import { useEditorSession } from "./session";

export function promptLink(editor: Editor, message: string) {
  const previous = editor.getAttributes("link").href;
  const url = window.prompt(message, typeof previous === "string" ? previous : "https://");
  if (url === null) return;
  if (url.trim() === "") {
    editor.chain().focus().unsetLink().run();
    return;
  }
  editor.chain().focus().extendMarkRange("link").setLink({ href: url.trim() }).run();
}

export function promptImage(editor: Editor, message: string) {
  const url = window.prompt(message, "https://");
  if (url === null) return;
  const src = safeHttpUrl(url);
  if (!src) return;
  editor.chain().focus().setImage({ src }).run();
}

export function applyTextColor(editor: Editor, color: string | null) {
  const current = editor.getAttributes("textStyle").color;
  const same = typeof current === "string" && color !== null && current.toLowerCase() === color.toLowerCase();
  if (!color || same) {
    editor.chain().focus().unsetColor().run();
    return;
  }
  editor.chain().focus().setColor(color).run();
}

export function applyHighlight(editor: Editor, color: string | null) {
  const current = editor.getAttributes("highlight").color;
  const same = typeof current === "string" && color !== null && current.toLowerCase() === color.toLowerCase();
  if (!color || same) {
    editor.chain().focus().unsetHighlight().run();
    return;
  }
  editor.chain().focus().setHighlight({ color }).run();
}

export function applyFontSize(editor: Editor, size: string | null, mode: "toggle" | "set" = "toggle") {
  const next = size ? allowedFontSize(size) : null;
  const current = allowedFontSize(editor.getAttributes("textStyle").fontSize);
  if (!next || (mode === "toggle" && current === next)) {
    editor.chain().focus().unsetFontSize().run();
    return;
  }
  editor.chain().focus().setFontSize(next).run();
}

export function applyFontFamily(editor: Editor, family: string | null) {
  const next = family ? allowedFontFamily(family) : null;
  const current = allowedFontFamily(editor.getAttributes("textStyle").fontFamily);
  if (!next || current === next) {
    editor.chain().focus().unsetFontFamily().run();
    return;
  }
  editor.chain().focus().setFontFamily(next).run();
}

export function applyLineHeight(editor: Editor, value: string | null) {
  const next = value ? allowedLineHeight(value) : null;
  editor
    .chain()
    .focus()
    .command(({ tr, state }) => {
      const { from, to } = state.selection;
      state.doc.nodesBetween(from, to, (node, pos) => {
        if (node.type.name !== "paragraph" && node.type.name !== "heading") return;
        tr.setNodeMarkup(pos, undefined, { ...node.attrs, lineHeight: next });
      });
      return true;
    })
    .run();
}

export function applyParagraphSpace(editor: Editor, edge: "before" | "after", value: typeof paragraphSpace | null) {
  const key = edge === "before" ? "spaceBefore" : "spaceAfter";
  editor
    .chain()
    .focus()
    .command(({ tr, state }) => {
      const { from, to } = state.selection;
      state.doc.nodesBetween(from, to, (node, pos) => {
        if (node.type.name !== "paragraph" && node.type.name !== "heading") return;
        tr.setNodeMarkup(pos, undefined, { ...node.attrs, [key]: value });
      });
      return true;
    })
    .run();
}

export type PaintedFormat = {
  bold: boolean;
  italic: boolean;
  underline: boolean;
  strike: boolean;
  superscript: boolean;
  subscript: boolean;
  color: string | null;
  highlight: string | null;
  fontSize: string | null;
  fontFamily: string | null;
  level: 1 | 2 | 3 | 4 | 5 | null;
  align: TextAlignment | null;
  lineHeight: string | null;
  spaceBefore: string | null;
  spaceAfter: string | null;
};

const paintMarks = ["bold", "italic", "underline", "strike", "superscript", "subscript"] as const;

export function captureFormat(editor: Editor): PaintedFormat {
  const level = ([1, 2, 3, 4, 5] as const).find((value) => editor.isActive("heading", { level: value })) ?? null;
  const style = editor.getAttributes("textStyle");
  return {
    bold: editor.isActive("bold"),
    italic: editor.isActive("italic"),
    underline: editor.isActive("underline"),
    strike: editor.isActive("strike"),
    superscript: editor.isActive("superscript"),
    subscript: editor.isActive("subscript"),
    color: typeof style.color === "string" ? style.color : null,
    highlight: typeof editor.getAttributes("highlight").color === "string" ? editor.getAttributes("highlight").color : null,
    fontSize: allowedFontSize(style.fontSize),
    fontFamily: allowedFontFamily(style.fontFamily),
    level,
    align: (["left", "center", "right", "justify"] as const).find((align) => editor.isActive({ textAlign: align })) ?? null,
    lineHeight:
      allowedLineHeight(editor.getAttributes("paragraph").lineHeight) ??
      allowedLineHeight(editor.getAttributes("heading").lineHeight),
    spaceBefore:
      allowedParagraphSpace(editor.getAttributes("paragraph").spaceBefore) ??
      allowedParagraphSpace(editor.getAttributes("heading").spaceBefore),
    spaceAfter:
      allowedParagraphSpace(editor.getAttributes("paragraph").spaceAfter) ??
      allowedParagraphSpace(editor.getAttributes("heading").spaceAfter),
  };
}

export function applyFormat(editor: Editor, sample: PaintedFormat) {
  editor
    .chain()
    .focus()
    .command(({ tr, state }) => {
      const { from, to } = state.selection;
      if (from < to) {
        for (const name of paintMarks) {
          const type = state.schema.marks[name];
          if (!type) continue;
          if (sample[name]) tr.addMark(from, to, type.create());
          else tr.removeMark(from, to, type);
        }
        const textStyle = state.schema.marks.textStyle;
        if (textStyle) {
          tr.removeMark(from, to, textStyle);
          if (sample.color || sample.fontSize || sample.fontFamily) {
            tr.addMark(from, to, textStyle.create({ color: sample.color, fontSize: sample.fontSize, fontFamily: sample.fontFamily }));
          }
        }
        const highlight = state.schema.marks.highlight;
        if (highlight) {
          tr.removeMark(from, to, highlight);
          if (sample.highlight) tr.addMark(from, to, highlight.create({ color: sample.highlight }));
        }
      }
      const blocks: { pos: number }[] = [];
      if (from === to) {
        const $from = state.doc.resolve(from);
        for (let depth = $from.depth; depth > 0; depth -= 1) {
          const node = $from.node(depth);
          if (node.type.name === "paragraph" || node.type.name === "heading") {
            blocks.push({ pos: $from.before(depth) });
            break;
          }
        }
      } else {
        state.doc.nodesBetween(from, to, (node, pos) => {
          if (node.type.name === "paragraph" || node.type.name === "heading") blocks.push({ pos });
        });
      }
      for (const block of blocks) {
        const node = tr.doc.nodeAt(block.pos);
        if (!node) continue;
        const attrs = {
          ...node.attrs,
          textAlign: sample.align,
          lineHeight: sample.lineHeight,
          spaceBefore: sample.spaceBefore,
          spaceAfter: sample.spaceAfter,
        };
        if (sample.level) tr.setNodeMarkup(block.pos, state.schema.nodes.heading, { ...attrs, level: sample.level });
        else if (node.type.name === "heading") tr.setNodeMarkup(block.pos, state.schema.nodes.paragraph, attrs);
        else tr.setNodeMarkup(block.pos, undefined, attrs);
      }
      return true;
    })
    .run();
}

export function applyAlign(editor: Editor, align: TextAlignment) {
  if (editor.isActive({ textAlign: align })) {
    editor.chain().focus().unsetTextAlign().run();
    return;
  }
  editor.chain().focus().setTextAlign(align).run();
}

export function useActiveEditor() {
  const editor = useEditorSession((state) => state.editor);
  const marks = useEditorState({
    editor,
    selector: (snapshot) => {
      const current = snapshot.editor;
      if (!current) return null;
      return {
        bold: current.isActive("bold"),
        italic: current.isActive("italic"),
        underline: current.isActive("underline"),
        strike: current.isActive("strike"),
        bullet: current.isActive("bulletList"),
        ordered: current.isActive("orderedList"),
        quote: current.isActive("blockquote"),
        code: current.isActive("codeBlock"),
        link: current.isActive("link"),
        h1: current.isActive("heading", { level: 1 }),
        h2: current.isActive("heading", { level: 2 }),
        h3: current.isActive("heading", { level: 3 }),
        h4: current.isActive("heading", { level: 4 }),
        h5: current.isActive("heading", { level: 5 }),
        task: current.isActive("taskList"),
        align: (["left", "center", "right", "justify"] as const).find((align) => current.isActive({ textAlign: align })) ?? null,
        color: typeof current.getAttributes("textStyle").color === "string" ? current.getAttributes("textStyle").color : null,
        highlight: typeof current.getAttributes("highlight").color === "string" ? current.getAttributes("highlight").color : null,
        fontSize: allowedFontSize(current.getAttributes("textStyle").fontSize),
        fontFamily: allowedFontFamily(current.getAttributes("textStyle").fontFamily),
        lineHeight:
          allowedLineHeight(current.getAttributes("paragraph").lineHeight) ??
          allowedLineHeight(current.getAttributes("heading").lineHeight),
        spaceBefore:
          allowedParagraphSpace(current.getAttributes("paragraph").spaceBefore) ??
          allowedParagraphSpace(current.getAttributes("heading").spaceBefore),
        spaceAfter:
          allowedParagraphSpace(current.getAttributes("paragraph").spaceAfter) ??
          allowedParagraphSpace(current.getAttributes("heading").spaceAfter),
        superscript: current.isActive("superscript"),
        subscript: current.isActive("subscript"),
        listKind: current.isActive("taskItem") ? "taskItem" : "listItem",
        canUndo: current.can().undo(),
        canRedo: current.can().redo(),
        canSink: current.can().sinkListItem(current.isActive("taskItem") ? "taskItem" : "listItem"),
        canLift: current.can().liftListItem(current.isActive("taskItem") ? "taskItem" : "listItem"),
        hasSelection: !current.state.selection.empty,
      };
    },
  });
  return { editor, marks };
}
