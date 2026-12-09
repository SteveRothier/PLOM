import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { JSONContent } from "@tiptap/core";
import { draftIsNewer } from "../../lib/drafts";
import {
  clearCompartmentDraft,
  readCompartmentDraft,
  writeCompartmentDraft,
} from "../../lib/compartmentDraft";
import {
  deleteSubtree,
  moveCompartment,
  nextPosition,
  promoteChildren,
  samePlacement,
  transformIdeaToSection,
} from "../../lib/compartments";
import { instantiateTemplate, placeTemplateRoots } from "../../lib/templates";
import { combineStatus } from "../../lib/saveStatus";
import {
  duplicateSubtree,
  insertCompartment,
  listCompartments,
  removeCompartment,
  updateCompartment,
} from "../../services/compartments";
import { insertTemplateNodes } from "../../services/templates";
import { emptyContent, type Compartment, type CompartmentType, type FicheField } from "../../types/compartments";
import type { TemplateNode } from "../../types/templates";
import type { SaveStatus } from "../../types/documents";

const DEBOUNCE_MS = 600;

type FieldLabels = { name: string; description: string };

function bodyOf(item: Compartment) {
  return { title: item.title, content: item.content, fields: item.fields };
}

function sameBody(left: ReturnType<typeof bodyOf>, right: ReturnType<typeof bodyOf>) {
  return (
    left.title === right.title &&
    JSON.stringify(left.content) === JSON.stringify(right.content) &&
    JSON.stringify(left.fields) === JSON.stringify(right.fields)
  );
}

function applyDraft(item: Compartment, enabled: boolean) {
  const draft = readCompartmentDraft(localStorage, item.id);
  if (!enabled || !draft || !draftIsNewer(draft, item.updatedAt)) return item;
  return { ...item, title: draft.title, content: draft.content, fields: draft.fields };
}

async function persistPlacement(before: Compartment[], after: Compartment[]) {
  const previous = new Map(before.map((item) => [item.id, item]));
  for (const item of after) {
    const prior = previous.get(item.id);
    if (!prior) continue;
    if (prior.parentId === item.parentId && prior.position === item.position) continue;
    await updateCompartment(item.id, { parentId: item.parentId, position: item.position });
  }
}

export function useCompartments(documentId: string, enabled: boolean) {
  const [items, setItems] = useState<Compartment[]>([]);
  const [flags, setFlags] = useState<Record<string, SaveStatus>>({});
  const [ready, setReady] = useState(false);
  const [error, setError] = useState("");
  const [focusId, setFocusId] = useState<string | null>(null);
  const itemsRef = useRef<Compartment[]>([]);
  const timers = useRef(new Map<string, number>());
  const generations = useRef(new Map<string, number>());
  const enabledRef = useRef(enabled);
  const documentRef = useRef(documentId);
  enabledRef.current = enabled;
  documentRef.current = documentId;

  const replace = useCallback((next: Compartment[]) => {
    itemsRef.current = next;
    setItems(next);
  }, []);

  const setFlag = useCallback((id: string, status: SaveStatus) => {
    setFlags((current) => {
      if (status === "saved") {
        if (!(id in current)) return current;
        const next = { ...current };
        delete next[id];
        return next;
      }
      if (current[id] === status) return current;
      return { ...current, [id]: status };
    });
  }, []);

  const persist = useCallback(
    async (id: string, generationAtSchedule: number) => {
      if (!enabledRef.current) return;
      const item = itemsRef.current.find((entry) => entry.id === id);
      if (!item) return;
      if (!navigator.onLine) {
        setFlag(id, "offline");
        return;
      }
      const snapshot = bodyOf(item);
      setFlag(id, "saving");
      try {
        await updateCompartment(id, snapshot);
        const current = itemsRef.current.find((entry) => entry.id === id);
        if (!current) {
          setFlag(id, "saved");
          return;
        }
        if ((generations.current.get(id) ?? 0) !== generationAtSchedule) return;
        if (!sameBody(bodyOf(current), snapshot)) return;
        clearCompartmentDraft(localStorage, id);
        setFlag(id, "saved");
      } catch {
        if ((generations.current.get(id) ?? 0) !== generationAtSchedule) return;
        setFlag(id, navigator.onLine ? "error" : "offline");
      }
    },
    [setFlag],
  );

  const schedule = useCallback(
    (id: string, generation: number) => {
      const existing = timers.current.get(id);
      if (existing) window.clearTimeout(existing);
      const timer = window.setTimeout(() => {
        void persist(id, generation);
      }, DEBOUNCE_MS);
      timers.current.set(id, timer);
    },
    [persist],
  );

  const reload = useCallback(async () => {
    const rows = await listCompartments(documentRef.current);
    replace(rows.map((row) => applyDraft(row, enabledRef.current)));
  }, [replace]);

  useEffect(() => {
    if (!documentId) return;
    let cancelled = false;
    setReady(false);
    setError("");
    void listCompartments(documentId)
      .then((rows) => {
        if (cancelled) return;
        const merged = rows.map((row) => applyDraft(row, enabled));
        replace(merged);
        if (enabled) {
          for (const row of rows) {
            const draft = readCompartmentDraft(localStorage, row.id);
            if (!draft || !draftIsNewer(draft, row.updatedAt)) continue;
            const generation = (generations.current.get(row.id) ?? 0) + 1;
            generations.current.set(row.id, generation);
            if (!navigator.onLine) {
              setFlag(row.id, "offline");
              continue;
            }
            setFlag(row.id, "saving");
            schedule(row.id, generation);
          }
        }
      })
      .catch((caught: unknown) => {
        if (!cancelled) setError(caught instanceof Error ? caught.message : "Impossible de charger le texte.");
      })
      .finally(() => {
        if (!cancelled) setReady(true);
      });
    return () => {
      cancelled = true;
    };
  }, [documentId, enabled, replace, schedule, setFlag]);

  useEffect(() => {
    function onOnline() {
      if (!enabledRef.current) return;
      for (const item of itemsRef.current) {
        if (!readCompartmentDraft(localStorage, item.id)) continue;
        const generation = (generations.current.get(item.id) ?? 0) + 1;
        generations.current.set(item.id, generation);
        setFlag(item.id, "saving");
        schedule(item.id, generation);
      }
    }
    function onOffline() {
      setFlags((current) => {
        const next = { ...current };
        let changed = false;
        for (const [id, status] of Object.entries(next)) {
          if (status === "saving") {
            next[id] = "offline";
            changed = true;
          }
        }
        return changed ? next : current;
      });
    }
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
  }, [schedule, setFlag]);

  useEffect(() => {
    const active = timers.current;
    return () => {
      for (const timer of active.values()) window.clearTimeout(timer);
    };
  }, []);

  const status = useMemo(
    () => Object.values(flags).reduce<SaveStatus>((current, flag) => combineStatus(current, flag), "saved"),
    [flags],
  );

  function patch(id: string, partial: { title?: string; content?: JSONContent; fields?: FicheField[] }) {
    if (!enabled) return;
    const next = itemsRef.current.map((item) => (item.id === id ? { ...item, ...partial } : item));
    const item = next.find((entry) => entry.id === id);
    replace(next);
    if (!item) return;
    writeCompartmentDraft(localStorage, id, {
      title: item.title,
      content: item.content,
      fields: item.fields,
      savedAt: new Date().toISOString(),
    });
    const generation = (generations.current.get(id) ?? 0) + 1;
    generations.current.set(id, generation);
    if (!navigator.onLine) {
      setFlag(id, "offline");
      return;
    }
    setFlag(id, "saving");
    schedule(id, generation);
  }

  async function commitStructure(before: Compartment[], after: Compartment[]) {
    for (const item of before) {
      if (!after.some((entry) => entry.id === item.id)) clearCompartmentDraft(localStorage, item.id);
    }
    replace(after);
    try {
      await persistPlacement(before, after);
      setError("");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Impossible d’enregistrer ce compartiment.");
      try {
        await reload();
      } catch {
        replace(before);
      }
    }
  }

  async function add(type: CompartmentType, parentId: string | null, index: number, labels: FieldLabels) {
    if (!enabled) return;
    setError("");
    const before = itemsRef.current;
    try {
      const created = await insertCompartment({
        documentId,
        parentId,
        type,
        title: "",
        position: nextPosition(before, parentId),
        content: emptyContent,
        fields:
          type === "fiche"
            ? [
                { id: crypto.randomUUID(), label: labels.name, value: "" },
                { id: crypto.randomUUID(), label: labels.description, value: "" },
              ]
            : [],
        collapsed: false,
      });
      const withNew = [...before, created];
      const placed = moveCompartment(withNew, created.id, parentId, index);
      if (!samePlacement(withNew, placed)) await persistPlacement(withNew, placed);
      replace(placed);
      setFocusId(created.id);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Impossible d’ajouter ce compartiment.");
      try {
        await reload();
      } catch {
        replace(before);
      }
    }
  }

  async function place(id: string, parentId: string | null, index: number) {
    if (!enabled) return;
    const before = itemsRef.current;
    const after = moveCompartment(before, id, parentId, index);
    if (samePlacement(before, after)) return;
    await commitStructure(before, after);
  }

  async function remove(id: string, mode: "subtree" | "promote") {
    if (!enabled) return;
    const before = itemsRef.current;
    const after = mode === "promote" ? promoteChildren(before, id) : deleteSubtree(before, id);
    for (const item of before) {
      if (!after.some((entry) => entry.id === item.id)) clearCompartmentDraft(localStorage, item.id);
    }
    replace(after);
    try {
      if (mode === "promote") await persistPlacement(before, after);
      await removeCompartment(id);
      if (mode === "subtree") await persistPlacement(before, after);
      setError("");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Impossible de supprimer ce compartiment.");
      try {
        await reload();
      } catch {
        replace(before);
      }
    }
  }

  async function duplicate(id: string) {
    if (!enabled) return;
    const before = itemsRef.current;
    const source = before.find((item) => item.id === id);
    if (!source) return;
    setError("");
    const shifted = before.map((item) =>
      item.parentId === source.parentId && item.position > source.position
        ? { ...item, position: item.position + 1 }
        : item,
    );
    try {
      if (!samePlacement(before, shifted)) await persistPlacement(before, shifted);
      const copies = await duplicateSubtree(documentId, shifted, id);
      replace([...shifted, ...copies]);
      const root = copies[0];
      if (root) setFocusId(root.id);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Impossible de dupliquer ce compartiment.");
      try {
        await reload();
      } catch {
        replace(before);
      }
    }
  }

  async function transform(id: string) {
    if (!enabled) return;
    const before = itemsRef.current;
    const source = before.find((item) => item.id === id);
    if (!source || source.type !== "idea") return;
    const after = transformIdeaToSection(before, id);
    replace(after);
    try {
      await updateCompartment(id, { type: "section" });
      setError("");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Impossible d’enregistrer ce compartiment.");
      try {
        await reload();
      } catch {
        replace(before);
      }
    }
  }

  async function setCollapsed(id: string, collapsed: boolean) {
    if (!enabled) return;
    const before = itemsRef.current;
    replace(before.map((item) => (item.id === id ? { ...item, collapsed } : item)));
    try {
      await updateCompartment(id, { collapsed });
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Impossible d’enregistrer ce compartiment.");
      replace(before);
    }
  }

  async function insertTree(nodes: TemplateNode[], parentId: string | null, index: number) {
    if (!enabled || nodes.length === 0) return;
    const before = itemsRef.current;
    const roots = nodes.filter((node) => node.parentId === null).length;
    const shifted = before.map((item) =>
      item.parentId === parentId && item.position >= index ? { ...item, position: item.position + roots } : item,
    );
    const placed = placeTemplateRoots(instantiateTemplate(nodes, () => crypto.randomUUID()), parentId, index);
    setError("");
    try {
      if (!samePlacement(before, shifted)) await persistPlacement(before, shifted);
      const created = await insertTemplateNodes(documentId, placed);
      replace([...shifted, ...created]);
      const first = created[0];
      if (first) setFocusId(first.id);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Impossible d’ajouter ce compartiment.");
      try {
        await reload();
      } catch {
        replace(before);
      }
    }
  }

  function retry() {
    if (!enabled) return;
    for (const item of itemsRef.current) {
      if (!readCompartmentDraft(localStorage, item.id)) continue;
      const generation = (generations.current.get(item.id) ?? 0) + 1;
      generations.current.set(item.id, generation);
      setFlag(item.id, "saving");
      schedule(item.id, generation);
    }
  }

  return {
    items,
    ready,
    error,
    status,
    focusId,
    clearFocus: () => setFocusId(null),
    patch,
    add,
    place,
    remove,
    duplicate,
    transform,
    setCollapsed,
    insertTree,
    retry,
    reload,
  };
}
