import type { JSONContent } from "@tiptap/core";
import type { Editor } from "@tiptap/react";
import { create } from "zustand";

export type StructureSection = { title: string; body: string };

type State = {
  sections: StructureSection[] | null;
  range: { from: number; to: number } | null;
  propose: (sections: StructureSection[], range: { from: number; to: number } | null) => void;
  close: () => void;
};

export const useStructureUi = create<State>((set) => ({
  sections: null,
  range: null,
  propose: (sections, range) => set({ sections, range }),
  close: () => set({ sections: null, range: null }),
}));

export function sectionsFromText(text: string): StructureSection[] {
  return text
    .split(/\n{2,}/)
    .map((chunk) => chunk.trim())
    .filter(Boolean)
    .map((chunk) => {
      const lines = chunk
        .split("\n")
        .map((line) => line.trim())
        .filter(Boolean);
      const first = lines[0] ?? "Section";
      const rest = lines.slice(1);
      if (first.length <= 60 && rest.length > 0) return { title: first, body: rest.join("\n") };
      const title = first.length > 48 ? `${first.slice(0, 48).trim()}…` : first;
      return { title, body: chunk };
    });
}

export function sectionContent(sections: StructureSection[]): JSONContent[] {
  return sections.map((section) => ({
    type: "section",
    attrs: { id: crypto.randomUUID(), title: section.title, collapsed: false, fields: [] },
    content: (section.body.trim() ? section.body.split("\n") : [""]).map((line) => ({
      type: "paragraph",
      content: line.trim() ? [{ type: "text", text: line.trim() }] : [],
    })),
  }));
}

export function openStructure(editor: Editor) {
  const { from, to, empty } = editor.state.selection;
  const text = empty
    ? editor.state.doc.textBetween(0, editor.state.doc.content.size, "\n\n")
    : editor.state.doc.textBetween(from, to, "\n\n");
  const sections = sectionsFromText(text);
  if (sections.length === 0) return;
  useStructureUi.getState().propose(sections, empty ? null : { from, to });
}

export function applyStructure(editor: Editor, sections: StructureSection[], range: { from: number; to: number } | null) {
  const content = sectionContent(sections);
  if (range) {
    editor.chain().focus().insertContentAt({ from: range.from, to: range.to }, content).run();
    return;
  }
  editor.chain().focus().selectAll().insertContent(content).run();
}
