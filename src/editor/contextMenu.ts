import type { Editor } from "@tiptap/react";
import type { TFunction } from "i18next";
import type { MenuItem } from "../components/ui/Menu";
import { safeHttpUrl } from "../lib/httpUrl";
import { applyFontSize, applyHighlight, applyLineHeight, applyTextColor, promptLink } from "./commands";
import { fileUrl } from "../services/files";
import { textStyles } from "./headings";
import { pasteFromClipboard } from "./paste";
import { fontSizes, highlightColors, imageWidths, lineHeights, textColors } from "./palette";

type Kind = "image" | "file" | "table" | "link" | "text";

function hitKind(editor: Editor, pos: number): Kind {
  const doc = editor.state.doc;
  const direct = doc.nodeAt(pos);
  if (direct?.type.name === "image" || direct?.type.name === "file") {
    editor.commands.setNodeSelection(pos);
    return direct.type.name;
  }
  const $pos = doc.resolve(Math.max(1, Math.min(pos, doc.content.size)));
  const before = $pos.nodeBefore;
  if (before && (before.type.name === "image" || before.type.name === "file")) {
    editor.commands.setNodeSelection(pos - before.nodeSize);
    return before.type.name;
  }
  editor.commands.setTextSelection(Math.max(1, Math.min(pos, doc.content.size)));
  if (editor.isActive("table")) return "table";
  if (editor.isActive("link")) return "link";
  return "text";
}

async function copyText(value: string) {
  await navigator.clipboard.writeText(value);
}

export function contextAt(editor: Editor, point: { left: number; top: number }, t: TFunction, onComment: () => void) {
  const hit = editor.view.posAtCoords(point);
  if (!hit) return null;
  const kind = hitKind(editor, hit.pos);
  const { from, to } = editor.state.selection;
  const items =
    kind === "image"
      ? imageItems(editor, t)
      : kind === "file"
        ? fileItems(editor, t)
        : kind === "table"
          ? tableItems(editor, t)
          : kind === "link"
            ? linkItems(editor, t)
            : textItems(editor, t, from === to, onComment);
  return { anchor: { top: point.top, left: point.left, width: 0, height: 0 }, items };
}

function imageItems(editor: Editor, t: TFunction): MenuItem[] {
  const current = editor.getAttributes("image");
  return [
    {
      id: "replace",
      label: t("chrome.replaceImage"),
      onSelect: () => {
        const url = window.prompt(t("chrome.imagePrompt"), typeof current.src === "string" ? current.src : "https://");
        if (url === null) return;
        const src = safeHttpUrl(url);
        if (!src) return;
        editor.chain().focus().updateAttributes("image", { src }).run();
      },
    },
    {
      id: "width",
      label: t("chrome.resize"),
      children: imageWidths.map((width) => ({
        id: `width-${width}`,
        label: width,
        onSelect: () => editor.chain().focus().updateAttributes("image", { width }).run(),
      })),
    },
    {
      id: "align",
      label: t("chrome.imageAlign"),
      children: (["left", "center", "right"] as const).map((align) => ({
        id: `align-${align}`,
        label: t(align === "left" ? "chrome.alignLeft" : align === "center" ? "chrome.alignCenter" : "chrome.alignRight"),
        onSelect: () => editor.chain().focus().updateAttributes("image", { align }).run(),
      })),
    },
    {
      id: "caption",
      label: t("chrome.caption"),
      onSelect: () => {
        const next = window.prompt(t("chrome.captionPrompt"), typeof current.caption === "string" ? current.caption : "");
        if (next === null) return;
        editor.chain().focus().updateAttributes("image", { caption: next }).run();
      },
    },
    {
      id: "copy",
      label: t("chrome.copy"),
      onSelect: () => void copyText(typeof current.src === "string" ? current.src : ""),
    },
    { id: "sep", separator: true },
    { id: "delete", label: t("compartments.delete"), tone: "danger", onSelect: () => editor.chain().focus().deleteSelection().run() },
  ];
}

function fileItems(editor: Editor, t: TFunction): MenuItem[] {
  const path = typeof editor.getAttributes("file").path === "string" ? editor.getAttributes("file").path : "";
  return [
    {
      id: "open",
      label: t("chrome.openFile"),
      disabled: !path,
      onSelect: () => void fileUrl(path).then((url) => window.open(url, "_blank", "noopener")),
    },
    { id: "copy", label: t("chrome.copyAddress"), disabled: !path, onSelect: () => void fileUrl(path).then((url) => copyText(url)) },
    { id: "sep", separator: true },
    { id: "delete", label: t("compartments.delete"), tone: "danger", onSelect: () => editor.chain().focus().deleteSelection().run() },
  ];
}

function tableItems(editor: Editor, t: TFunction): MenuItem[] {
  const chain = () => editor.chain().focus();
  return [
    { id: "row", label: t("chrome.addRow"), onSelect: () => chain().addRowAfter().run() },
    { id: "column", label: t("chrome.addColumn"), onSelect: () => chain().addColumnAfter().run() },
    { id: "delete-row", label: t("chrome.deleteRow"), onSelect: () => chain().deleteRow().run() },
    { id: "delete-column", label: t("chrome.deleteColumn"), onSelect: () => chain().deleteColumn().run() },
    { id: "merge", label: t("chrome.mergeCells"), onSelect: () => chain().mergeCells().run() },
    { id: "header", label: t("chrome.headerRow"), onSelect: () => chain().toggleHeaderRow().run() },
    {
      id: "copy",
      label: t("chrome.copy"),
      onSelect: () => void copyText(tableText(editor)),
    },
    { id: "sep", separator: true },
    { id: "delete", label: t("compartments.delete"), tone: "danger", onSelect: () => chain().deleteTable().run() },
  ];
}

function linkItems(editor: Editor, t: TFunction): MenuItem[] {
  const href = typeof editor.getAttributes("link").href === "string" ? editor.getAttributes("link").href : "";
  return [
    { id: "edit", label: t("chrome.editLink"), onSelect: () => promptLink(editor, t("compartments.linkPrompt")) },
    { id: "copy", label: t("chrome.copyAddress"), disabled: !href, onSelect: () => void copyText(href) },
    { id: "remove", label: t("chrome.removeLink"), onSelect: () => editor.chain().focus().unsetLink().run() },
  ];
}

function textItems(editor: Editor, t: TFunction, collapsed: boolean, onComment: () => void): MenuItem[] {
  const format: MenuItem[] = [
    ...textStyles.map((style) => ({
      id: style.id,
      label: t(style.labelKey),
      labelStyle: { fontFamily: "var(--font-reading)", fontSize: style.size, fontWeight: style.weight },
      checked: style.level
        ? editor.isActive("heading", { level: style.level })
        : !editor.isActive("heading"),
      onSelect: () => {
        if (!style.level) editor.chain().focus().setParagraph().run();
        else editor.chain().focus().setHeading({ level: style.level }).run();
      },
    })),
    { id: "bold", label: t("compartments.bold"), onSelect: () => editor.chain().focus().toggleBold().run() },
    { id: "italic", label: t("compartments.italic"), onSelect: () => editor.chain().focus().toggleItalic().run() },
    {
      id: "size",
      label: t("chrome.fontSize"),
      children: fontSizes.map((size) => ({
        id: `size-${size}`,
        label: size.replace("px", ""),
        onSelect: () => applyFontSize(editor, size),
      })),
    },
    {
      id: "color",
      label: t("chrome.textColor"),
      children: textColors.map((color) => ({
        id: `color-${color.id}`,
        label: t(`chrome.color.${color.id}`),
        onSelect: () => applyTextColor(editor, color.value),
      })),
    },
    {
      id: "highlight",
      label: t("chrome.highlight"),
      children: highlightColors.map((color) => ({
        id: `highlight-${color.id}`,
        label: t(`chrome.highlightColor.${color.id}`),
        onSelect: () => applyHighlight(editor, color.value),
      })),
    },
    {
      id: "line",
      label: t("chrome.lineHeight"),
      children: lineHeights.map((value) => ({
        id: `line-${value}`,
        label: value.replace(".", ","),
        onSelect: () => applyLineHeight(editor, value),
      })),
    },
  ];
  return [
    {
      id: "cut",
      label: t("chrome.cut"),
      shortcut: "Ctrl+X",
      disabled: collapsed || !editor.isEditable,
      onSelect: () => void cutSelection(editor),
    },
    { id: "copy", label: t("chrome.copy"), shortcut: "Ctrl+C", disabled: collapsed, onSelect: () => void copySelection(editor) },
    { id: "paste", label: t("chrome.paste"), shortcut: "Ctrl+V", disabled: !editor.isEditable, onSelect: () => void pasteSelection(editor) },
    { id: "sep-1", separator: true },
    { id: "comment", label: t("chrome.comment"), disabled: collapsed, onSelect: onComment },
    { id: "format", label: t("chrome.applyFormat"), disabled: !editor.isEditable, children: format },
  ];
}

function tableText(editor: Editor) {
  const { $from } = editor.state.selection;
  for (let depth = $from.depth; depth > 0; depth -= 1) {
    if ($from.node(depth).type.name !== "table") continue;
    const pos = $from.before(depth);
    const node = $from.node(depth);
    return editor.state.doc.textBetween(pos, pos + node.nodeSize, "\n");
  }
  return "";
}

async function copySelection(editor: Editor) {
  const { from, to } = editor.state.selection;
  await copyText(editor.state.doc.textBetween(from, to, "\n"));
}

async function cutSelection(editor: Editor) {
  await copySelection(editor);
  editor.chain().focus().deleteSelection().run();
}

async function pasteSelection(editor: Editor) {
  try {
    await pasteFromClipboard(editor, "rich");
  } catch {
    return;
  }
}
