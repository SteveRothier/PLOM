import {
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  Bold,
  Code,
  Highlighter,
  Image as ImageIcon,
  IndentDecrease,
  IndentIncrease,
  Italic,
  Link,
  List,
  ListChecks,
  ListOrdered,
  MessageSquare,
  Minus,
  Paintbrush,
  Plus,
  Pencil,
  Printer,
  Quote,
  Redo2,
  RemoveFormatting,
  Search,
  Strikethrough,
  Subscript,
  Superscript,
  Table,
  Underline,
  Undo2,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { applyAlign, applyFontFamily, applyFormat, applyHighlight, applyTextColor, captureFormat, promptImage, promptLink, useActiveEditor, type PaintedFormat } from "../../editor/commands";
import { textStyles } from "../../editor/headings";
import type { Editor } from "@tiptap/react";
import { defaultFontId, fonts, highlightColors, textColors } from "../../editor/palette";
import { LineSpacingIcon, lineSpacingItems } from "./lineSpacingItems";
import { useCommentUi } from "../../features/comments/draft";
import { zoomSteps, useUiStore } from "../../stores/uiStore";
import { Menu, type MenuItem } from "../ui/Menu";
import { ToolButton } from "./DocumentMenus";

type TemplateChoice = { id: string; title: string };

type Props = {
  editable: boolean;
  templates: TemplateChoice[];
  onFind: () => void;
  onPrint: () => void;
  onInsert: (type: "section" | "idea" | "fiche") => void;
  onTemplate: (id: string) => void;
};

function Gap() {
  return <span className="mx-1 h-5 w-px shrink-0 bg-line" aria-hidden />;
}

function unavailable(id: string, label: string): MenuItem {
  return { id, label, disabled: true, onSelect: () => undefined };
}

const defaultSize = 17;
const readingFace = "var(--font-reading)";

function fitSheet(setZoom: (zoom: number) => void) {
  const scroll = document.querySelector(".sheet-scroll");
  if (!(scroll instanceof HTMLElement)) return;
  const available = scroll.clientWidth - 32;
  const a4 = (210 / 25.4) * 96;
  const zoom = Math.min(2, Math.max(0.5, available / a4));
  setZoom(Math.round(zoom * 100) / 100);
}

function FontSizeControl({ editor, ready, size }: { editor: Editor | null; ready: boolean; size: string | null }) {
  const { t } = useTranslation();
  const shown = size ? Number.parseInt(size, 10) : defaultSize;
  const [draft, setDraft] = useState<string | null>(null);
  const range = useRef<{ from: number; to: number } | null>(null);
  const display = draft ?? String(shown);

  function apply(next: number) {
    if (!editor) return;
    const clamped = Math.min(96, Math.max(8, Math.round(next)));
    const selection = range.current;
    const chain = editor.chain().focus();
    if (selection) chain.setTextSelection(selection);
    chain.setFontSize(`${clamped}px`).run();
    range.current = null;
    setDraft(null);
  }

  return (
    <span className={`flex h-7 items-center ${ready ? "" : "opacity-40"}`}>
      <button
        type="button"
        aria-label={t("chrome.smaller")}
        title={t("chrome.smaller")}
        disabled={!ready}
        className="rounded-md p-1.5 text-ink hover:bg-ink/5 disabled:cursor-not-allowed"
        onMouseDown={(event) => {
          event.preventDefault();
          if (ready) apply(shown - 1);
        }}
      >
        <Minus size={14} aria-hidden />
      </button>
      <input
        aria-label={t("chrome.fontSize")}
        inputMode="numeric"
        value={display}
        disabled={!ready}
        className="w-8 rounded-md bg-transparent text-center text-sm tabular-nums text-ink outline-none hover:bg-ink/5 focus:bg-ink/5"
        onMouseDown={() => {
          if (!editor) return;
          range.current = { from: editor.state.selection.from, to: editor.state.selection.to };
        }}
        onChange={(event) => setDraft(event.target.value.replace(/\D/g, "").slice(0, 2))}
        onBlur={() => {
          if (draft === null) return;
          const value = Number.parseInt(draft, 10);
          if (Number.isNaN(value)) setDraft(null);
          else apply(value);
        }}
        onKeyDown={(event) => {
          if (event.key !== "Enter") return;
          event.preventDefault();
          const value = Number.parseInt(display, 10);
          if (!Number.isNaN(value)) apply(value);
        }}
      />
      <button
        type="button"
        aria-label={t("chrome.larger")}
        title={t("chrome.larger")}
        disabled={!ready}
        className="rounded-md p-1.5 text-ink hover:bg-ink/5 disabled:cursor-not-allowed"
        onMouseDown={(event) => {
          event.preventDefault();
          if (ready) apply(shown + 1);
        }}
      >
        <Plus size={14} aria-hidden />
      </button>
    </span>
  );
}

export function FormatBar({ editable, templates, onFind, onPrint, onInsert, onTemplate }: Props) {
  const { t } = useTranslation();
  const { editor, marks } = useActiveEditor();
  const zoom = useUiStore((state) => state.zoom);
  const setZoom = useUiStore((state) => state.setZoom);
  const recentFonts = useUiStore((state) => state.recentFonts);
  const rememberFont = useUiStore((state) => state.rememberFont);
  const ready = Boolean(editor) && editable;
  const activeLevel = marks?.h1 ? 1 : marks?.h2 ? 2 : marks?.h3 ? 3 : marks?.h4 ? 4 : marks?.h5 ? 5 : null;
  const activeStyle = textStyles.find((style) => style.level === activeLevel) ?? textStyles[0];
  const styleLabel = t(activeStyle.labelKey);
  const linkPrompt = t("compartments.linkPrompt");

  const plus: MenuItem[] = [
    { id: "section", label: t("compartments.section"), disabled: !editable, onSelect: () => onInsert("section") },
    { id: "idea", label: t("compartments.idea"), disabled: !editable, onSelect: () => onInsert("idea") },
    { id: "fiche", label: t("compartments.fiche"), disabled: !editable, onSelect: () => onInsert("fiche") },
    ...(templates.length > 0
      ? templates.map((template) => ({
          id: `template-${template.id}`,
          label: template.title,
          disabled: !editable,
          onSelect: () => onTemplate(template.id),
        }))
      : [unavailable("template", t("templates.slash"))]),
  ];
  const listKind = marks?.listKind ?? "listItem";
  const activeFont = fonts.find((font) => font.value === marks?.fontFamily) ?? fonts.find((font) => font.id === defaultFontId) ?? fonts[0];
  const fontRow = (font: (typeof fonts)[number], prefix: string): MenuItem => ({
    id: `${prefix}-${font.id}`,
    label: font.label,
    checked: activeFont.id === font.id,
    labelStyle: { fontFamily: font.value, fontSize: "16px" },
    onSelect: () => {
      if (!editor) return;
      rememberFont(font.id);
      applyFontFamily(editor, font.value);
    },
  });
  const recent = recentFonts.flatMap((id) => {
    const font = fonts.find((item) => item.id === id);
    return font ? [font] : [];
  });
  const fontItems: MenuItem[] = [
    ...(recent.length > 0
      ? [
          { id: "recent-label", heading: true, label: t("chrome.recentFonts") },
          ...recent.map((font) => fontRow(font, "recent")),
          { id: "sep-fonts", separator: true },
        ]
      : []),
    ...fonts.map((font) => fontRow(font, "font")),
  ];
  const colorItems: MenuItem[] = [
    ...textColors.map((color) => ({
      id: `color-${color.id}`,
      label: t(`chrome.color.${color.id}`),
      checked: marks?.color?.toLowerCase() === color.value,
      icon: <span className="h-3.5 w-3.5 rounded-sm border border-line" style={{ backgroundColor: color.value }} />,
      onSelect: () => editor && applyTextColor(editor, color.value),
    })),
    { id: "clear-color", label: t("chrome.clearColor"), onSelect: () => editor && applyTextColor(editor, null) },
  ];
  const highlightItems: MenuItem[] = [
    ...highlightColors.map((color) => ({
      id: `highlight-${color.id}`,
      label: t(`chrome.highlightColor.${color.id}`),
      checked: marks?.highlight?.toLowerCase() === color.value,
      icon: <span className="h-3.5 w-3.5 rounded-sm border border-line" style={{ backgroundColor: color.value }} />,
      onSelect: () => editor && applyHighlight(editor, color.value),
    })),
    { id: "clear-highlight", label: t("chrome.clearHighlight"), onSelect: () => editor && applyHighlight(editor, null) },
  ];
  const alignIcon = marks?.align === "center" ? AlignCenter : marks?.align === "right" ? AlignRight : marks?.align === "justify" ? AlignJustify : AlignLeft;
  const AlignIcon = alignIcon;
  const [paint, setPaint] = useState<{ sample: PaintedFormat; locked: boolean; source: { from: number; to: number } } | null>(null);
  const paintRef = useRef(paint);
  const painting = useRef(false);
  paintRef.current = paint;

  useEffect(() => {
    if (!editor) return;
    const onSelection = () => {
      const current = paintRef.current;
      if (!current || painting.current) return;
      const { from, to } = editor.state.selection;
      if (from === to || (from === current.source.from && to === current.source.to)) return;
      painting.current = true;
      applyFormat(editor, current.sample);
      const next = { from: editor.state.selection.from, to: editor.state.selection.to };
      painting.current = false;
      if (current.locked) {
        const kept = { sample: current.sample, locked: true, source: next };
        paintRef.current = kept;
        setPaint(kept);
      } else {
        paintRef.current = null;
        setPaint(null);
      }
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || !paintRef.current) return;
      paintRef.current = null;
      setPaint(null);
    };
    editor.on("selectionUpdate", onSelection);
    document.addEventListener("keydown", onKey);
    editor.view.dom.style.cursor = paint ? "copy" : "";
    return () => {
      editor.off("selectionUpdate", onSelection);
      document.removeEventListener("keydown", onKey);
      editor.view.dom.style.cursor = "";
    };
  }, [editor, paint]);

  function onPaint() {
    if (!editor) return;
    const current = paintRef.current;
    if (!current) {
      const { from, to } = editor.state.selection;
      const next = { sample: captureFormat(editor), locked: false, source: { from, to } };
      paintRef.current = next;
      setPaint(next);
      return;
    }
    if (!current.locked) {
      const next = { ...current, locked: true };
      paintRef.current = next;
      setPaint(next);
    }
  }

  function onComment() {
    if (!editor || editor.state.selection.empty) return;
    const { from, to } = editor.state.selection;
    const quote = editor.state.doc.textBetween(from, to, " ").trim();
    if (!quote) return;
    useCommentUi.getState().start({ quote, from, to });
    useUiStore.getState().revealSide("comments");
  }

  return (
    <div className="flex items-center gap-0.5 overflow-x-auto border-b border-line/80 px-2 py-1" role="toolbar" aria-label={t("compartments.format")}>
      <ToolButton label={t("chrome.undo")} disabled={!ready || !marks?.canUndo} onClick={() => editor?.chain().focus().undo().run()}>
        <Undo2 size={16} aria-hidden />
      </ToolButton>
      <ToolButton label={t("chrome.redo")} disabled={!ready || !marks?.canRedo} onClick={() => editor?.chain().focus().redo().run()}>
        <Redo2 size={16} aria-hidden />
      </ToolButton>
      <ToolButton label={t("chrome.print")} onClick={onPrint}>
        <Printer size={16} aria-hidden />
      </ToolButton>
      <ToolButton label={t("chrome.find")} onClick={onFind}>
        <Search size={16} aria-hidden />
      </ToolButton>
      <ToolButton label={t("chrome.paint")} pressed={Boolean(paint)} disabled={!ready} onClick={onPaint}>
        <Paintbrush size={16} aria-hidden />
      </ToolButton>
      <Menu
        trigger="text"
        appearance="field"
        align="start"
        minWidth={176}
        label={t("chrome.zoomValue", { value: Math.round(zoom * 100) })}
        items={[
          { id: "fit", label: t("chrome.zoomFit"), onSelect: () => fitSheet(setZoom) },
          ...zoomSteps.map((step) => ({
            id: `zoom-${step}`,
            label: t("chrome.zoomValue", { value: Math.round(step * 100) }),
            selected: Math.abs(zoom - step) < 0.011,
            onSelect: () => setZoom(step),
          })),
        ]}
      />
      <Gap />
      <Menu
        trigger="text"
        appearance="field"
        align="start"
        minWidth={220}
        label={styleLabel}
        disabled={!ready}
        items={textStyles.map((style) => ({
          id: style.id,
          label: t(style.labelKey),
          checked: Boolean(marks) && style.level === activeLevel,
          labelStyle: { fontFamily: readingFace, fontSize: style.size, fontWeight: style.weight },
          onSelect: () => {
            if (!style.level) editor?.chain().focus().setParagraph().run();
            else editor?.chain().focus().setHeading({ level: style.level }).run();
          },
        }))}
      />
      <Menu
        trigger="text"
        appearance="field"
        align="start"
        minWidth={220}
        label={activeFont.label}
        disabled={!ready}
        items={fontItems}
      />
      <Gap />
      <ToolButton label={t("compartments.bold")} pressed={marks?.bold} disabled={!ready} onClick={() => editor?.chain().focus().toggleBold().run()}>
        <Bold size={16} aria-hidden />
      </ToolButton>
      <ToolButton label={t("compartments.italic")} pressed={marks?.italic} disabled={!ready} onClick={() => editor?.chain().focus().toggleItalic().run()}>
        <Italic size={16} aria-hidden />
      </ToolButton>
      <ToolButton label={t("compartments.underline")} pressed={marks?.underline} disabled={!ready} onClick={() => editor?.chain().focus().toggleUnderline().run()}>
        <Underline size={16} aria-hidden />
      </ToolButton>
      <ToolButton label={t("chrome.strike")} pressed={marks?.strike} disabled={!ready} onClick={() => editor?.chain().focus().toggleStrike().run()}>
        <Strikethrough size={16} aria-hidden />
      </ToolButton>
      <FontSizeControl editor={editor} ready={ready} size={marks?.fontSize ?? null} />
      <Menu
        align="start"
        minWidth={320}
        label={t("chrome.lineSpacing")}
        disabled={!ready}
        triggerContent={<LineSpacingIcon />}
        items={lineSpacingItems(t, editor, marks)}
      />
      <ToolButton
        label={t("chrome.superscript")}
        pressed={marks?.superscript}
        disabled={!ready}
        onClick={() => editor?.chain().focus().toggleMark("superscript").run()}
      >
        <Superscript size={16} aria-hidden />
      </ToolButton>
      <ToolButton
        label={t("chrome.subscript")}
        pressed={marks?.subscript}
        disabled={!ready}
        onClick={() => editor?.chain().focus().toggleMark("subscript").run()}
      >
        <Subscript size={16} aria-hidden />
      </ToolButton>
      <ToolButton label={t("chrome.clear")} disabled={!ready} onClick={() => editor?.chain().focus().unsetAllMarks().clearNodes().run()}>
        <RemoveFormatting size={16} aria-hidden />
      </ToolButton>
      <Gap />
      <ToolButton label={t("chrome.outdent")} disabled={!ready || !marks?.canLift} onClick={() => editor?.chain().focus().liftListItem(listKind).run()}>
        <IndentDecrease size={16} aria-hidden />
      </ToolButton>
      <ToolButton label={t("chrome.indent")} disabled={!ready || !marks?.canSink} onClick={() => editor?.chain().focus().sinkListItem(listKind).run()}>
        <IndentIncrease size={16} aria-hidden />
      </ToolButton>
      <Gap />
      <ToolButton label={t("compartments.bulletList")} pressed={marks?.bullet} disabled={!ready} onClick={() => editor?.chain().focus().toggleBulletList().run()}>
        <List size={16} aria-hidden />
      </ToolButton>
      <ToolButton label={t("compartments.orderedList")} pressed={marks?.ordered} disabled={!ready} onClick={() => editor?.chain().focus().toggleOrderedList().run()}>
        <ListOrdered size={16} aria-hidden />
      </ToolButton>
      <ToolButton label={t("chrome.taskList")} pressed={marks?.task} disabled={!ready} onClick={() => editor?.chain().focus().toggleTaskList().run()}>
        <ListChecks size={16} aria-hidden />
      </ToolButton>
      <Gap />
      <Menu
        align="start"
        label={t("chrome.align")}
        disabled={!ready}
        triggerContent={<AlignIcon size={16} />}
        items={[
          { id: "align-left", icon: <AlignLeft size={16} />, label: t("chrome.alignLeft"), checked: !marks?.align || marks.align === "left", onSelect: () => editor && applyAlign(editor, "left") },
          { id: "align-center", icon: <AlignCenter size={16} />, label: t("chrome.alignCenter"), checked: marks?.align === "center", onSelect: () => editor && applyAlign(editor, "center") },
          { id: "align-right", icon: <AlignRight size={16} />, label: t("chrome.alignRight"), checked: marks?.align === "right", onSelect: () => editor && applyAlign(editor, "right") },
          { id: "align-justify", icon: <AlignJustify size={16} />, label: t("chrome.alignJustify"), checked: marks?.align === "justify", onSelect: () => editor && applyAlign(editor, "justify") },
        ]}
      />
      <Menu
        align="start"
        label={t("chrome.textColor")}
        disabled={!ready}
        items={colorItems}
        triggerContent={
          <span className="flex items-center gap-0.5">
            <span className="flex w-4 flex-col items-center leading-none">
              <span className="font-serif text-[15px]">A</span>
              <span className="mt-px h-0.5 w-3.5 rounded-sm" style={{ backgroundColor: marks?.color ?? "#1c1915" }} />
            </span>
            <Pencil size={12} className="text-muted" aria-hidden />
          </span>
        }
      />
      <Menu
        align="start"
        label={t("chrome.highlight")}
        disabled={!ready}
        items={highlightItems}
        triggerContent={
          <span className="flex w-4 flex-col items-center leading-none">
            <Highlighter size={15} aria-hidden />
            <span className="mt-px h-0.5 w-3.5 rounded-sm" style={{ backgroundColor: marks?.highlight ?? "#e4efe8" }} />
          </span>
        }
      />
      <Gap />
      <ToolButton label={t("compartments.link")} pressed={marks?.link} disabled={!ready} onClick={() => editor && promptLink(editor, linkPrompt)}>
        <Link size={16} aria-hidden />
      </ToolButton>
      <ToolButton label={t("chrome.image")} disabled={!ready} onClick={() => editor && promptImage(editor, t("chrome.imagePrompt"))}>
        <ImageIcon size={16} aria-hidden />
      </ToolButton>
      <ToolButton label={t("chrome.comment")} disabled={!ready || !marks?.hasSelection} onClick={onComment}>
        <MessageSquare size={16} aria-hidden />
      </ToolButton>
      <ToolButton
        label={t("compartments.table")}
        disabled={!ready}
        onClick={() => editor?.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()}
      >
        <Table size={16} aria-hidden />
      </ToolButton>
      <ToolButton label={t("compartments.separator")} disabled={!ready} onClick={() => editor?.chain().focus().setHorizontalRule().run()}>
        <Minus size={16} aria-hidden />
      </ToolButton>
      <ToolButton label={t("compartments.quote")} pressed={marks?.quote} disabled={!ready} onClick={() => editor?.chain().focus().toggleBlockquote().run()}>
        <Quote size={16} aria-hidden />
      </ToolButton>
      <ToolButton label={t("compartments.code")} pressed={marks?.code} disabled={!ready} onClick={() => editor?.chain().focus().toggleCodeBlock().run()}>
        <Code size={16} aria-hidden />
      </ToolButton>
      <Menu trigger="text" align="end" label={t("chrome.more")} items={plus} />
    </div>
  );
}
