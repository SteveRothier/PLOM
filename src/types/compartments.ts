import type { JSONContent } from "@tiptap/core";

export type CompartmentType = "section" | "idea" | "fiche";

export type FicheField = {
  id: string;
  label: string;
  value: string;
};

export type Compartment = {
  id: string;
  documentId: string;
  parentId: string | null;
  type: CompartmentType;
  title: string;
  position: number;
  content: JSONContent;
  fields: FicheField[];
  collapsed: boolean;
  createdAt: string;
  updatedAt: string;
};

export const emptyContent: JSONContent = {
  type: "doc",
  content: [{ type: "paragraph" }],
};
