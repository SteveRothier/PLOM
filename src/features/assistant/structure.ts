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
  return sections.flatMap((section) => {
    const lines = section.body
      .split("\n")
      .map((line) => line.trim())
      .filter((line) => line.length > 0);
    const nodes: JSONContent[] = [headingNode(section.title, 2)];
    const [first, ...rest] = lines;
    if (first && first.length <= 60 && rest.length > 0) {
      nodes.push(headingNode(first, 3));
      rest.forEach((line) => nodes.push(paragraphNode(line)));
    } else {
      lines.forEach((line) => nodes.push(paragraphNode(line)));
    }
    if (nodes.length === 1) nodes.push({ type: "paragraph" });
    return nodes;
  });
}

function headingNode(text: string, level: number): JSONContent {
  return { type: "heading", attrs: { id: crypto.randomUUID(), level }, content: [{ type: "text", text }] };
}

function paragraphNode(text: string): JSONContent {
  return { type: "paragraph", content: [{ type: "text", text }] };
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
