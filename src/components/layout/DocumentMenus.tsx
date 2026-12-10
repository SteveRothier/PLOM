import type { ReactNode } from "react";
import type { JSONContent } from "@tiptap/core";
import {
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  Bold,
  BookOpen,
  CircleHelp,
  Clipboard,
  ClipboardPaste,
  Code,
  Copy,
  Download,
  Eye,
  FileCode,
  FilePlus,
  FileText,
  FolderOpen,
  Heading,
  Highlighter,
  History,
  Image,
  IndentDecrease,
  IndentIncrease,
  Italic,
  Keyboard,
  Link,
  List,
  ListChecks,
  ListOrdered,
  Minus,
  PanelRight,
  Pencil,
  Pilcrow,
  Printer,
  Puzzle,
  Quote,
  Redo2,
  Replace,
  Ruler,
  Scissors,
  Search,
  Settings,
  Sparkles,
  SpellCheck,
  Star,
  Strikethrough,
  Subscript,
  Superscript,
  Table,
  TextSelect,
  Trash2,
  Type,
  Underline,
  Undo2,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { useTranslation } from "react-i18next";
import { applyAlign, applyFontFamily, applyFontSize, applyHighlight, applyTextColor, promptImage, promptLink, useActiveEditor } from "../../editor/commands";
import { textStyles } from "../../editor/headings";
import { pasteFromClipboard } from "../../editor/paste";
import { openStructure } from "../../features/assistant/structure";
import { fragmentMarkdown, markdownToContent } from "../../lib/markdown";
import { defaultFontId, fontSizes, fonts, highlightColors, textColors } from "../../editor/palette";
import { lineSpacingItems } from "./lineSpacingItems";
import { useUiStore } from "../../stores/uiStore";
import { Menu, type MenuItem } from "../ui/Menu";

type TemplateChoice = { id: string; title: string };

type Props = {
  editable: boolean;
  canDuplicate: boolean;
  templates: TemplateChoice[];
  onCreate: () => void;
  onOpen: () => void;
  onDuplicate: () => void;
  onRename: () => void;
  onDownload: () => void;
  onPrint: () => void;
  onSettings: () => void;
  onFind: () => void;
  onReplace: () => void;
  onInsert: (type: "section" | "idea" | "fiche") => void;
  onTemplate: (id: string) => void;
  onFile: () => void;
  onWordCount: () => void;
  onShortcuts: () => void;
  onNavigate: () => void;
  onNotice: (message: string) => void;
  onFavorite: () => void;
  favoriteDisabled?: boolean;
  favoriteLabel: string;
};

function idle(): MenuItem["onSelect"] {
  return () => undefined;
}

export function DocumentMenus({
  editable,
  canDuplicate,
  templates,
  onCreate,
  onOpen,
  onDuplicate,
  onRename,
  onDownload,
  onPrint,
  onSettings,
  onFind,
  onReplace,
  onInsert,
  onTemplate,
  onFile,
  onWordCount,
  onShortcuts,
  onNavigate,
  onNotice,
  onFavorite,
  favoriteDisabled = false,
  favoriteLabel,
}: Props) {
  const { t } = useTranslation();
  const { editor, marks } = useActiveEditor();
  const zoomIn = useUiStore((state) => state.zoomIn);
  const zoomOut = useUiStore((state) => state.zoomOut);
  const toggleReading = useUiStore((state) => state.toggleReading);
  const togglePlan = useUiStore((state) => state.togglePlan);
  const sideOpen = useUiStore((state) => state.sideOpen);
  const setSideOpen = useUiStore((state) => state.setSideOpen);
  const openSide = useUiStore((state) => state.openSide);
  const rememberFont = useUiStore((state) => state.rememberFont);
  const spellcheck = useUiStore((state) => state.spellcheck);
  const toggleSpellcheck = useUiStore((state) => state.toggleSpellcheck);
  const ready = Boolean(editor) && editable;
  const activeLevel = marks?.h1 ? 1 : marks?.h2 ? 2 : marks?.h3 ? 3 : marks?.h4 ? 4 : marks?.h5 ? 5 : null;
  const linkPrompt = t("compartments.linkPrompt");
  const listKind = marks?.listKind ?? "listItem";

  async function writeClipboard(text: string) {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      onNotice(t("chrome.clipboardError"));
    }
  }

  async function onCopy() {
    if (!editor || editor.state.selection.empty) return;
    const { from, to } = editor.state.selection;
    await writeClipboard(editor.state.doc.textBetween(from, to, "\n"));
  }

  async function onCopyMarkdown() {
    if (!editor || editor.state.selection.empty) return;
    const { from, to } = editor.state.selection;
    const slice = editor.state.doc.cut(from, to).toJSON() as JSONContent;
    await writeClipboard(fragmentMarkdown(slice.content));
  }

  async function onPasteMarkdown() {
    if (!editor) return;
    try {
      const text = await navigator.clipboard.readText();
      editor.chain().focus().insertContent(markdownToContent(text)).run();
    } catch {
      onNotice(t("chrome.clipboardError"));
    }
  }

  async function onCut() {
    if (!editor || editor.state.selection.empty) return;
    const { from, to } = editor.state.selection;
    await writeClipboard(editor.state.doc.textBetween(from, to, "\n"));
    editor.chain().focus().deleteSelection().run();
  }

  async function onPaste(mode: "rich" | "plain") {
    if (!editor) return;
    try {
      await pasteFromClipboard(editor, mode);
    } catch {
      onNotice(t("chrome.clipboardError"));
    }
  }

  function onFullscreen() {
    if (document.fullscreenElement) void document.exitFullscreen();
    else void document.documentElement.requestFullscreen();
  }

  const templateItems: MenuItem[] =
    templates.length > 0
      ? templates.map((template) => ({
          id: `template-${template.id}`,
          label: template.title,
          disabled: !editable,
          onSelect: () => onTemplate(template.id),
        }))
      : [{ id: "template", label: t("templates.slash"), disabled: true, onSelect: idle() }];

  const unavailable = (id: string, label: string, glyph?: ReactNode): MenuItem => ({
    id,
    label,
    icon: glyph,
    disabled: true,
    onSelect: idle(),
  });
  const glyph = (node: ReactNode) => node;

  return (
    <nav className="flex items-center gap-1 overflow-x-auto border-b border-line/80 px-2 py-1" aria-label={t("chrome.menus")}>
      <Menu
        trigger="text"
        align="start"
        label={t("chrome.file")}
        items={[
          { id: "new", icon: glyph(<FilePlus size={16} />), label: t("chrome.new"), onSelect: onCreate },
          { id: "open", icon: glyph(<FolderOpen size={16} />), label: t("chrome.open"), onSelect: onOpen },
          { id: "sep-file", separator: true },
          { id: "duplicate", icon: glyph(<Copy size={16} />), label: t("documents.duplicate"), disabled: !canDuplicate, onSelect: onDuplicate },
          { id: "rename", icon: glyph(<Pencil size={16} />), label: t("compartments.rename"), disabled: !editable, onSelect: onRename },
          unavailable("move", t("chrome.move"), glyph(<FolderOpen size={16} />)),
          { id: "favorite", icon: glyph(<Star size={16} />), label: favoriteLabel, disabled: favoriteDisabled, onSelect: onFavorite },
          { id: "sep-export", separator: true },
          { id: "download", icon: glyph(<Download size={16} />), label: t("chrome.download"), onSelect: onDownload },
          { id: "pdf", icon: glyph(<Printer size={16} />), label: t("chrome.exportPdf"), onSelect: onPrint },
          { id: "markdown", icon: glyph(<FileText size={16} />), label: t("chrome.exportMarkdown"), onSelect: onDownload },
          { id: "print", icon: glyph(<Printer size={16} />), label: t("chrome.print"), onSelect: onPrint },
          { id: "sep-settings", separator: true },
          { id: "settings", icon: glyph(<Settings size={16} />), label: t("chrome.settings"), onSelect: onSettings },
        ]}
      />
      <Menu
        trigger="text"
        align="start"
        label={t("chrome.edit")}
        items={[
          { id: "undo", icon: glyph(<Undo2 size={16} />), label: t("chrome.undo"), shortcut: "Ctrl+Z", disabled: !ready || !marks?.canUndo, onSelect: () => editor?.chain().focus().undo().run() },
          { id: "redo", icon: glyph(<Redo2 size={16} />), label: t("chrome.redo"), shortcut: "Ctrl+Y", disabled: !ready || !marks?.canRedo, onSelect: () => editor?.chain().focus().redo().run() },
          { id: "sep-clip", separator: true },
          { id: "cut", icon: glyph(<Scissors size={16} />), label: t("chrome.cut"), shortcut: "Ctrl+X", disabled: !ready, onSelect: () => void onCut() },
          { id: "copy", icon: glyph(<Copy size={16} />), label: t("chrome.copy"), shortcut: "Ctrl+C", disabled: !editor, onSelect: () => void onCopy() },
          { id: "copy-md", icon: glyph(<FileText size={16} />), label: t("chrome.copyMarkdown"), disabled: !editor, onSelect: () => void onCopyMarkdown() },
          { id: "paste", icon: glyph(<ClipboardPaste size={16} />), label: t("chrome.paste"), shortcut: "Ctrl+V", disabled: !ready, onSelect: () => void onPaste("rich") },
          { id: "paste-plain", icon: glyph(<Clipboard size={16} />), label: t("chrome.pastePlain"), disabled: !ready, onSelect: () => void onPaste("plain") },
          { id: "paste-md", icon: glyph(<FileCode size={16} />), label: t("chrome.pasteMarkdown"), disabled: !ready, onSelect: () => void onPasteMarkdown() },
          { id: "sep-select", separator: true },
          { id: "select", icon: glyph(<TextSelect size={16} />), label: t("chrome.selectAll"), shortcut: "Ctrl+A", disabled: !editor, onSelect: () => editor?.chain().focus().selectAll().run() },
          { id: "delete", icon: glyph(<Trash2 size={16} />), label: t("compartments.delete"), disabled: !ready, onSelect: () => editor?.chain().focus().deleteSelection().run() },
          { id: "sep-find", separator: true },
          { id: "find", icon: glyph(<Search size={16} />), label: t("chrome.find"), shortcut: "Ctrl+F", onSelect: onFind },
          { id: "replace", icon: glyph(<Replace size={16} />), label: t("chrome.replace"), disabled: !editable, onSelect: onReplace },
        ]}
      />
      <Menu
        trigger="text"
        align="start"
        label={t("chrome.view")}
        items={[
          { id: "zoom-in", icon: glyph(<ZoomIn size={16} />), label: t("chrome.zoomIn"), onSelect: zoomIn },
          { id: "zoom-out", icon: glyph(<ZoomOut size={16} />), label: t("chrome.zoomOut"), onSelect: zoomOut },
          { id: "sep-view", separator: true },
          { id: "reading", icon: glyph(<Eye size={16} />), label: t("chrome.reading"), onSelect: toggleReading },
          { id: "plan", icon: glyph(<List size={16} />), label: t("chrome.togglePlan"), onSelect: togglePlan },
          { id: "side", icon: glyph(<PanelRight size={16} />), label: t("chrome.toggleSide"), onSelect: () => setSideOpen(!sideOpen) },
          { id: "sep-page", separator: true },
          unavailable("ruler", t("chrome.ruler"), glyph(<Ruler size={16} />)),
          unavailable("invisibles", t("chrome.invisibles"), glyph(<Pilcrow size={16} />)),
          { id: "sep-full", separator: true },
          { id: "full", icon: glyph(<ZoomIn size={16} />), label: t("chrome.fullscreen"), onSelect: onFullscreen },
        ]}
      />
      <Menu
        trigger="text"
        align="start"
        label={t("chrome.insert")}
        items={[
          { id: "section", icon: glyph(<List size={16} />), label: t("compartments.section"), disabled: !editable, onSelect: () => onInsert("section") },
          { id: "idea", icon: glyph(<Sparkles size={16} />), label: t("compartments.idea"), disabled: !editable, onSelect: () => onInsert("idea") },
          { id: "fiche", icon: glyph(<FileText size={16} />), label: t("compartments.fiche"), disabled: !editable, onSelect: () => onInsert("fiche") },
          { id: "sep-blocks", separator: true },
          ...textStyles.map((style) => ({
            id: style.id,
            icon: glyph(style.level ? <Heading size={16} /> : <Pilcrow size={16} />),
            label: t(style.labelKey),
            disabled: !ready,
            onSelect: () => {
              if (!style.level) editor?.chain().focus().setParagraph().run();
              else editor?.chain().focus().setHeading({ level: style.level }).run();
            },
          })),
          { id: "list", icon: glyph(<List size={16} />), label: t("compartments.bulletList"), disabled: !ready, onSelect: () => editor?.chain().focus().toggleBulletList().run() },
          { id: "ordered", icon: glyph(<ListOrdered size={16} />), label: t("compartments.orderedList"), disabled: !ready, onSelect: () => editor?.chain().focus().toggleOrderedList().run() },
          { id: "tasks", icon: glyph(<ListChecks size={16} />), label: t("chrome.taskList"), disabled: !ready, onSelect: () => editor?.chain().focus().toggleTaskList().run() },
          { id: "sep-media", separator: true },
          { id: "image", icon: glyph(<Image size={16} />), label: t("chrome.image"), disabled: !ready, onSelect: () => editor && promptImage(editor, t("chrome.imagePrompt")) },
          { id: "table", icon: glyph(<Table size={16} />), label: t("compartments.table"), disabled: !ready, onSelect: () => editor?.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run() },
          { id: "link", icon: glyph(<Link size={16} />), label: t("compartments.link"), disabled: !ready, onSelect: () => editor && promptLink(editor, linkPrompt) },
          { id: "file", icon: glyph(<FileText size={16} />), label: t("chrome.file"), disabled: !editable, onSelect: onFile },
          { id: "quote", icon: glyph(<Quote size={16} />), label: t("compartments.quote"), disabled: !ready, onSelect: () => editor?.chain().focus().toggleBlockquote().run() },
          { id: "code", icon: glyph(<Code size={16} />), label: t("compartments.code"), disabled: !ready, onSelect: () => editor?.chain().focus().toggleCodeBlock().run() },
          { id: "rule", icon: glyph(<Minus size={16} />), label: t("compartments.separator"), disabled: !ready, onSelect: () => editor?.chain().focus().setHorizontalRule().run() },
          { id: "sep-extra", separator: true },
          { id: "templates", icon: glyph(<FolderOpen size={16} />), label: t("templates.slash"), disabled: !editable, children: templateItems },
          { id: "structure", icon: glyph(<Sparkles size={16} />), label: t("chrome.aiStructure"), disabled: !ready, onSelect: () => editor && openStructure(editor) },
        ]}
      />
      <Menu
        trigger="text"
        align="start"
        label={t("chrome.format")}
        items={[
          ...textStyles.map((style) => ({
            id: `format-${style.id}`,
            icon: glyph(style.level ? <Heading size={16} /> : <Pilcrow size={16} />),
            label: t(style.labelKey),
            labelStyle: { fontFamily: "var(--font-reading)", fontSize: style.size, fontWeight: style.weight },
            checked: Boolean(marks) && style.level === activeLevel,
            disabled: !ready,
            onSelect: () => {
              if (!style.level) editor?.chain().focus().setParagraph().run();
              else editor?.chain().focus().setHeading({ level: style.level }).run();
            },
          })),
          { id: "sep-font", separator: true },
          {
            id: "font",
            icon: glyph(<Type size={16} />),
            label: t("chrome.font"),
            disabled: !ready,
            children: fonts.map((font) => ({
              id: `font-${font.id}`,
              label: font.label,
              labelStyle: { fontFamily: font.value },
              checked: (marks?.fontFamily ? marks.fontFamily === font.value : font.id === defaultFontId),
              onSelect: () => {
                if (!editor) return;
                rememberFont(font.id);
                applyFontFamily(editor, font.value);
              },
            })),
          },
          {
            id: "size",
            icon: glyph(<Type size={16} />),
            label: t("chrome.fontSize"),
            disabled: !ready,
            children: fontSizes.map((size) => ({
              id: `size-${size}`,
              label: t("chrome.fontSizeValue", { value: size.replace("px", "") }),
              onSelect: () => editor && applyFontSize(editor, size),
            })),
          },
          { id: "sep-marks", separator: true },
          { id: "bold", icon: glyph(<Bold size={16} />), label: t("compartments.bold"), shortcut: "Ctrl+B", disabled: !ready, onSelect: () => editor?.chain().focus().toggleBold().run() },
          { id: "italic", icon: glyph(<Italic size={16} />), label: t("compartments.italic"), shortcut: "Ctrl+I", disabled: !ready, onSelect: () => editor?.chain().focus().toggleItalic().run() },
          { id: "underline", icon: glyph(<Underline size={16} />), label: t("compartments.underline"), shortcut: "Ctrl+U", disabled: !ready, onSelect: () => editor?.chain().focus().toggleUnderline().run() },
          { id: "strike", icon: glyph(<Strikethrough size={16} />), label: t("chrome.strike"), disabled: !ready, onSelect: () => editor?.chain().focus().toggleStrike().run() },
          { id: "sep-color", separator: true },
          {
            id: "color",
            icon: glyph(<Type size={16} />),
            label: t("chrome.textColor"),
            disabled: !ready,
            children: [
              ...textColors.map((color) => ({
                id: `color-${color.id}`,
                label: t(`chrome.color.${color.id}`),
                onSelect: () => editor && applyTextColor(editor, color.value),
              })),
              { id: "clear-color", label: t("chrome.clearColor"), onSelect: () => editor && applyTextColor(editor, null) },
            ],
          },
          {
            id: "highlight",
            icon: glyph(<Highlighter size={16} />),
            label: t("chrome.highlight"),
            disabled: !ready,
            children: [
              ...highlightColors.map((color) => ({
                id: `highlight-${color.id}`,
                label: t(`chrome.highlightColor.${color.id}`),
                onSelect: () => editor && applyHighlight(editor, color.value),
              })),
              { id: "clear-highlight", label: t("chrome.clearHighlight"), onSelect: () => editor && applyHighlight(editor, null) },
            ],
          },
          { id: "sep-script", separator: true },
          { id: "sup", icon: glyph(<Superscript size={16} />), label: t("chrome.superscript"), disabled: !ready, onSelect: () => editor?.chain().focus().toggleMark("superscript").run() },
          { id: "sub", icon: glyph(<Subscript size={16} />), label: t("chrome.subscript"), disabled: !ready, onSelect: () => editor?.chain().focus().toggleMark("subscript").run() },
          { id: "sep-align", separator: true },
          { id: "align-left", icon: glyph(<AlignLeft size={16} />), label: t("chrome.alignLeft"), disabled: !ready, onSelect: () => editor && applyAlign(editor, "left") },
          { id: "align-center", icon: glyph(<AlignCenter size={16} />), label: t("chrome.alignCenter"), disabled: !ready, onSelect: () => editor && applyAlign(editor, "center") },
          { id: "align-right", icon: glyph(<AlignRight size={16} />), label: t("chrome.alignRight"), disabled: !ready, onSelect: () => editor && applyAlign(editor, "right") },
          { id: "align-justify", icon: glyph(<AlignJustify size={16} />), label: t("chrome.alignJustify"), disabled: !ready, onSelect: () => editor && applyAlign(editor, "justify") },
          { id: "sep-line", separator: true },
          {
            id: "line",
            icon: glyph(<Type size={16} />),
            label: t("chrome.lineSpacing"),
            disabled: !ready,
            children: lineSpacingItems(t, editor, marks),
          },
          { id: "sep-indent", separator: true },
          { id: "sink", icon: glyph(<IndentIncrease size={16} />), label: t("chrome.indent"), disabled: !ready || !marks?.canSink, onSelect: () => editor?.chain().focus().sinkListItem(listKind).run() },
          { id: "lift", icon: glyph(<IndentDecrease size={16} />), label: t("chrome.outdent"), disabled: !ready || !marks?.canLift, onSelect: () => editor?.chain().focus().liftListItem(listKind).run() },
          { id: "clear", icon: glyph(<Trash2 size={16} />), label: t("chrome.clear"), disabled: !ready, onSelect: () => editor?.chain().focus().unsetAllMarks().clearNodes().run() },
        ]}
      />
      <Menu
        trigger="text"
        align="start"
        label={t("chrome.tools")}
        items={[
          {
            id: "spell",
            icon: glyph(<SpellCheck size={16} />),
            label: spellcheck ? t("chrome.spellcheckOn") : t("chrome.spellcheckOff"),
            onSelect: toggleSpellcheck,
          },
          { id: "sep-tools", separator: true },
          { id: "count", icon: glyph(<Type size={16} />), label: t("chrome.wordCount"), onSelect: onWordCount },
          { id: "nav", icon: glyph(<List size={16} />), label: t("chrome.navigation"), onSelect: onNavigate },
          { id: "sep-helpish", separator: true },
          { id: "keys", icon: glyph(<Keyboard size={16} />), label: t("chrome.shortcuts"), onSelect: onShortcuts },
          { id: "revision", icon: glyph(<History size={16} />), label: t("chrome.revision"), onSelect: () => openSide("history") },
        ]}
      />
      <Menu
        trigger="text"
        align="start"
        label={t("chrome.extensions")}
        items={[unavailable("none", t("chrome.noExtension"), glyph(<Puzzle size={16} />))]}
      />
      <Menu
        trigger="text"
        align="start"
        label={t("chrome.help")}
        items={[
          unavailable("docs", t("chrome.documentation"), glyph(<BookOpen size={16} />)),
          unavailable("guide", t("chrome.guide"), glyph(<CircleHelp size={16} />)),
          { id: "sep-help", separator: true },
          { id: "keys", icon: glyph(<Keyboard size={16} />), label: t("chrome.shortcuts"), onSelect: onShortcuts },
          { id: "sep-report", separator: true },
          unavailable("report", t("chrome.report"), glyph(<CircleHelp size={16} />)),
        ]}
      />
    </nav>
  );
}

export function ToolButton({
  label,
  pressed,
  disabled,
  onClick,
  children,
}: {
  label: string;
  pressed?: boolean;
  disabled?: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      aria-pressed={pressed}
      disabled={disabled}
      className={`rounded-md p-1.5 ${pressed ? "bg-accent-soft text-accent" : "text-ink hover:bg-ink/5"} disabled:cursor-not-allowed disabled:opacity-40`}
      onMouseDown={(event) => {
        event.preventDefault();
        if (!disabled) onClick();
      }}
    >
      {children}
    </button>
  );
}
