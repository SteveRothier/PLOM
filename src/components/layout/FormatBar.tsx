import {
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  Bold,
  Code,
  Image as ImageIcon,
  IndentDecrease,
  IndentIncrease,
  Italic,
  Link,
  List,
  ListChecks,
  ListOrdered,
  Minus,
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
import { useTranslation } from "react-i18next";
import { applyAlign, applyFontSize, applyHighlight, applyLineHeight, applyTextColor, promptImage, promptLink, useActiveEditor } from "../../editor/commands";
import { fontSizes, highlightColors, lineHeights, textColors } from "../../editor/palette";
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

export function FormatBar({ editable, templates, onFind, onPrint, onInsert, onTemplate }: Props) {
  const { t } = useTranslation();
  const { editor, marks } = useActiveEditor();
  const zoom = useUiStore((state) => state.zoom);
  const setZoom = useUiStore((state) => state.setZoom);
  const ready = Boolean(editor) && editable;
  const style = marks?.h2 ? "h2" : marks?.h3 ? "h3" : "p";
  const styleLabel =
    style === "h2" ? t("compartments.heading") : style === "h3" ? t("compartments.subheading") : t("chrome.paragraph");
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
  const colorItems: MenuItem[] = [
    ...textColors.map((color) => ({
      id: `color-${color.id}`,
      label: t(`chrome.color.${color.id}`),
      onSelect: () => editor && applyTextColor(editor, color.value),
    })),
    { id: "clear-color", label: t("chrome.clearColor"), onSelect: () => editor && applyTextColor(editor, null) },
  ];
  const highlightItems: MenuItem[] = [
    ...highlightColors.map((color) => ({
      id: `highlight-${color.id}`,
      label: t(`chrome.highlightColor.${color.id}`),
      onSelect: () => editor && applyHighlight(editor, color.value),
    })),
    { id: "clear-highlight", label: t("chrome.clearHighlight"), onSelect: () => editor && applyHighlight(editor, null) },
  ];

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
      <Menu
        trigger="text"
        align="start"
        label={t("chrome.zoomValue", { value: Math.round(zoom * 100) })}
        items={zoomSteps.map((step) => ({
          id: `zoom-${step}`,
          label: t("chrome.zoomValue", { value: Math.round(step * 100) }),
          onSelect: () => setZoom(step),
        }))}
      />
      <Gap />
      <Menu
        trigger="text"
        align="start"
        label={styleLabel}
        disabled={!ready}
        items={[
          { id: "p", label: t("chrome.paragraph"), onSelect: () => editor?.chain().focus().setParagraph().run() },
          { id: "h2", label: t("compartments.heading"), onSelect: () => editor?.chain().focus().setHeading({ level: 2 }).run() },
          { id: "h3", label: t("compartments.subheading"), onSelect: () => editor?.chain().focus().setHeading({ level: 3 }).run() },
        ]}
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
      <Menu
        trigger="text"
        align="start"
        label={marks?.fontSize ? marks.fontSize.replace("px", "") : t("chrome.fontSize")}
        disabled={!ready}
        items={fontSizes.map((size) => ({
          id: `size-${size}`,
          label: size.replace("px", ""),
          onSelect: () => editor && applyFontSize(editor, size),
        }))}
      />
      <Menu
        trigger="text"
        align="start"
        label={marks?.lineHeight ? marks.lineHeight.replace(".", ",") : t("chrome.lineHeight")}
        disabled={!ready}
        items={lineHeights.map((value) => ({
          id: `line-${value}`,
          label: value.replace(".", ","),
          onSelect: () => editor && applyLineHeight(editor, value),
        }))}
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
      <ToolButton label={t("chrome.alignLeft")} pressed={marks?.align === "left"} disabled={!ready} onClick={() => editor && applyAlign(editor, "left")}>
        <AlignLeft size={16} aria-hidden />
      </ToolButton>
      <ToolButton label={t("chrome.alignCenter")} pressed={marks?.align === "center"} disabled={!ready} onClick={() => editor && applyAlign(editor, "center")}>
        <AlignCenter size={16} aria-hidden />
      </ToolButton>
      <ToolButton label={t("chrome.alignRight")} pressed={marks?.align === "right"} disabled={!ready} onClick={() => editor && applyAlign(editor, "right")}>
        <AlignRight size={16} aria-hidden />
      </ToolButton>
      <ToolButton label={t("chrome.alignJustify")} pressed={marks?.align === "justify"} disabled={!ready} onClick={() => editor && applyAlign(editor, "justify")}>
        <AlignJustify size={16} aria-hidden />
      </ToolButton>
      <Menu trigger="text" align="start" label={t("chrome.textColor")} disabled={!ready} items={colorItems} />
      <Menu trigger="text" align="start" label={t("chrome.highlight")} disabled={!ready} items={highlightItems} />
      <Gap />
      <ToolButton label={t("compartments.link")} pressed={marks?.link} disabled={!ready} onClick={() => editor && promptLink(editor, linkPrompt)}>
        <Link size={16} aria-hidden />
      </ToolButton>
      <ToolButton label={t("chrome.image")} disabled={!ready} onClick={() => editor && promptImage(editor, t("chrome.imagePrompt"))}>
        <ImageIcon size={16} aria-hidden />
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
