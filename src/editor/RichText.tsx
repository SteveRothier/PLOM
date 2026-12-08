import { useEffect, useRef, useState } from "react";
import { EditorContent, useEditor, useEditorState, type Editor } from "@tiptap/react";
import type { JSONContent } from "@tiptap/core";
import { useTranslation } from "react-i18next";
import { editorExtensions } from "./extensions";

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
  run: (editor: Editor, range: { from: number; to: number }) => void;
};

type SlashTemplate = { id: string; title: string };

type Props = {
  initialContent: JSONContent;
  editable: boolean;
  placeholder: string;
  templates?: SlashTemplate[];
  onChange: (content: JSONContent) => void;
  onCreateCompartment: (type: SlashCreate) => void;
  onInsertTemplate?: (templateId: string) => void;
  focusEndToken?: number;
};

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
  templates = [],
  onChange,
  onCreateCompartment,
  onInsertTemplate,
  focusEndToken = 0,
}: Props) {
  const { t } = useTranslation();
  const onChangeRef = useRef(onChange);
  const onCreateRef = useRef(onCreateCompartment);
  const onTemplateRef = useRef(onInsertTemplate);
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
  onChangeRef.current = onChange;
  onCreateRef.current = onCreateCompartment;
  onTemplateRef.current = onInsertTemplate;
  modeRef.current = slashMode;

  const commands: Command[] = [
    {
      id: "section",
      label: t("compartments.section"),
      run: (editor, range) => {
        editor.chain().focus().deleteRange(range).run();
        onCreateRef.current("section");
      },
    },
    {
      id: "idea",
      label: t("compartments.idea"),
      run: (editor, range) => {
        editor.chain().focus().deleteRange(range).run();
        onCreateRef.current("idea");
      },
    },
    {
      id: "fiche",
      label: t("compartments.fiche"),
      run: (editor, range) => {
        editor.chain().focus().deleteRange(range).run();
        onCreateRef.current("fiche");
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
    extensions: editorExtensions(placeholder),
    content: initialContent,
    editable,
    immediatelyRender: true,
    editorProps: {
      attributes: {
        class: "tiptap",
        "aria-label": placeholder,
      },
      handleKeyDown: (_view, event) => {
        const current = slashRef.current;
        const list = commandsRef.current;
        if (!current || list.length === 0) return false;
        if (event.key === "ArrowDown") {
          indexRef.current = (indexRef.current + 1) % list.length;
          setActiveIndex(indexRef.current);
          return true;
        }
        if (event.key === "ArrowUp") {
          indexRef.current = (indexRef.current - 1 + list.length) % list.length;
          setActiveIndex(indexRef.current);
          return true;
        }
        if (event.key === "Enter") {
          const command = list[indexRef.current] ?? list[0];
          if (!command) return false;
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
      if (!editable || from === to || range) {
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
      setBar({ top: Math.max(8, rect.top - 44), left: rect.left });
    };
    editor.on("selectionUpdate", update);
    editor.on("transaction", update);
    return () => {
      editor.off("selectionUpdate", update);
      editor.off("transaction", update);
    };
  }, [editor, editable]);

  const marks = useEditorState({
    editor,
    selector: (snapshot) => {
      if (!snapshot.editor) return null;
      return {
        bold: snapshot.editor.isActive("bold"),
        italic: snapshot.editor.isActive("italic"),
        underline: snapshot.editor.isActive("underline"),
        heading: snapshot.editor.isActive("heading", { level: 2 }),
        subheading: snapshot.editor.isActive("heading", { level: 3 }),
        bullet: snapshot.editor.isActive("bulletList"),
        ordered: snapshot.editor.isActive("orderedList"),
        quote: snapshot.editor.isActive("blockquote"),
        code: snapshot.editor.isActive("codeBlock"),
        link: snapshot.editor.isActive("link"),
      };
    },
  });

  function pick(command: Command) {
    const current = slashRef.current;
    if (!editor || !current) return;
    command.run(editor, { from: current.from, to: current.to });
    if (!command.stayOpen) setSlash(null);
  }

  function toggleLink() {
    if (!editor) return;
    const previous = editor.getAttributes("link").href;
    const url = window.prompt(t("compartments.linkPrompt"), typeof previous === "string" ? previous : "https://");
    if (url === null) return;
    if (url.trim() === "") {
      editor.chain().focus().unsetLink().run();
      return;
    }
    editor.chain().focus().extendMarkRange("link").setLink({ href: url.trim() }).run();
  }

  return (
    <div className="relative">
      <EditorContent editor={editor} />
      {bar && editor && marks ? (
        <div
          className="fixed z-30 flex max-w-[90vw] flex-wrap gap-1 rounded-xl border border-line bg-paper-raised p-1 shadow-lg"
          style={{ top: bar.top, left: bar.left }}
          role="toolbar"
          aria-label={t("compartments.format")}
        >
          <FormatButton label={t("compartments.bold")} pressed={marks.bold} onClick={() => editor.chain().focus().toggleBold().run()} />
          <FormatButton label={t("compartments.italic")} pressed={marks.italic} onClick={() => editor.chain().focus().toggleItalic().run()} />
          <FormatButton label={t("compartments.underline")} pressed={marks.underline} onClick={() => editor.chain().focus().toggleUnderline().run()} />
          <FormatButton label={t("compartments.heading")} pressed={marks.heading} onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()} />
          <FormatButton label={t("compartments.subheading")} pressed={marks.subheading} onClick={() => editor.chain().focus().toggleHeading({ level: 3 }).run()} />
          <FormatButton label={t("compartments.bulletList")} pressed={marks.bullet} onClick={() => editor.chain().focus().toggleBulletList().run()} />
          <FormatButton label={t("compartments.orderedList")} pressed={marks.ordered} onClick={() => editor.chain().focus().toggleOrderedList().run()} />
          <FormatButton label={t("compartments.quote")} pressed={marks.quote} onClick={() => editor.chain().focus().toggleBlockquote().run()} />
          <FormatButton label={t("compartments.code")} pressed={marks.code} onClick={() => editor.chain().focus().toggleCodeBlock().run()} />
          <FormatButton label={t("compartments.link")} pressed={marks.link} onClick={toggleLink} />
        </div>
      ) : null}
      {slash && visible.length > 0 ? (
        <div
          className="fixed z-30 w-72 rounded-xl border border-line bg-paper-raised p-1 shadow-lg"
          style={{ top: slash.top, left: slash.left }}
          role="listbox"
          aria-label={t("compartments.slashLabel")}
        >
          {visible.map((command, index) => (
            <button
              key={command.id}
              type="button"
              role="option"
              aria-selected={index === activeIndex}
              className={`block w-full truncate rounded-lg px-3 py-2 text-left text-sm ${index === activeIndex ? "bg-accent-soft text-accent" : "text-ink hover:bg-ink/5"}`}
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
        <div
          className="fixed z-30 w-72 rounded-xl border border-line bg-paper-raised px-3 py-2 text-sm text-muted shadow-lg"
          style={{ top: slash.top, left: slash.left }}
        >
          {t("compartments.noCommand")}
        </div>
      ) : null}
    </div>
  );
}

function FormatButton({
  label,
  pressed,
  onClick,
}: {
  label: string;
  pressed: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={pressed}
      className={`rounded-lg px-2 py-1 text-xs ${pressed ? "bg-accent-soft text-accent" : "text-ink hover:bg-ink/5"}`}
      onMouseDown={(event) => {
        event.preventDefault();
        onClick();
      }}
    >
      {label}
    </button>
  );
}
