import { useCallback, useEffect, useRef, useState } from "react";
import type { JSONContent } from "@tiptap/core";
import { draftIsNewer } from "../../lib/drafts";
import {
  deleteSubtree,
  moveCompartment,
  nextPosition,
  promoteChildren,
  samePlacement,
  transformIdeaToSection,
} from "../../lib/compartments";
import {
  clearTemplateDraft,
  cloneTemplateSubtree,
  readTemplateDraft,
  templateNodesFromCompartments,
  writeTemplateDraft,
} from "../../lib/templates";
import { getTemplate, updateTemplate } from "../../services/templates";
import { emptyContent, type Compartment, type CompartmentType, type FicheField } from "../../types/compartments";
import type { TemplateNode, TemplateRecord } from "../../types/templates";
import type { SaveStatus } from "../../types/documents";

const DEBOUNCE_MS = 600;

type FieldLabels = { name: string; description: string };

function toCompartments(nodes: TemplateNode[], template: TemplateRecord): Compartment[] {
  return nodes.map((node) => ({
    id: node.id,
    documentId: template.id,
    parentId: node.parentId,
    type: node.type,
    title: node.title,
    position: node.position,
    content: node.content,
    fields: node.fields,
    collapsed: node.collapsed,
    createdAt: template.createdAt,
    updatedAt: template.updatedAt,
  }));
}

export function useTemplateEditor(templateId: string) {
  const [template, setTemplate] = useState<TemplateRecord | null>(null);
  const [items, setItems] = useState<Compartment[]>([]);
  const [title, setTitleState] = useState("");
  const [description, setDescriptionState] = useState("");
  const [status, setStatus] = useState<SaveStatus>("saved");
  const [ready, setReady] = useState(false);
  const [missing, setMissing] = useState(false);
  const [error, setError] = useState("");
  const [focusId, setFocusId] = useState<string | null>(null);
  const itemsRef = useRef<Compartment[]>([]);
  const metaRef = useRef({ title: "", description: "" });
  const timer = useRef<number | null>(null);
  const generation = useRef(0);
  const editableRef = useRef(false);

  const replace = useCallback((next: Compartment[]) => {
    itemsRef.current = next;
    setItems(next);
  }, []);

  const persist = useCallback(async (generationAtSchedule: number) => {
    if (!editableRef.current) return;
    if (!navigator.onLine) {
      setStatus("offline");
      return;
    }
    const snapshot = {
      title: metaRef.current.title,
      description: metaRef.current.description,
      body: templateNodesFromCompartments(itemsRef.current),
    };
    setStatus("saving");
    try {
      await updateTemplate(templateId, snapshot);
      if (generation.current !== generationAtSchedule) return;
      if (
        metaRef.current.title !== snapshot.title ||
        metaRef.current.description !== snapshot.description ||
        JSON.stringify(templateNodesFromCompartments(itemsRef.current)) !== JSON.stringify(snapshot.body)
      ) {
        return;
      }
      clearTemplateDraft(localStorage, templateId);
      setStatus("saved");
    } catch {
      if (generation.current !== generationAtSchedule) return;
      setStatus(navigator.onLine ? "error" : "offline");
    }
  }, [templateId]);

  const schedule = useCallback(() => {
    if (timer.current) window.clearTimeout(timer.current);
    const generationAtSchedule = generation.current;
    timer.current = window.setTimeout(() => {
      void persist(generationAtSchedule);
    }, DEBOUNCE_MS);
  }, [persist]);

  function remember() {
    if (!editableRef.current) return;
    writeTemplateDraft(localStorage, templateId, {
      title: metaRef.current.title,
      description: metaRef.current.description,
      body: templateNodesFromCompartments(itemsRef.current),
      savedAt: new Date().toISOString(),
    });
    generation.current += 1;
    if (!navigator.onLine) {
      setStatus("offline");
      return;
    }
    setStatus("saving");
    schedule();
  }

  useEffect(() => {
    let cancelled = false;
    setReady(false);
    setMissing(false);
    void getTemplate(templateId)
      .then((found) => {
        if (cancelled) return;
        if (!found) {
          setMissing(true);
          setTemplate(null);
          return;
        }
        const editable = !found.builtIn;
        editableRef.current = editable;
        const draft = readTemplateDraft(localStorage, found.id);
        const useDraft = editable && draft && draftIsNewer(draft, found.updatedAt);
        const body = useDraft && draft ? draft.body : found.body;
        const nextTitle = useDraft && draft ? draft.title : found.title;
        const nextDescription = useDraft && draft ? draft.description : found.description;
        setTemplate(found);
        setTitleState(nextTitle);
        setDescriptionState(nextDescription);
        metaRef.current = { title: nextTitle, description: nextDescription };
        replace(toCompartments(body, found));
        if (useDraft) {
          generation.current += 1;
          if (!navigator.onLine) setStatus("offline");
          else {
            setStatus("saving");
            schedule();
          }
        } else {
          setStatus("saved");
        }
      })
      .catch((caught: unknown) => {
        if (!cancelled) setError(caught instanceof Error ? caught.message : "Impossible d’ouvrir ce modèle.");
      })
      .finally(() => {
        if (!cancelled) setReady(true);
      });
    return () => {
      cancelled = true;
    };
  }, [templateId, replace, schedule]);

  useEffect(() => {
    return () => {
      if (timer.current) window.clearTimeout(timer.current);
    };
  }, []);

  const editable = template ? !template.builtIn : false;

  function setTitle(value: string) {
    setTitleState(value);
    metaRef.current = { ...metaRef.current, title: value };
    remember();
  }

  function setDescription(value: string) {
    setDescriptionState(value);
    metaRef.current = { ...metaRef.current, description: value };
    remember();
  }

  function patch(id: string, partial: { title?: string; content?: JSONContent; fields?: FicheField[] }) {
    if (!editableRef.current) return;
    replace(itemsRef.current.map((item) => (item.id === id ? { ...item, ...partial } : item)));
    remember();
  }

  function add(type: CompartmentType, parentId: string | null, index: number, labels: FieldLabels) {
    if (!editableRef.current || !template) return;
    const created: Compartment = {
      id: crypto.randomUUID(),
      documentId: template.id,
      parentId,
      type,
      title: "",
      position: nextPosition(itemsRef.current, parentId),
      content: emptyContent,
      fields:
        type === "fiche"
          ? [
              { id: crypto.randomUUID(), label: labels.name, value: "" },
              { id: crypto.randomUUID(), label: labels.description, value: "" },
            ]
          : [],
      collapsed: false,
      createdAt: template.createdAt,
      updatedAt: template.updatedAt,
    };
    const placed = moveCompartment([...itemsRef.current, created], created.id, parentId, index);
    replace(placed);
    setFocusId(created.id);
    remember();
  }

  function place(id: string, parentId: string | null, index: number) {
    if (!editableRef.current) return;
    const after = moveCompartment(itemsRef.current, id, parentId, index);
    if (samePlacement(itemsRef.current, after)) return;
    replace(after);
    remember();
  }

  function remove(id: string, mode: "subtree" | "promote") {
    if (!editableRef.current) return;
    const after = mode === "promote" ? promoteChildren(itemsRef.current, id) : deleteSubtree(itemsRef.current, id);
    replace(after);
    remember();
  }

  function duplicate(id: string) {
    if (!editableRef.current || !template) return;
    const source = itemsRef.current.find((item) => item.id === id);
    if (!source) return;
    const shifted = itemsRef.current.map((item) =>
      item.parentId === source.parentId && item.position > source.position
        ? { ...item, position: item.position + 1 }
        : item,
    );
    const copies = cloneTemplateSubtree(templateNodesFromCompartments(shifted), id, () => crypto.randomUUID());
    replace([...shifted, ...toCompartments(copies, template)]);
    const root = copies[0];
    if (root) setFocusId(root.id);
    remember();
  }

  function transform(id: string) {
    if (!editableRef.current) return;
    const source = itemsRef.current.find((item) => item.id === id);
    if (!source || source.type !== "idea") return;
    replace(transformIdeaToSection(itemsRef.current, id));
    remember();
  }

  function setCollapsed(id: string, collapsed: boolean) {
    if (!editableRef.current) return;
    replace(itemsRef.current.map((item) => (item.id === id ? { ...item, collapsed } : item)));
    remember();
  }

  function retry() {
    if (!editableRef.current) return;
    generation.current += 1;
    setStatus("saving");
    schedule();
  }

  return {
    template,
    items,
    title,
    description,
    status,
    ready,
    missing,
    error,
    editable,
    focusId,
    clearFocus: () => setFocusId(null),
    setTitle,
    setDescription,
    patch,
    add,
    place,
    remove,
    duplicate,
    transform,
    setCollapsed,
    retry,
  };
}
