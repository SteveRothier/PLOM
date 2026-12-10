import type { Editor } from "@tiptap/react";
import { safeHttpUrl } from "../lib/httpUrl";

const dropped = "script, style, iframe, object, embed, link, meta, form, svg, base";

export function sanitizePastedHtml(source: string) {
  const document = new DOMParser().parseFromString(source, "text/html");
  document.querySelectorAll(dropped).forEach((node) => node.remove());
  for (const node of [...document.body.querySelectorAll("*")]) {
    if (!node.isConnected) continue;
    for (const attr of [...node.attributes]) {
      const name = attr.name.toLowerCase();
      if (name.startsWith("on") || name === "data-comment-id" || name === "srcset") node.removeAttribute(attr.name);
    }
    if (node.tagName === "IMG") {
      const src = safeHttpUrl(node.getAttribute("src"));
      if (!src) node.remove();
      else node.setAttribute("src", src);
      continue;
    }
    if (node.tagName === "A") {
      const href = safeHttpUrl(node.getAttribute("href"));
      if (!href) unwrap(node);
      else node.setAttribute("href", href);
      continue;
    }
    if (node.tagName === "H6") rename(node, "h5");
  }
  return document.body.innerHTML;
}

function unwrap(node: Element) {
  const parent = node.parentNode;
  if (!parent) return;
  while (node.firstChild) parent.insertBefore(node.firstChild, node);
  node.remove();
}

function rename(node: Element, tag: string) {
  const next = node.ownerDocument.createElement(tag);
  while (node.firstChild) next.appendChild(node.firstChild);
  for (const attr of [...node.attributes]) next.setAttribute(attr.name, attr.value);
  node.replaceWith(next);
}

function insertPlain(editor: Editor, text: string) {
  editor
    .chain()
    .focus()
    .command(({ tr }) => {
      tr.insertText(text);
      return true;
    })
    .run();
}

export async function pasteFromClipboard(editor: Editor, mode: "rich" | "plain") {
  if (mode === "plain") {
    insertPlain(editor, await navigator.clipboard.readText());
    return;
  }
  let text = "";
  let sawText = false;
  try {
    text = await navigator.clipboard.readText();
    sawText = true;
  } catch {
    text = "";
  }
  let html: string | null = null;
  try {
    const items = await navigator.clipboard.read();
    for (const item of items) {
      if (!item.types.includes("text/html")) continue;
      html = await (await item.getType("text/html")).text();
    }
  } catch {
    html = null;
  }
  if (!sawText && html === null) throw new Error("clipboard");
  const clean = html ? sanitizePastedHtml(html).trim() : "";
  if (clean) {
    editor.chain().focus().insertContent(clean).run();
    return;
  }
  insertPlain(editor, text);
}
