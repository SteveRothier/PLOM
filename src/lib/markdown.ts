import type { JSONContent } from "@tiptap/core";
import { allowedAlignment, allowedFontFamily, allowedFontSize, allowedHighlight, allowedImageWidth, allowedLineHeight, allowedParagraphSpace, allowedTextColor } from "../editor/palette";
import type { FicheField } from "../types/compartments";
import type { Compartment } from "../types/compartments";
import { childrenOf } from "./compartments";
import { safeHttpUrl } from "./httpUrl";
import { isPageBlock } from "./page";

function linkHref(node: JSONContent) {
  const link = node.marks?.find((mark) => mark.type === "link");
  const href = link?.attrs?.href;
  return typeof href === "string" ? href : "";
}

function renderText(node: JSONContent) {
  const text = node.text ?? "";
  const types = new Set((node.marks ?? []).map((mark) => mark.type));
  if (types.has("code")) return `\`${text.replace(/`/g, "\\`")}\``;
  let out = text;
  if (types.has("bold")) out = `**${out}**`;
  if (types.has("italic")) out = `*${out}*`;
  if (types.has("strike")) out = `~~${out}~~`;
  if (types.has("underline")) out = `<u>${out}</u>`;
  const style = node.marks?.find((mark) => mark.type === "textStyle")?.attrs;
  const color = allowedTextColor(style?.color);
  const size = allowedFontSize(style?.fontSize);
  const family = allowedFontFamily(style?.fontFamily);
  const styles = [color ? `color:${color}` : "", size ? `font-size:${size}` : "", family ? `font-family:${family}` : ""].filter(Boolean);
  if (styles.length > 0) out = `<span style="${styles.join(";")}">${out}</span>`;
  if (types.has("superscript")) out = `<sup>${out}</sup>`;
  if (types.has("subscript")) out = `<sub>${out}</sub>`;
  const highlight = allowedHighlight(node.marks?.find((mark) => mark.type === "highlight")?.attrs?.color);
  if (highlight) out = `<mark style="background-color:${highlight}">${out}</mark>`;
  const href = linkHref(node);
  if (href) out = `[${out}](${href})`;
  return out;
}

function renderInline(nodes: JSONContent[] | undefined): string {
  return (nodes ?? [])
    .map((node) => {
      if (node.type === "hardBreak") return "\n";
      if (typeof node.text === "string") return renderText(node);
      return renderInline(node.content);
    })
    .join("");
}

function renderTable(node: JSONContent) {
  const rows = (node.content ?? []).map((row) =>
    (row.content ?? []).map((cell) => renderInline(cell.content).replace(/\|/g, "\\|").replace(/\n/g, " ").trim()),
  );
  if (rows.length === 0) return "";
  const width = Math.max(...rows.map((row) => row.length));
  const padded = rows.map((row) => [...row, ...Array.from({ length: width - row.length }, () => "")]);
  const header = padded[0] ?? [];
  const lines = [
    `| ${header.join(" | ")} |`,
    `| ${header.map(() => "---").join(" | ")} |`,
    ...padded.slice(1).map((row) => `| ${row.join(" | ")} |`),
  ];
  return lines.join("\n");
}

function renderBlocks(nodes: JSONContent[] | undefined): string {
  return (nodes ?? [])
    .map((node) => renderBlock(node))
    .filter(Boolean)
    .join("\n\n");
}

function renderBlock(node: JSONContent): string {
  if (node.type === "paragraph") return alignBlock("p", renderInline(node.content), node);
  if (node.type === "heading") {
    const level = typeof node.attrs?.level === "number" ? node.attrs.level : 2;
    const text = renderInline(node.content);
    const style = blockStyle(node);
    if (style) return `<h${Math.min(6, level)} style="${style}">${text}</h${Math.min(6, level)}>`;
    return `${"#".repeat(Math.min(6, level))} ${text}`;
  }
  if (node.type === "image") {
    const src = safeHttpUrl(typeof node.attrs?.src === "string" ? node.attrs.src : undefined);
    if (!src) return "";
    const alt = typeof node.attrs?.alt === "string" ? node.attrs.alt.replace(/[[\]]/g, "") : "";
    const width = allowedImageWidth(node.attrs?.width);
    const align = allowedAlignment(node.attrs?.align);
    const caption = typeof node.attrs?.caption === "string" ? node.attrs.caption : "";
    if (!width && !align && !caption) return `![${alt}](${src})`;
    const styles = [width ? `width:${width}` : "", align && align !== "left" ? `text-align:${align}` : ""].filter(Boolean);
    const figure = styles.length > 0 ? ` style="${styles.join(";")}"` : "";
    return `<figure${figure}>\n<img src="${src}" alt="${alt}">${caption ? `\n<figcaption>${caption}</figcaption>` : ""}\n</figure>`;
  }
  if (node.type === "file") {
    const name = typeof node.attrs?.name === "string" ? node.attrs.name : "Fichier";
    const path = typeof node.attrs?.path === "string" ? node.attrs.path : "";
    return path ? `[${name}](plom-file:${path})` : name;
  }
  if (node.type === "blockquote") {
    return renderBlocks(node.content)
      .split("\n")
      .map((line) => `> ${line}`)
      .join("\n");
  }
  if (node.type === "codeBlock") {
    const language = typeof node.attrs?.language === "string" ? node.attrs.language : "";
    const code = (node.content ?? []).map((child) => child.text ?? "").join("");
    return `\`\`\`${language}\n${code}\n\`\`\``;
  }
  if (node.type === "horizontalRule") return "---";
  if (node.type === "taskList") {
    return (node.content ?? [])
      .map((item) => {
        const checked = item.attrs?.checked === true;
        return renderListItem(item)
          .split("\n")
          .map((line, index) => (index === 0 ? `- [${checked ? "x" : " "}] ${line}` : `  ${line}`))
          .join("\n");
      })
      .join("\n");
  }
  if (node.type === "bulletList") {
    return (node.content ?? [])
      .map((item) => renderListItem(item).split("\n").map((line, index) => (index === 0 ? `- ${line}` : `  ${line}`)).join("\n"))
      .join("\n");
  }
  if (node.type === "orderedList") {
    return (node.content ?? [])
      .map((item, index) =>
        renderListItem(item)
          .split("\n")
          .map((line, lineIndex) => (lineIndex === 0 ? `${index + 1}. ${line}` : `   ${line}`))
          .join("\n"),
      )
      .join("\n");
  }
  if (node.type === "table") return renderTable(node);
  return renderBlocks(node.content);
}

function blockStyle(node: JSONContent) {
  const align = allowedAlignment(node.attrs?.textAlign);
  const line = allowedLineHeight(node.attrs?.lineHeight);
  const before = allowedParagraphSpace(node.attrs?.spaceBefore);
  const after = allowedParagraphSpace(node.attrs?.spaceAfter);
  const styles = [
    align && align !== "left" ? `text-align:${align}` : "",
    line ? `line-height:${line}` : "",
    before ? `margin-top:${before}` : "",
    after ? `margin-bottom:${after}` : "",
  ].filter(Boolean);
  return styles.join(";");
}

function alignBlock(tag: "p", text: string, node: JSONContent) {
  const style = blockStyle(node);
  if (!style || !text) return text;
  return `<${tag} style="${style}">${text}</${tag}>`;
}

function renderListItem(node: JSONContent) {
  return (node.content ?? [])
    .map((block) => renderBlock(block).trim())
    .filter(Boolean)
    .join("\n");
}

function compartmentMarkdown(item: Compartment, level: number) {
  const chunks = [`${"#".repeat(level)} ${item.title.trim() || item.type}`];
  const body = renderBlocks(item.content.content).trim();
  if (body) chunks.push(body);
  for (const field of item.fields) {
    const label = field.label.trim();
    const value = field.value.trim();
    if (!label && !value) continue;
    chunks.push(value ? `**${label}**\n\n${value}` : `**${label}**`);
  }
  return chunks.join("\n\n");
}

export function pageMarkdown(title: string, body: JSONContent) {
  const parts: string[] = [];
  const named = title.trim();
  if (named) parts.push(`# ${named}`);
  emitPage(body.content, named ? 1 : 0, parts);
  return parts.join("\n\n") + (parts.length > 0 ? "\n" : "");
}

function emitPage(nodes: JSONContent[] | undefined, depth: number, parts: string[]) {
  let buffer: JSONContent[] = [];
  const flush = () => {
    const text = renderBlocks(buffer).trim();
    if (text) parts.push(text);
    buffer = [];
  };
  for (const node of nodes ?? []) {
    if (!isPageBlock(node)) {
      buffer.push(node);
      continue;
    }
    flush();
    const level = Math.min(6, depth + 1);
    const name = typeof node.attrs?.title === "string" && node.attrs.title.trim() ? node.attrs.title.trim() : node.type;
    parts.push(`${"#".repeat(level)} ${name}`);
    const fields = Array.isArray(node.attrs?.fields) ? (node.attrs.fields as FicheField[]) : [];
    for (const field of fields) {
      const label = field.label.trim();
      const value = field.value.trim();
      if (!label && !value) continue;
      parts.push(value ? `**${label}**\n\n${value}` : `**${label}**`);
    }
    const inner = (node.content ?? []).filter((child) => !isPageBlock(child));
    const nested = (node.content ?? []).filter((child) => isPageBlock(child));
    const text = renderBlocks(inner).trim();
    if (text) parts.push(text);
    if (nested.length > 0) emitPage(nested, depth + 1, parts);
  }
  flush();
}

export function documentMarkdown(title: string, items: Compartment[]) {
  const parts: string[] = [];
  const named = title.trim();
  if (named) parts.push(`# ${named}`);
  function walk(parentId: string | null, depth: number) {
    for (const item of childrenOf(items, parentId)) {
      const level = Math.min(6, depth + (named ? 2 : 1));
      parts.push(compartmentMarkdown(item, level));
      walk(item.id, depth + 1);
    }
  }
  walk(null, 0);
  return parts.join("\n\n") + (parts.length > 0 ? "\n" : "");
}

export function fragmentMarkdown(nodes: JSONContent[] | undefined) {
  return renderBlocks(nodes).trim();
}

export function markdownToContent(source: string): JSONContent[] {
  const lines = source.replace(/\r\n/g, "\n").split("\n");
  const blocks: JSONContent[] = [];
  let index = 0;
  while (index < lines.length) {
    const line = lines[index] ?? "";
    if (!line.trim()) {
      index += 1;
      continue;
    }
    const heading = /^(#{1,5})\s+(.*)$/.exec(line);
    if (heading) {
      const marks = heading[1] ?? "#";
      const level = Math.min(5, marks.length);
      blocks.push({ type: "heading", attrs: { level }, content: inlineMarkdown(heading[2] ?? "") });
      index += 1;
      continue;
    }
    if (/^[-*]\s+/.test(line)) {
      const items: JSONContent[] = [];
      while (index < lines.length && /^[-*]\s+/.test(lines[index] ?? "")) {
        items.push(listItem((lines[index] ?? "").replace(/^[-*]\s+/, "")));
        index += 1;
      }
      blocks.push({ type: "bulletList", content: items });
      continue;
    }
    if (/^\d+[.)]\s+/.test(line)) {
      const items: JSONContent[] = [];
      while (index < lines.length && /^\d+[.)]\s+/.test(lines[index] ?? "")) {
        items.push(listItem((lines[index] ?? "").replace(/^\d+[.)]\s+/, "")));
        index += 1;
      }
      blocks.push({ type: "orderedList", content: items });
      continue;
    }
    const paragraph: string[] = [];
    while (index < lines.length && (lines[index] ?? "").trim() && !isMarkdownBlock(lines[index] ?? "")) {
      paragraph.push((lines[index] ?? "").trim());
      index += 1;
    }
    blocks.push({ type: "paragraph", content: inlineMarkdown(paragraph.join(" ")) });
  }
  return blocks.length > 0 ? blocks : [{ type: "paragraph" }];
}

function listItem(text: string): JSONContent {
  return { type: "listItem", content: [{ type: "paragraph", content: inlineMarkdown(text) }] };
}

function isMarkdownBlock(line: string) {
  return /^(#{1,5})\s+/.test(line) || /^[-*]\s+/.test(line) || /^\d+[.)]\s+/.test(line);
}

function inlineMarkdown(text: string): JSONContent[] {
  const nodes: JSONContent[] = [];
  const pattern = /\*\*([^*]+)\*\*|\*([^*]+)\*/g;
  let last = 0;
  for (const match of text.matchAll(pattern)) {
    const start = match.index ?? 0;
    if (start > last) nodes.push({ type: "text", text: text.slice(last, start) });
    if (match[1]) nodes.push({ type: "text", text: match[1], marks: [{ type: "bold" }] });
    else if (match[2]) nodes.push({ type: "text", text: match[2], marks: [{ type: "italic" }] });
    last = start + match[0].length;
  }
  if (last < text.length) nodes.push({ type: "text", text: text.slice(last) });
  return nodes.filter((node) => node.text !== "");
}
