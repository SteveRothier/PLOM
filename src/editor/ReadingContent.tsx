import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
import type { JSONContent } from "@tiptap/core";
import { allowedAlignment, allowedFontFamily, allowedFontSize, allowedHighlight, allowedImageWidth, allowedLineHeight, allowedParagraphSpace, allowedTextColor } from "./palette";
import { fileUrl } from "../services/files";
import { safeHttpUrl } from "../lib/httpUrl";
import { plainText } from "../lib/tiptapText";

type Props = {
  content: JSONContent;
};

export function ReadingContent({ content }: Props) {
  const nodes = content.content ?? [];
  if (!plainText(content).trim() && !containsMedia(nodes)) return null;
  return <div className="tiptap">{renderBlocks(nodes)}</div>;
}

function containsMedia(nodes: JSONContent[]): boolean {
  return nodes.some((node) => node.type === "image" || node.type === "file" || node.type === "horizontalRule" || node.type === "table" || containsMedia(node.content ?? []));
}

function renderBlocks(nodes: JSONContent[]): ReactNode {
  return nodes.map((node, index) => <Block key={index} node={node} />);
}

function Block({ node }: { node: JSONContent }) {
  const children = node.content ?? [];
  switch (node.type) {
    case "paragraph":
      return <p style={alignStyle(node)}>{renderInline(children)}</p>;
    case "heading": {
      const level = headingTag(node.attrs?.level);
      const Tag = level;
      return <Tag style={alignStyle(node)}>{renderInline(children)}</Tag>;
    }
    case "bulletList":
      return <ul>{renderBlocks(children)}</ul>;
    case "orderedList":
      return <ol>{renderBlocks(children)}</ol>;
    case "taskList":
      return <ul data-type="taskList">{renderBlocks(children)}</ul>;
    case "listItem":
      return <li>{renderBlocks(children)}</li>;
    case "taskItem":
      return (
        <li data-type="taskItem" data-checked={node.attrs?.checked === true ? "true" : "false"}>
          <label>
            <input type="checkbox" checked={node.attrs?.checked === true} disabled readOnly />
          </label>
          <div>{renderBlocks(children)}</div>
        </li>
      );
    case "image": {
      const src = safeHttpUrl(typeof node.attrs?.src === "string" ? node.attrs.src : undefined);
      if (!src) return null;
      const alt = typeof node.attrs?.alt === "string" ? node.attrs.alt : "";
      const width = allowedImageWidth(node.attrs?.width) ?? undefined;
      const align = allowedAlignment(node.attrs?.textAlign) ?? allowedAlignment(node.attrs?.align);
      const caption = typeof node.attrs?.caption === "string" ? node.attrs.caption : "";
      return (
        <figure style={{ textAlign: align && align !== "justify" ? align : undefined }}>
          <img src={src} alt={alt} style={{ width }} className="inline-block h-auto max-w-full" />
          {caption ? <figcaption className="mt-1 text-center text-sm text-muted">{caption}</figcaption> : null}
        </figure>
      );
    }
    case "file":
      return <FileLink path={typeof node.attrs?.path === "string" ? node.attrs.path : ""} name={typeof node.attrs?.name === "string" ? node.attrs.name : ""} />;
    case "blockquote":
      return <blockquote>{renderBlocks(children)}</blockquote>;
    case "codeBlock":
      return (
        <pre>
          <code>{plainText(node)}</code>
        </pre>
      );
    case "horizontalRule":
      return <hr />;
    case "table":
      return (
        <table>
          <tbody>{renderBlocks(children)}</tbody>
        </table>
      );
    case "tableRow":
      return <tr>{renderBlocks(children)}</tr>;
    case "tableHeader":
      return <th>{renderBlocks(children)}</th>;
    case "tableCell":
      return <td>{renderBlocks(children)}</td>;
    default:
      return <>{renderInline(children)}</>;
  }
}

function renderInline(nodes: JSONContent[]): ReactNode {
  return nodes.map((node, index) => {
    if (node.type === "hardBreak") return <br key={index} />;
    if (node.type !== "text") return <Block key={index} node={node} />;
    return <span key={index}>{applyMarks(node.text ?? "", node.marks ?? [])}</span>;
  });
}

function applyMarks(text: string, marks: NonNullable<JSONContent["marks"]>): ReactNode {
  return marks.reduceRight<ReactNode>((child, mark) => {
    if (mark.type === "bold") return <strong>{child}</strong>;
    if (mark.type === "italic") return <em>{child}</em>;
    if (mark.type === "underline") return <u>{child}</u>;
    if (mark.type === "strike") return <s>{child}</s>;
    if (mark.type === "code") return <code>{child}</code>;
    if (mark.type === "superscript") return <sup>{child}</sup>;
    if (mark.type === "subscript") return <sub>{child}</sub>;
    if (mark.type === "textStyle") {
      const color = allowedTextColor(mark.attrs?.color);
      const fontSize = allowedFontSize(mark.attrs?.fontSize);
      const fontFamily = allowedFontFamily(mark.attrs?.fontFamily);
      if (!color && !fontSize && !fontFamily) return child;
      return <span style={{ color: color ?? undefined, fontSize: fontSize ?? undefined, fontFamily: fontFamily ?? undefined }}>{child}</span>;
    }
    if (mark.type === "highlight") {
      const color = allowedHighlight(mark.attrs?.color);
      if (!color) return child;
      return <mark style={{ backgroundColor: color }}>{child}</mark>;
    }
    if (mark.type === "link") {
      const href = safeHref(typeof mark.attrs?.href === "string" ? mark.attrs.href : undefined);
      if (!href) return child;
      return (
        <a href={href} target="_blank" rel="noreferrer" onClick={(event) => event.stopPropagation()}>
          {child}
        </a>
      );
    }
    return child;
  }, text);
}

function headingTag(level: unknown) {
  if (level === 1) return "h1";
  if (level === 3) return "h3";
  if (level === 4) return "h4";
  if (level === 5) return "h5";
  return "h2";
}

function alignStyle(node: JSONContent): CSSProperties | undefined {
  const align = allowedAlignment(node.attrs?.textAlign);
  const lineHeight = allowedLineHeight(node.attrs?.lineHeight);
  const spaceBefore = allowedParagraphSpace(node.attrs?.spaceBefore);
  const spaceAfter = allowedParagraphSpace(node.attrs?.spaceAfter);
  if (!align && !lineHeight && !spaceBefore && !spaceAfter) return undefined;
  return {
    textAlign: align ?? undefined,
    lineHeight: lineHeight ?? undefined,
    marginTop: spaceBefore ?? undefined,
    marginBottom: spaceAfter ?? undefined,
  };
}

function FileLink({ path, name }: { path: string; name: string }) {
  const [href, setHref] = useState("");
  useEffect(() => {
    if (!path) return;
    let cancelled = false;
    void fileUrl(path)
      .then((url) => {
        if (!cancelled) setHref(url);
      })
      .catch(() => {
        if (!cancelled) setHref("");
      });
    return () => {
      cancelled = true;
    };
  }, [path]);
  return (
    <a href={href || undefined} target="_blank" rel="noreferrer" className="text-accent">
      {name || "Fichier"}
    </a>
  );
}

function safeHref(href: string | undefined): string | null {
  if (!href) return null;
  try {
    const url = new URL(href, "https://plom.local");
    if (url.protocol === "http:" || url.protocol === "https:" || url.protocol === "mailto:") return href;
  } catch {
    return null;
  }
  return null;
}
