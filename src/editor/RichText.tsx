import { useEffect, useRef, useState, type ReactNode } from "react";
import { EditorContent, useEditor, useEditorState, type Editor } from "@tiptap/react";
import {
  Bold,
  Code,
  Italic,
  Link,
  List,
  ListOrdered,
  MessageSquare,
  Quote,
  Strikethrough,
  Underline,
} from "lucide-react";
import type { JSONContent } from "@tiptap/core";
import { Collaboration } from "@tiptap/extension-collaboration";
import { CollaborationCaret } from "@tiptap/extension-collaboration-caret";
import type { Awareness } from "y-protocols/awareness";
import type { Doc as YDoc } from "yjs";
import { useTranslation } from "react-i18next";
import { useCommentUi } from "../features/comments/draft";
import { FloatingMenu, Menu, menuPanelClass, useNarrowMenu, type MenuItem } from "../components/ui/Menu";
import { applyFontSize, applyHighlight, applyLineHeight, applyTextColor, promptImage, promptLink } from "./commands";
import { contextAt } from "./contextMenu";
import { openStructure } from "../features/assistant/structure";
import { fontSizes, highlightColors, lineHeights, textColors } from "./palette";
import { emptyBlock } from "../lib/page";
import { editorExtensions } from "./extensions";
import { textStyles } from "./headings";
import { sanitizePastedHtml } from "./paste";
import { bodyMatchRanges } from "./find";
import { useEditorSession } from "./session";
import { useUiStore } from "../stores/uiStore";

export type SlashCreate = "section" | "idea" | "fiche";

type SlashHit = {
  top: number;
  left: number;
  query: string;
  from: number;
  to: number;
};

type Command = {
  id: string;
  label: string;
  stayOpen?: boolean;
  disabled?: boolean;
  run: (editor: Editor, range: { from: number; to: number }) => void;
};

type SlashTemplate = { id: string; title: string };

export type RichTextCollab = {
  document: YDoc;
  awareness: Awareness;
  user: { name: string; color: string };
};

type Props = {
  initialContent: JSONContent;
  editable: boolean;
  placeholder: string;
  label?: string;
  compartmentId?: string;
  templates?: SlashTemplate[];
  onChange: (content: JSONContent) => void;
  onCreateCompartment: (type: SlashCreate) => void;
  onInsertTemplate?: (templateId: string) => void;
  onInsertFile?: () => void;
  focusEndToken?: number;
  collaboration?: RichTextCollab | null;
};

function moveCommand(current: number, list: Command[], direction: 1 | -1) {
  if (list.length === 0 || list.every((command) => command.disabled)) return current;
  let index = current;
  for (let step = 0; step < list.length; step += 1) {
    index = (index + direction + list.length) % list.length;
    if (!list[index]?.disabled) return index;
  }
  return current;
}

function slashRange(editor: Editor): { from: number; to: number; query: string } | null {
  const { selection } = editor.state;
  if (!selection.empty) return null;
  const { $from } = selection;
  if (!$from.parent.isTextblock) return null;
  const text = $from.parent.textBetween(0, $from.parent.content.size, undefined, "\ufffc");
  const match = text.match(/^\/([^\n]*)$/);
  if (!match) return null;
  return { from: $from.start(), to: $from.end(), query: match[1] ?? "" };
}

export function RichText({
  initialContent,
  editable,
  placeholder,
  label,
  compartmentId,
  templates = [],
  onChange,
  onCreateCompartment,
  onInsertTemplate,
  onInsertFile,
  focusEndToken = 0,
  collaboration = null,
}: Props) {
  const { t } = useTranslation();
  const spellcheck = useUiStore((state) => state.spellcheck);
  const onChangeRef = useRef(onChange);
  const onCreateRef = useRef(onCreateCompartment);
  const onTemplateRef = useRef(onInsertTemplate);
  const onFileRef = useRef(onInsertFile);
  const narrow = useNarrowMenu();
  const editorRef = useRef<Editor | null>(null);
  const lastSerialized = useRef(JSON.stringify(initialContent));
  const slashRef = useRef<SlashHit | null>(null);
  const commandsRef = useRef<Command[]>([]);
  const modeRef = useRef<"commands" | "templates">("commands");
  const indexRef = useRef(0);
  const [slash, setSlash] = useState<SlashHit | null>(null);
  const [slashMode, setSlashMode] = useState<"commands" | "templates">("commands");
  const [activeIndex, setActiveIndex] = useState(0);
  const [bar, setBar] = useState<{ top: number; left: number } | null>(null);
  const [context, setContext] = useState<{ top: number; left: number; items: MenuItem[] } | null>(null);
  onChangeRef.current = onChange;
  onCreateRef.current = onCreateCompartment;
  onTemplateRef.current = onInsertTemplate;
  onFileRef.current = onInsertFile;
  modeRef.current = slashMode;

  const commands: Command[] = [
    {
      id: "section",
      label: t("compartments.section"),
      run: (editor, range) => {
        editor.chain().focus().deleteRange(range).insertContent(emptyBlock("section", t("compartments.defaultName"))).run();
      },
    },
    {
      id: "idea",
      label: t("compartments.idea"),
      run: (editor, range) => {
        editor.chain().focus().deleteRange(range).insertContent(emptyBlock("idea", t("compartments.defaultName"))).run();
      },
    },
    {
      id: "fiche",
      label: t("compartments.fiche"),
      run: (editor, range) => {
        editor.chain().focus().deleteRange(range).insertContent(emptyBlock("fiche", t("compartments.defaultName"))).run();
      },
    },
    {
      id: "list",
      label: t("compartments.list"),
      run: (editor, range) => {
        editor.chain().focus().deleteRange(range).toggleBulletList().run();
      },
    },
    {
      id: "table",
      label: t("compartments.table"),
      run: (editor, range) => {
        editor.chain().focus().deleteRange(range).insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run();
      },
    },
    {
      id: "rule",
      label: t("compartments.separator"),
      run: (editor, range) => {
        editor.chain().focus().deleteRange(range).setHorizontalRule().run();
      },
    },
    ...textStyles
      .filter((style) => style.level)
      .map((style) => ({
        id: style.id,
        label: t(style.labelKey),
        run: (editor: Editor, range: { from: number; to: number }) => {
          if (!style.level) return;
          editor.chain().focus().deleteRange(range).setHeading({ level: style.level }).run();
        },
      })),
    {
      id: "paragraph",
      label: t("chrome.paragraph"),
      run: (editor, range) => {
        editor.chain().focus().deleteRange(range).setParagraph().run();
      },
    },
    {
      id: "ordered",
      label: t("compartments.orderedList"),
      run: (editor, range) => {
        editor.chain().focus().deleteRange(range).toggleOrderedList().run();
      },
    },
    {
      id: "quote",
      label: t("compartments.quote"),
      run: (editor, range) => {
        editor.chain().focus().deleteRange(range).toggleBlockquote().run();
      },
    },
    {
      id: "code",
      label: t("compartments.code"),
      run: (editor, range) => {
        editor.chain().focus().deleteRange(range).toggleCodeBlock().run();
      },
    },
    {
      id: "link",
      label: t("compartments.link"),
      run: (editor, range) => {
        editor.chain().focus().deleteRange(range).run();
        promptLink(editor, t("compartments.linkPrompt"));
      },
    },
    {
      id: "image",
      label: t("chrome.image"),
      run: (editor, range) => {
        editor.chain().focus().deleteRange(range).run();
        promptImage(editor, t("chrome.imagePrompt"));
      },
    },
    {
      id: "tasks",
      label: t("chrome.taskList"),
      run: (editor, range) => {
        editor.chain().focus().deleteRange(range).toggleTaskList().run();
      },
    },
    {
      id: "file",
      label: t("chrome.file"),
      run: (editor, range) => {
        editor.chain().focus().deleteRange(range).run();
        onFileRef.current?.();
      },
    },
    {
      id: "ai",
      label: t("chrome.aiStructure"),
      run: (editor, range) => {
        editor.chain().focus().deleteRange(range).run();
        openStructure(editor);
      },
    },
    ...(templates.length > 0
      ? [
          {
            id: "template",
            label: t("templates.slash"),
            stayOpen: true,
            run: (editor: Editor, range: { from: number; to: number }) => {
              editor.chain().focus().deleteRange(range).insertContent("/").run();
              setSlashMode("templates");
            },
          },
        ]
      : []),
  ];
  const templateCommands: Command[] = templates.map((template) => ({
    id: `template:${template.id}`,
    label: template.title,
    run: (editor, range) => {
      editor.chain().focus().deleteRange(range).run();
      setSlashMode("commands");
      onTemplateRef.current?.(template.id);
    },
  }));
  const query = slash?.query.toLowerCase() ?? "";
  const visible =
    slashMode === "templates"
      ? templateCommands.filter((command) => command.label.toLowerCase().includes(query))
      : [
          ...commands.filter((command) => command.label.toLowerCase().includes(query)),
          ...(query
            ? templateCommands.filter((command) => command.label.toLowerCase().includes(query))
            : []),
        ];
  commandsRef.current = visible;
  slashRef.current = slash;

  const editor = useEditor({
    extensions: collaboration
      ? [
          ...editorExtensions(placeholder, false),
          Collaboration.configure({ document: collaboration.document }),
          CollaborationCaret.configure({
            provider: { awareness: collaboration.awareness },
            user: collaboration.user,
          }),
        ]
      : editorExtensions(placeholder),
    content: collaboration ? undefined : initialContent,
    editable,
    immediatelyRender: true,
    editorProps: {
      attributes: {
        class: "tiptap",
        "aria-label": label || placeholder,
      },
      transformPastedHTML: (html) => sanitizePastedHtml(html),
      handleClick: (_view, _pos, event) => {
        const target = event.target;
        if (!(target instanceof Element)) return false;
        const id = target.closest("[data-comment-id]")?.getAttribute("data-comment-id");
        if (!id) return false;
        useCommentUi.getState().focus(id);
        useUiStore.getState().revealSide("comments");
        return false;
      },
      handleKeyDown: (_view, event) => {
        const current = slashRef.current;
        const list = commandsRef.current;
        if (!current || list.length === 0) return false;
        if (event.key === "ArrowDown") {
          indexRef.current = moveCommand(indexRef.current, list, 1);
          setActiveIndex(indexRef.current);
          return true;
        }
        if (event.key === "ArrowUp") {
          indexRef.current = moveCommand(indexRef.current, list, -1);
          setActiveIndex(indexRef.current);
          return true;
        }
        if (event.key === "Enter") {
          const command = list[indexRef.current] ?? list[0];
          if (!command || command.disabled) return false;
          event.preventDefault();
          command.run(editorRef.current as Editor, { from: current.from, to: current.to });
          return true;
        }
        if (event.key === "Escape") {
          if (modeRef.current === "templates") {
            setSlashMode("commands");
            return true;
          }
          setSlash(null);
          return true;
        }
        return false;
      },
    },
    onUpdate: ({ editor: current }) => {
      const serialized = JSON.stringify(current.getJSON());
      if (serialized === lastSerialized.current) return;
      lastSerialized.current = serialized;
      onChangeRef.current(current.getJSON());
    },
  });

  editorRef.current = editor;

  useEffect(() => {
    editor?.setEditable(editable);
  }, [editor, editable]);

  useEffect(() => {
    if (!editor) return;
    editor.view.dom.setAttribute("spellcheck", spellcheck ? "true" : "false");
  }, [editor, spellcheck]);

  useEffect(() => {
    if (!editor || !compartmentId) return;
    useEditorSession.getState().register(compartmentId, editor);
    const applyPending = () => {
      const pending = useEditorSession.getState().pending;
      if (!pending || pending.compartmentId !== compartmentId) return;
      const range = bodyMatchRanges(editor.state.doc, pending.query)[pending.index];
      if (!range) return;
      useEditorSession.getState().takePending(compartmentId);
      editor.chain().focus().setTextSelection(range).scrollIntoView().run();
    };
    applyPending();
    editor.on("update", applyPending);
    return () => {
      editor.off("update", applyPending);
      useEditorSession.getState().unregister(compartmentId);
    };
  }, [editor, compartmentId]);

  useEffect(() => {
    if (!focusEndToken || !editor || editor.isDestroyed) return;
    editor.commands.focus("end");
  }, [focusEndToken, editor]);

  useEffect(() => {
    if (!editor) return;
    const update = () => {
      const range = editable ? slashRange(editor) : null;
      if (!range) {
        if (modeRef.current === "templates") setSlashMode("commands");
        if (slashRef.current) {
          setSlash(null);
          indexRef.current = 0;
          setActiveIndex(0);
        }
      } else {
        const coords = editor.view.coordsAtPos(editor.state.selection.from);
        const next = { ...range, top: coords.bottom + 6, left: coords.left };
        const previous = slashRef.current;
        if (!previous || previous.query !== next.query || previous.from !== next.from) {
          indexRef.current = 0;
          setActiveIndex(0);
        }
        setSlash(next);
      }

      const { from, to } = editor.state.selection;
      if (from === to || range) {
        setBar(null);
        return;
      }
      const selection = window.getSelection();
      if (!selection || selection.rangeCount === 0 || selection.isCollapsed) {
        setBar(null);
        return;
      }
      const rect = selection.getRangeAt(0).getBoundingClientRect();
      if (rect.width === 0 && rect.height === 0) {
        setBar(null);
        return;
      }
      const barWidth = narrow ? 280 : 520;
      const left = Math.max(8, Math.min(rect.left, window.innerWidth - barWidth - 8));
      const above = rect.top - 46;
      const top = above < 8 ? Math.min(rect.bottom + 8, window.innerHeight - 46) : above;
      setBar({ top, left });
    };
    editor.on("selectionUpdate", update);
    editor.on("transaction", update);
    return () => {
      editor.off("selectionUpdate", update);
      editor.off("transaction", update);
    };
  }, [editor, editable, narrow]);

  const marks = useEditorState({
    editor,
    selector: (snapshot) => {
      if (!snapshot.editor) return null;
      return {
        bold: snapshot.editor.isActive("bold"),
        italic: snapshot.editor.isActive("italic"),
        underline: snapshot.editor.isActive("underline"),
        heading1: snapshot.editor.isActive("heading", { level: 1 }),
        heading: snapshot.editor.isActive("heading", { level: 2 }),
        subheading: snapshot.editor.isActive("heading", { level: 3 }),
        heading2: snapshot.editor.isActive("heading", { level: 4 }),
        heading3: snapshot.editor.isActive("heading", { level: 5 }),
        bullet: snapshot.editor.isActive("bulletList"),
        ordered: snapshot.editor.isActive("orderedList"),
        quote: snapshot.editor.isActive("blockquote"),
        code: snapshot.editor.isActive("codeBlock"),
        link: snapshot.editor.isActive("link"),
        strike: snapshot.editor.isActive("strike"),
      };
    },
  });

  function pick(command: Command) {
    if (command.disabled) return;
    const current = slashRef.current;
    if (!editor || !current) return;
    command.run(editor, { from: current.from, to: current.to });
    if (!command.stayOpen) setSlash(null);
  }

  function toggleLink() {
    if (!editor) return;
    promptLink(editor, t("compartments.linkPrompt"));
  }

  function beginComment() {
    if (!editor) return;
    const { from, to } = editor.state.selection;
    if (from === to) return;
    const quote = editor.state.doc.textBetween(from, to, " ").trim();
    if (!quote) return;
    useCommentUi.getState().start({ quote, from, to });
    useUiStore.getState().revealSide("comments");
  }

  useEffect(() => {
    if (!editor) return;
    const onMenu = (event: MouseEvent) => {
      event.preventDefault();
      const next = contextAt(editor, { left: event.clientX, top: event.clientY }, t, beginComment);
      setContext(next ? { top: next.anchor.top, left: next.anchor.left, items: next.items } : null);
    };
    editor.view.dom.addEventListener("contextmenu", onMenu);
    return () => editor.view.dom.removeEventListener("contextmenu", onMenu);
  }, [editor, t]);

  return (
    <div className="relative flex min-h-full flex-1 flex-col">
      <EditorContent editor={editor} className="flex min-h-full flex-1 flex-col" />
      {bar && editor && marks ? (
        <SelectionBar
          editor={editor}
          marks={marks}
          editable={editable}
          narrow={narrow}
          top={bar.top}
          left={bar.left}
          onLink={toggleLink}
          onComment={beginComment}
        />
      ) : null}
      {context ? (
        <FloatingMenu
          label={t("chrome.context")}
          items={context.items}
          anchor={{ top: context.top, left: context.left, width: 0, height: 0 }}
          onClose={() => setContext(null)}
        />
      ) : null}
      {slash && visible.length > 0 ? (
        <div
          className={`fixed w-64 ${menuPanelClass}`}
          style={{ top: slash.top, left: Math.max(8, Math.min(slash.left, window.innerWidth - 272)) }}
          role="listbox"
          aria-label={t("compartments.slashLabel")}
        >
          {visible.map((command, index) => (
            <button
              key={command.id}
              type="button"
              role="option"
              aria-selected={index === activeIndex}
              aria-disabled={command.disabled || undefined}
              disabled={command.disabled}
              className={`block w-full truncate rounded-sm px-2 py-1.5 text-left text-sm disabled:cursor-not-allowed ${
                command.disabled
                  ? "text-muted"
                  : index === activeIndex
                    ? "bg-accent-soft text-accent"
                    : "text-ink hover:bg-ink/5"
              }`}
              onMouseDown={(event) => {
                event.preventDefault();
                pick(command);
              }}
            >
              {command.label}
            </button>
          ))}
        </div>
      ) : null}
      {slash && visible.length === 0 ? (
        <div className={`fixed w-64 px-2 py-1.5 text-sm text-muted ${menuPanelClass}`} style={{ top: slash.top, left: slash.left }}>
          {t("compartments.noCommand")}
        </div>
      ) : null}
    </div>
  );
}

function SelectionBar({
  editor,
  marks,
  editable,
  narrow,
  top,
  left,
  onLink,
  onComment,
}: {
  editor: Editor;
  marks: {
    bold: boolean;
    italic: boolean;
    underline: boolean;
    strike: boolean;
    heading1: boolean;
    heading: boolean;
    subheading: boolean;
    heading2: boolean;
    heading3: boolean;
    bullet: boolean;
    ordered: boolean;
    quote: boolean;
    code: boolean;
    link: boolean;
  };
  editable: boolean;
  narrow: boolean;
  top: number;
  left: number;
  onLink: () => void;
  onComment: () => void;
}) {
  const { t } = useTranslation();
  const plus: MenuItem[] = [
    ...textStyles.map((style) => ({
      id: `style-${style.id}`,
      label: t(style.labelKey),
      labelStyle: { fontFamily: "var(--font-reading)", fontSize: style.size, fontWeight: style.weight },
      checked:
        style.level === 1
          ? marks.heading1
          : style.level === 2
            ? marks.heading
            : style.level === 3
              ? marks.subheading
              : style.level === 4
                ? marks.heading2
                : style.level === 5
                  ? marks.heading3
                  : !marks.heading1 && !marks.heading && !marks.subheading && !marks.heading2 && !marks.heading3,
      disabled: !editable,
      onSelect: () => {
        if (!style.level) editor.chain().focus().setParagraph().run();
        else editor.chain().focus().setHeading({ level: style.level }).run();
      },
    })),
    { id: "sep-styles", separator: true },
    ...(narrow
      ? [
          { id: "bullet", label: t("compartments.bulletList"), disabled: !editable, onSelect: () => editor.chain().focus().toggleBulletList().run() },
          { id: "ordered", label: t("compartments.orderedList"), disabled: !editable, onSelect: () => editor.chain().focus().toggleOrderedList().run() },
          { id: "link", label: t("compartments.link"), disabled: !editable, onSelect: onLink },
          { id: "quote", label: t("compartments.quote"), disabled: !editable, onSelect: () => editor.chain().focus().toggleBlockquote().run() },
          { id: "code", label: t("compartments.code"), disabled: !editable, onSelect: () => editor.chain().focus().toggleCodeBlock().run() },
          { id: "sep-narrow", separator: true },
        ]
      : []),
    {
      id: "color",
      label: t("chrome.textColor"),
      disabled: !editable,
      children: textColors.map((color) => ({
        id: `color-${color.id}`,
        label: t(`chrome.color.${color.id}`),
        onSelect: () => applyTextColor(editor, color.value),
      })),
    },
    {
      id: "highlight",
      label: t("chrome.highlight"),
      disabled: !editable,
      children: highlightColors.map((color) => ({
        id: `highlight-${color.id}`,
        label: t(`chrome.highlightColor.${color.id}`),
        onSelect: () => applyHighlight(editor, color.value),
      })),
    },
    {
      id: "size",
      label: t("chrome.fontSize"),
      disabled: !editable,
      children: fontSizes.map((size) => ({
        id: `size-${size}`,
        label: size.replace("px", ""),
        onSelect: () => applyFontSize(editor, size),
      })),
    },
    {
      id: "line",
      label: t("chrome.lineHeight"),
      disabled: !editable,
      children: lineHeights.map((value) => ({
        id: `line-${value}`,
        label: value.replace(".", ","),
        onSelect: () => applyLineHeight(editor, value),
      })),
    },
    { id: "sup", label: t("chrome.superscript"), disabled: !editable, onSelect: () => editor.chain().focus().toggleMark("superscript").run() },
    { id: "sub", label: t("chrome.subscript"), disabled: !editable, onSelect: () => editor.chain().focus().toggleMark("subscript").run() },
  ];

  return (
    <div
      className="fixed z-30 flex max-w-[calc(100vw-1rem)] items-center gap-0.5 rounded-md border border-line bg-paper-raised p-1 shadow-[0_8px_24px_rgba(28,25,21,0.08)]"
      style={{ top, left }}
      role="toolbar"
      aria-label={t("compartments.format")}
      onMouseDown={(event) => event.preventDefault()}
    >
      {editable ? (
        <>
          <FormatButton label={t("compartments.bold")} pressed={marks.bold} onClick={() => editor.chain().focus().toggleBold().run()}>
            <Bold size={15} aria-hidden />
          </FormatButton>
          <FormatButton label={t("compartments.italic")} pressed={marks.italic} onClick={() => editor.chain().focus().toggleItalic().run()}>
            <Italic size={15} aria-hidden />
          </FormatButton>
          <FormatButton label={t("compartments.underline")} pressed={marks.underline} onClick={() => editor.chain().focus().toggleUnderline().run()}>
            <Underline size={15} aria-hidden />
          </FormatButton>
          <FormatButton label={t("chrome.strike")} pressed={marks.strike} onClick={() => editor.chain().focus().toggleStrike().run()}>
            <Strikethrough size={15} aria-hidden />
          </FormatButton>
          {narrow ? null : (
            <>
              <BarGap />
              <FormatButton label={t("chrome.heading1")} pressed={marks.heading1} onClick={() => editor.chain().focus().toggleHeading({ level: 1 }).run()}>
                <span className="px-0.5 text-xs font-medium">T1</span>
              </FormatButton>
              <FormatButton label={t("compartments.heading")} pressed={marks.heading} onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}>
                <span className="px-0.5 text-xs font-medium">T</span>
              </FormatButton>
              <FormatButton label={t("compartments.subheading")} pressed={marks.subheading} onClick={() => editor.chain().focus().toggleHeading({ level: 3 }).run()}>
                <span className="px-0.5 text-xs font-medium">St</span>
              </FormatButton>
              <FormatButton label={t("chrome.heading2")} pressed={marks.heading2} onClick={() => editor.chain().focus().toggleHeading({ level: 4 }).run()}>
                <span className="px-0.5 text-xs font-medium">T2</span>
              </FormatButton>
              <FormatButton label={t("chrome.heading3")} pressed={marks.heading3} onClick={() => editor.chain().focus().toggleHeading({ level: 5 }).run()}>
                <span className="px-0.5 text-xs font-medium">T3</span>
              </FormatButton>
              <FormatButton label={t("compartments.bulletList")} pressed={marks.bullet} onClick={() => editor.chain().focus().toggleBulletList().run()}>
                <List size={15} aria-hidden />
              </FormatButton>
              <FormatButton label={t("compartments.orderedList")} pressed={marks.ordered} onClick={() => editor.chain().focus().toggleOrderedList().run()}>
                <ListOrdered size={15} aria-hidden />
              </FormatButton>
              <BarGap />
              <FormatButton label={t("compartments.link")} pressed={marks.link} onClick={onLink}>
                <Link size={15} aria-hidden />
                <span className="pr-1 text-xs">{t("compartments.link")}</span>
              </FormatButton>
              <FormatButton label={t("compartments.quote")} pressed={marks.quote} onClick={() => editor.chain().focus().toggleBlockquote().run()}>
                <Quote size={15} aria-hidden />
                <span className="pr-1 text-xs">{t("compartments.quote")}</span>
              </FormatButton>
              <FormatButton label={t("compartments.code")} pressed={marks.code} onClick={() => editor.chain().focus().toggleCodeBlock().run()}>
                <Code size={15} aria-hidden />
                <span className="pr-1 text-xs">{t("compartments.code")}</span>
              </FormatButton>
            </>
          )}
          <BarGap />
        </>
      ) : null}
      <FormatButton label={t("chrome.comment")} pressed={false} onClick={onComment}>
        <MessageSquare size={15} aria-hidden />
      </FormatButton>
      {editable ? <Menu trigger="text" align="end" label={t("chrome.more")} items={plus} /> : null}
    </div>
  );
}

function BarGap() {
  return <span className="mx-0.5 h-4 w-px bg-line" aria-hidden />;
}

function FormatButton({
  label,
  pressed,
  onClick,
  children,
}: {
  label: string;
  pressed: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      aria-pressed={pressed}
      className={`inline-flex items-center gap-1 rounded-sm p-1.5 ${pressed ? "bg-accent-soft text-accent" : "text-ink hover:bg-ink/5"}`}
      onMouseDown={(event) => {
        event.preventDefault();
        onClick();
      }}
    >
      {children}
    </button>
  );
}
