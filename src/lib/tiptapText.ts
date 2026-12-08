import type { JSONContent } from "@tiptap/core";
import type { FicheField } from "../types/compartments";

export function plainText(node: JSONContent | null | undefined): string {
  if (!node) return "";
  const own = typeof node.text === "string" ? node.text : "";
  const nested = (node.content ?? []).map((child) => plainText(child)).filter(Boolean).join(" ");
  return [own, nested].filter(Boolean).join(" ");
}

export function compartmentPlainText(item: {
  title: string;
  content: JSONContent;
  fields: FicheField[];
}) {
  return [item.title, plainText(item.content), ...item.fields.flatMap((field) => [field.label, field.value])]
    .map((part) => part.trim())
    .filter(Boolean)
    .join(" ");
}
