import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { applyAlign, applyHighlight, applyTextColor, promptImage, promptLink, useActiveEditor } from "../../editor/commands";
import { highlightColors, textColors } from "../../editor/palette";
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
  onWordCount: () => void;
  onShortcuts: () => void;
  onNavigate: () => void;
  onNotice: (message: string) => void;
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
  onWordCount,
  onShortcuts,
  onNavigate,
  onNotice,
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
  const spellcheck = useUiStore((state) => state.spellcheck);
  const toggleSpellcheck = useUiStore((state) => state.toggleSpellcheck);
  const ready = Boolean(editor) && editable;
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

  async function onCut() {
    if (!editor || editor.state.selection.empty) return;
    const { from, to } = editor.state.selection;
    await writeClipboard(editor.state.doc.textBetween(from, to, "\n"));
    editor.chain().focus().deleteSelection().run();
  }

  async function onPaste() {
    if (!editor) return;
    try {
      const text = await navigator.clipboard.readText();
      editor
        .chain()
        .focus()
        .command(({ tr }) => {
          tr.insertText(text);
          return true;
        })
        .run();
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

  const unavailable = (id: string, label: string): MenuItem => ({ id, label, disabled: true, onSelect: idle() });

  return (
    <nav className="flex items-center gap-1 overflow-x-auto border-b border-line/80 px-2 py-1" aria-label={t("chrome.menus")}>
      <Menu
        trigger="text"
        align="start"
        label={t("chrome.file")}
        items={[
          { id: "new", label: t("chrome.new"), onSelect: onCreate },
          { id: "open", label: t("chrome.open"), onSelect: onOpen },
          { id: "duplicate", label: t("documents.duplicate"), disabled: !canDuplicate, onSelect: onDuplicate },
          { id: "rename", label: t("compartments.rename"), disabled: !editable, onSelect: onRename },
          unavailable("move", t("chrome.move")),
          unavailable("favorite", t("chrome.favorite")),
          { id: "download", label: t("chrome.download"), onSelect: onDownload },
          { id: "pdf", label: t("chrome.exportPdf"), onSelect: onPrint },
          { id: "markdown", label: t("chrome.exportMarkdown"), onSelect: onDownload },
          { id: "print", label: t("chrome.print"), onSelect: onPrint },
          { id: "settings", label: t("chrome.settings"), onSelect: onSettings },
        ]}
      />
      <Menu
        trigger="text"
        align="start"
        label={t("chrome.edit")}
        items={[
          { id: "undo", label: t("chrome.undo"), shortcut: "Ctrl+Z", disabled: !ready || !marks?.canUndo, onSelect: () => editor?.chain().focus().undo().run() },
          { id: "redo", label: t("chrome.redo"), shortcut: "Ctrl+Y", disabled: !ready || !marks?.canRedo, onSelect: () => editor?.chain().focus().redo().run() },
          { id: "cut", label: t("chrome.cut"), disabled: !ready, onSelect: () => void onCut() },
          { id: "copy", label: t("chrome.copy"), disabled: !editor, onSelect: () => void onCopy() },
          { id: "paste", label: t("chrome.paste"), disabled: !ready, onSelect: () => void onPaste() },
          { id: "select", label: t("chrome.selectAll"), disabled: !editor, onSelect: () => editor?.chain().focus().selectAll().run() },
          { id: "find", label: t("chrome.find"), shortcut: "Ctrl+F", onSelect: onFind },
          { id: "replace", label: t("chrome.replace"), disabled: !editable, onSelect: onReplace },
        ]}
      />
      <Menu
        trigger="text"
        align="start"
        label={t("chrome.view")}
        items={[
          { id: "zoom-in", label: t("chrome.zoomIn"), onSelect: zoomIn },
          { id: "zoom-out", label: t("chrome.zoomOut"), onSelect: zoomOut },
          { id: "reading", label: t("chrome.reading"), onSelect: toggleReading },
          { id: "plan", label: t("chrome.togglePlan"), onSelect: togglePlan },
          { id: "side", label: t("chrome.toggleSide"), onSelect: () => setSideOpen(!sideOpen) },
          unavailable("ruler", t("chrome.ruler")),
          unavailable("invisibles", t("chrome.invisibles")),
          { id: "full", label: t("chrome.fullscreen"), onSelect: onFullscreen },
        ]}
      />
      <Menu
        trigger="text"
        align="start"
        label={t("chrome.insert")}
        items={[
          { id: "image", label: t("chrome.image"), disabled: !ready, onSelect: () => editor && promptImage(editor, t("chrome.imagePrompt")) },
          { id: "link", label: t("compartments.link"), disabled: !ready, onSelect: () => editor && promptLink(editor, linkPrompt) },
          { id: "table", label: t("compartments.table"), disabled: !ready, onSelect: () => editor?.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run() },
          { id: "list", label: t("compartments.bulletList"), disabled: !ready, onSelect: () => editor?.chain().focus().toggleBulletList().run() },
          { id: "tasks", label: t("chrome.taskList"), disabled: !ready, onSelect: () => editor?.chain().focus().toggleTaskList().run() },
          { id: "quote", label: t("compartments.quote"), disabled: !ready, onSelect: () => editor?.chain().focus().toggleBlockquote().run() },
          { id: "code", label: t("compartments.code"), disabled: !ready, onSelect: () => editor?.chain().focus().toggleCodeBlock().run() },
          { id: "rule", label: t("compartments.separator"), disabled: !ready, onSelect: () => editor?.chain().focus().setHorizontalRule().run() },
          { id: "section", label: t("compartments.section"), disabled: !editable, onSelect: () => onInsert("section") },
          { id: "idea", label: t("compartments.idea"), disabled: !editable, onSelect: () => onInsert("idea") },
          { id: "fiche", label: t("compartments.fiche"), disabled: !editable, onSelect: () => onInsert("fiche") },
          ...templateItems,
        ]}
      />
      <Menu
        trigger="text"
        align="start"
        label={t("chrome.format")}
        items={[
          { id: "p", label: t("chrome.paragraph"), disabled: !ready, onSelect: () => editor?.chain().focus().setParagraph().run() },
          { id: "h2", label: t("compartments.heading"), disabled: !ready, onSelect: () => editor?.chain().focus().setHeading({ level: 2 }).run() },
          { id: "h3", label: t("compartments.subheading"), disabled: !ready, onSelect: () => editor?.chain().focus().setHeading({ level: 3 }).run() },
          unavailable("font", t("chrome.font")),
          unavailable("size", t("chrome.fontSize")),
          { id: "bold", label: t("compartments.bold"), shortcut: "Ctrl+B", disabled: !ready, onSelect: () => editor?.chain().focus().toggleBold().run() },
          { id: "italic", label: t("compartments.italic"), shortcut: "Ctrl+I", disabled: !ready, onSelect: () => editor?.chain().focus().toggleItalic().run() },
          { id: "underline", label: t("compartments.underline"), shortcut: "Ctrl+U", disabled: !ready, onSelect: () => editor?.chain().focus().toggleUnderline().run() },
          { id: "strike", label: t("chrome.strike"), disabled: !ready, onSelect: () => editor?.chain().focus().toggleStrike().run() },
          ...textColors.map((color) => ({
            id: `color-${color.id}`,
            label: t(`chrome.color.${color.id}`),
            disabled: !ready,
            onSelect: () => editor && applyTextColor(editor, color.value),
          })),
          { id: "clear-color", label: t("chrome.clearColor"), disabled: !ready, onSelect: () => editor && applyTextColor(editor, null) },
          ...highlightColors.map((color) => ({
            id: `highlight-${color.id}`,
            label: t(`chrome.highlightColor.${color.id}`),
            disabled: !ready,
            onSelect: () => editor && applyHighlight(editor, color.value),
          })),
          { id: "clear-highlight", label: t("chrome.clearHighlight"), disabled: !ready, onSelect: () => editor && applyHighlight(editor, null) },
          unavailable("sup", t("chrome.superscript")),
          unavailable("sub", t("chrome.subscript")),
          { id: "align-left", label: t("chrome.alignLeft"), disabled: !ready, onSelect: () => editor && applyAlign(editor, "left") },
          { id: "align-center", label: t("chrome.alignCenter"), disabled: !ready, onSelect: () => editor && applyAlign(editor, "center") },
          { id: "align-right", label: t("chrome.alignRight"), disabled: !ready, onSelect: () => editor && applyAlign(editor, "right") },
          { id: "align-justify", label: t("chrome.alignJustify"), disabled: !ready, onSelect: () => editor && applyAlign(editor, "justify") },
          unavailable("line", t("chrome.lineHeight")),
          unavailable("spacing", t("chrome.spacing")),
          { id: "sink", label: t("chrome.indent"), disabled: !ready || !marks?.canSink, onSelect: () => editor?.chain().focus().sinkListItem(listKind).run() },
          { id: "lift", label: t("chrome.outdent"), disabled: !ready || !marks?.canLift, onSelect: () => editor?.chain().focus().liftListItem(listKind).run() },
          { id: "clear", label: t("chrome.clear"), disabled: !ready, onSelect: () => editor?.chain().focus().unsetAllMarks().clearNodes().run() },
        ]}
      />
      <Menu
        trigger="text"
        align="start"
        label={t("chrome.tools")}
        items={[
          {
            id: "spell",
            label: spellcheck ? t("chrome.spellcheckOn") : t("chrome.spellcheckOff"),
            onSelect: toggleSpellcheck,
          },
          { id: "count", label: t("chrome.wordCount"), onSelect: onWordCount },
          { id: "nav", label: t("chrome.navigation"), onSelect: onNavigate },
          { id: "keys", label: t("chrome.shortcuts"), onSelect: onShortcuts },
          { id: "revision", label: t("chrome.revision"), onSelect: () => openSide("history") },
        ]}
      />
      <Menu
        trigger="text"
        align="start"
        label={t("chrome.extensions")}
        items={[unavailable("none", t("chrome.noExtension"))]}
      />
      <Menu
        trigger="text"
        align="start"
        label={t("chrome.help")}
        items={[
          unavailable("docs", t("chrome.documentation")),
          unavailable("guide", t("chrome.guide")),
          { id: "keys", label: t("chrome.shortcuts"), onSelect: onShortcuts },
          unavailable("report", t("chrome.report")),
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
