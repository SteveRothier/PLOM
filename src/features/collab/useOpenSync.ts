import { useEffect, useRef, useState } from "react";
import type { JSONContent } from "@tiptap/core";
import { getSchema } from "@tiptap/core";
import { prosemirrorJSONToYDoc } from "@tiptap/y-tiptap";
import { Awareness, applyAwarenessUpdate, encodeAwarenessUpdate } from "y-protocols/awareness";
import * as Y from "yjs";
import { base64ToBytes, bytesToBase64 } from "../../lib/bytes";
import { editorExtensions } from "../../editor/extensions";
import {
  ensureCompartmentSeed,
  ensureDocumentSeed,
  insertCompartmentOp,
  insertDocumentOp,
  listCompartmentOps,
  listDocumentOps,
} from "../../services/collab";
import { useCollab } from "./DocumentCollab";

const DEBOUNCE_MS = 600;

let schema: ReturnType<typeof getSchema> | null = null;

function editorSchema() {
  schema ??= getSchema(editorExtensions(""));
  return schema;
}

function pendingKey(id: string) {
  return `plom:yjs:${id}`;
}

function readPending(id: string) {
  const raw = localStorage.getItem(pendingKey(id));
  if (!raw) return null;
  try {
    return base64ToBytes(raw);
  } catch {
    return null;
  }
}

function writePending(id: string, bytes: Uint8Array) {
  localStorage.setItem(pendingKey(id), bytesToBase64(bytes));
}

function clearPending(id: string) {
  localStorage.removeItem(pendingKey(id));
}

export type OpenBinding = {
  document: Y.Doc;
  awareness: Awareness;
};

export function useOpenSync(
  compartmentId: string,
  content: JSONContent,
  options?: { mode?: "page" | "compartment"; enabled?: boolean },
) {
  const collab = useCollab();
  const sessionRef = useRef(collab);
  const contentRef = useRef(content);
  sessionRef.current = collab;
  contentRef.current = content;
  const [binding, setBinding] = useState<OpenBinding | null>(null);
  const userId = collab?.user?.id ?? "";

  useEffect(() => {
    const session = sessionRef.current;
    const mode = options?.mode ?? "compartment";
    const enabled = options?.enabled ?? true;
    if (!session || !session.user || !enabled) return;
    const documentId = session.documentId;
    const scopeId = mode === "page" ? documentId : compartmentId;
    const initialContent = contentRef.current;
    let cancelled = false;
    let live = false;
    let timer = 0;
    let buffer: Uint8Array[] = [];
    const doc = new Y.Doc();
    const awareness = new Awareness(doc);

    async function flush() {
      if (buffer.length === 0) return;
      const merged = Y.mergeUpdates(buffer);
      buffer = [];
      writePending(scopeId, merged);
      try {
        if (mode === "page") await insertDocumentOp({ documentId, bytes: merged });
        else await insertCompartmentOp({ compartmentId, documentId, bytes: merged });
        if (buffer.length === 0) clearPending(scopeId);
      } catch {
        buffer = [merged, ...buffer];
      }
    }

    function schedule() {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        void flush();
      }, DEBOUNCE_MS);
    }

    const onLocal = (update: Uint8Array, origin: unknown) => {
      if (!live || origin === "remote") return;
      session.broadcastUpdate(scopeId, update);
      buffer.push(update);
      schedule();
    };

    const onAwareness = (
      change: { added: number[]; updated: number[]; removed: number[] },
      origin: unknown,
    ) => {
      if (origin === "remote") return;
      const changed = [...change.added, ...change.updated, ...change.removed];
      if (changed.length === 0) return;
      session.broadcastAwareness(scopeId, encodeAwarenessUpdate(awareness, changed));
    };

    doc.on("update", onLocal);
    awareness.on("update", onAwareness);
    const stopUpdates = session.onUpdate(scopeId, (update) => {
      Y.applyUpdate(doc, update, "remote");
    });
    const stopAwareness = session.onAwareness(scopeId, (update) => {
      applyAwarenessUpdate(awareness, update, "remote");
    });

    async function load() {
      const list = () => (mode === "page" ? listDocumentOps(documentId) : listCompartmentOps(compartmentId));
      let ops = await list();
      if (cancelled) return;
      if (ops.length === 0) {
        const seeded = prosemirrorJSONToYDoc(editorSchema(), initialContent, "default");
        const payload = Y.encodeStateAsUpdate(seeded);
        seeded.destroy();
        if (mode === "page") await ensureDocumentSeed(documentId, payload);
        else await ensureCompartmentSeed(compartmentId, documentId, payload);
        ops = await list();
      }
      if (cancelled) return;
      for (const op of ops) Y.applyUpdate(doc, op.bytes, "remote");
      live = true;
      const pending = readPending(scopeId);
      if (pending) Y.applyUpdate(doc, pending);
      if (cancelled) return;
      setBinding({ document: doc, awareness });
    }

    const stopResync = session.onResync(() => {
      if (!live) return;
      const list = mode === "page" ? listDocumentOps(documentId) : listCompartmentOps(compartmentId);
      void list.then((ops) => {
        if (cancelled) return;
        for (const op of ops) Y.applyUpdate(doc, op.bytes, "remote");
      });
    });

    void load().catch(() => undefined);

    return () => {
      cancelled = true;
      live = false;
      window.clearTimeout(timer);
      void flush();
      doc.off("update", onLocal);
      awareness.off("update", onAwareness);
      stopUpdates();
      stopAwareness();
      stopResync();
      awareness.destroy();
      doc.destroy();
      setBinding(null);
    };
  }, [userId, compartmentId, options?.mode, options?.enabled]);

  return binding;
}
