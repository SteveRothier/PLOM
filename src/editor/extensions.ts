import { Extension } from "@tiptap/core";
import Color from "@tiptap/extension-color";
import Heading from "@tiptap/extension-heading";
import Highlight from "@tiptap/extension-highlight";
import { FigureImage } from "./figureImage";
import { fileBlock } from "./fileNode";
import { Placeholder } from "@tiptap/extension-placeholder";
import { TableKit } from "@tiptap/extension-table";
import TaskItem from "@tiptap/extension-task-item";
import TaskList from "@tiptap/extension-task-list";
import TextAlign from "@tiptap/extension-text-align";
import { TextStyle } from "@tiptap/extension-text-style";
import FontFamily from "@tiptap/extension-text-style/font-family";
import FontSize from "@tiptap/extension-text-style/font-size";
import { Plugin } from "@tiptap/pm/state";
import StarterKit from "@tiptap/starter-kit";
import { commentMark } from "./commentMark";
import { LineHeight } from "./lineHeight";
import { ParagraphSpacing } from "./spacing";
import { ficheBlock, ideaBlock, sectionBlock } from "./pageNodes";
import { Subscript, Superscript } from "./scriptMarks";

const HeadingWithId = Heading.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      id: {
        default: null,
        parseHTML: (element) => element.getAttribute("data-block-id"),
        renderHTML: (attributes) => (attributes.id ? { "data-block-id": attributes.id } : {}),
      },
    };
  },
}).configure({ levels: [1, 2, 3, 4, 5] });

const HeadingIds = Extension.create({
  name: "headingIds",
  addProseMirrorPlugins() {
    return [
      new Plugin({
        appendTransaction: (transactions, _old, state) => {
          if (!transactions.some((transaction) => transaction.docChanged)) return null;
          const tr = state.tr;
          let changed = false;
          state.doc.descendants((node, pos) => {
            if (node.type.name === "heading" && !node.attrs.id) {
              tr.setNodeMarkup(pos, undefined, { ...node.attrs, id: crypto.randomUUID() });
              changed = true;
            }
          });
          return changed ? tr : null;
        },
      }),
    ];
  },
});

export function editorExtensions(placeholder: string, history = true) {
  return [
    StarterKit.configure({
      ...(history ? {} : { undoRedo: false }),
      heading: false,
      link: {
        openOnClick: false,
        autolink: true,
        defaultProtocol: "https",
      },
    }),
    HeadingWithId,
    HeadingIds,
    sectionBlock,
    ideaBlock,
    ficheBlock,
    commentMark,
    TextStyle,
    FontFamily,
    FontSize,
    LineHeight,
    ParagraphSpacing,
    Superscript,
    Subscript,
    Color,
    Highlight.configure({ multicolor: true }),
    TextAlign.configure({ types: ["heading", "paragraph"] }),
    TaskList,
    TaskItem.configure({ nested: true }),
    FigureImage,
    fileBlock,
    Placeholder.configure({
      placeholder,
      emptyEditorClass: "is-editor-empty",
    }),
    TableKit.configure({
      table: { resizable: false },
    }),
  ];
}
