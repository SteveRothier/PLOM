import type { JSONContent } from "@tiptap/core";
import type { CompartmentType, FicheField } from "./compartments";

export type TemplateKind = "document" | "compartment";

export type TemplateNode = {
  id: string;
  parentId: string | null;
  type: CompartmentType;
  title: string;
  position: number;
  content: JSONContent;
  fields: FicheField[];
  collapsed: boolean;
};

export type TemplateRecord = {
  id: string;
  ownerId: string | null;
  kind: TemplateKind;
  title: string;
  description: string;
  body: TemplateNode[];
  builtIn: boolean;
  createdAt: string;
  updatedAt: string;
};
