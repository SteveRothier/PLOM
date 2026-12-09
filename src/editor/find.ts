import type { Editor } from "@tiptap/core";
import type { Node as ProseNode } from "@tiptap/pm/model";

export function bodyMatchRanges(doc: ProseNode, query: string) {
  const needle = query.trim().toLowerCase();
  const ranges: { from: number; to: number }[] = [];
  if (!needle) return ranges;
  const width = query.trim().length;
  doc.descendants((node, pos) => {
    if (!node.isText || !node.text) return;
    const text = node.text.toLowerCase();
    let from = 0;
    while (from < text.length) {
      const at = text.indexOf(needle, from);
      if (at < 0) break;
      ranges.push({ from: pos + at, to: pos + at + width });
      from = at + needle.length;
    }
  });
  return ranges;
}

export function replaceBody(editor: Editor, query: string, replacement: string, target: number | "all") {
  const ranges = bodyMatchRanges(editor.state.doc, query);
  const chosen = target === "all" ? [...ranges].reverse() : ranges[target] ? [ranges[target]] : [];
  if (chosen.length === 0) return false;
  let transaction = editor.state.tr;
  for (const range of chosen) transaction = transaction.insertText(replacement, range.from, range.to);
  editor.view.dispatch(transaction);
  return true;
}

export function selectBodyMatch(editor: Editor, query: string, index: number) {
  const range = bodyMatchRanges(editor.state.doc, query)[index];
  if (!range) return false;
  editor.chain().focus().setTextSelection(range).scrollIntoView().run();
  return true;
}
