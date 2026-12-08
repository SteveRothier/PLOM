import type { ReactNode } from "react";
import type { JSONContent } from "@tiptap/core";
import { plainText } from "../lib/tiptapText";

type Props = {
  content: JSONContent;
};

export function ReadingContent({ content }: Props) {
  if (!plainText(content).trim()) return null;
  return <div className="tiptap">{renderBlocks(content.content ?? [])}</div>;
}

function renderBlocks(nodes: JSONContent[]): ReactNode {
  return nodes.map((node, index) => <Block key={index} node={node} />);
}

function Block({ node }: { node: JSONContent }) {
  const children = node.content ?? [];
  switch (node.type) {
    case "paragraph":
      return <p>{renderInline(children)}</p>;
    case "heading": {
      const level = node.attrs?.level === 3 ? "h3" : "h2";
      const Tag = level;
      return <Tag>{renderInline(children)}</Tag>;
    }
    case "bulletList":
      return <ul>{renderBlocks(children)}</ul>;
    case "orderedList":
      return <ol>{renderBlocks(children)}</ol>;
    case "listItem":
      return <li>{renderBlocks(children)}</li>;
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
