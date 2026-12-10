import type { Editor } from "@tiptap/react";
import { useEditorState } from "@tiptap/react";
import { safeHttpUrl } from "../lib/httpUrl";
import type { TextAlignment } from "./palette";
import { allowedFontSize, allowedLineHeight, fontSizes, lineHeights } from "./palette";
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

export function applyFontSize(editor: Editor, size: (typeof fontSizes)[number] | null) {
  const current = allowedFontSize(editor.getAttributes("textStyle").fontSize);
  if (!size || current === size) {
    editor.chain().focus().unsetFontSize().run();
    return;
  }
  editor.chain().focus().setFontSize(size).run();
}

export function applyLineHeight(editor: Editor, value: (typeof lineHeights)[number] | null) {
  const current =
    allowedLineHeight(editor.getAttributes("paragraph").lineHeight) ??
    allowedLineHeight(editor.getAttributes("heading").lineHeight);
  const next = !value || current === value ? null : value;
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
        h2: current.isActive("heading", { level: 2 }),
        h3: current.isActive("heading", { level: 3 }),
        task: current.isActive("taskList"),
        align: (["left", "center", "right", "justify"] as const).find((align) => current.isActive({ textAlign: align })) ?? null,
        color: typeof current.getAttributes("textStyle").color === "string" ? current.getAttributes("textStyle").color : null,
        highlight: typeof current.getAttributes("highlight").color === "string" ? current.getAttributes("highlight").color : null,
        fontSize: allowedFontSize(current.getAttributes("textStyle").fontSize),
        lineHeight:
          allowedLineHeight(current.getAttributes("paragraph").lineHeight) ??
          allowedLineHeight(current.getAttributes("heading").lineHeight),
        superscript: current.isActive("superscript"),
        subscript: current.isActive("subscript"),
        listKind: current.isActive("taskItem") ? "taskItem" : "listItem",
        canUndo: current.can().undo(),
        canRedo: current.can().redo(),
        canSink: current.can().sinkListItem(current.isActive("taskItem") ? "taskItem" : "listItem"),
        canLift: current.can().liftListItem(current.isActive("taskItem") ? "taskItem" : "listItem"),
      };
    },
  });
  return { editor, marks };
}
