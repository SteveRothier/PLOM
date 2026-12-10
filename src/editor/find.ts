import type { Editor } from "@tiptap/core";
import type { Node as ProseNode } from "@tiptap/pm/model";

export function bodyMatchRanges(doc: ProseNode, query: string, caseSensitive = false) {
  const raw = query.trim();
  const needle = caseSensitive ? raw : raw.toLowerCase();
  const ranges: { from: number; to: number }[] = [];
  if (!needle) return ranges;
  const width = query.trim().length;
  doc.descendants((node, pos) => {
    if (!node.isText || !node.text) return;
    const text = caseSensitive ? node.text : node.text.toLowerCase();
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

export function replaceBody(editor: Editor, query: string, replacement: string, target: number | "all", caseSensitive = false) {
  const ranges = bodyMatchRanges(editor.state.doc, query, caseSensitive);
  const chosen = target === "all" ? [...ranges].reverse() : ranges[target] ? [ranges[target]] : [];
  if (chosen.length === 0) return false;
  let transaction = editor.state.tr;
  for (const range of chosen) transaction = transaction.insertText(replacement, range.from, range.to);
  editor.view.dispatch(transaction);
  return true;
}

export function selectBodyMatch(editor: Editor, query: string, index: number, caseSensitive = false) {
  const range = bodyMatchRanges(editor.state.doc, query, caseSensitive)[index];
  if (!range) return false;
  editor.chain().focus().setTextSelection(range).scrollIntoView().run();
  return true;
}
