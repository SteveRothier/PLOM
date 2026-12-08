import { useCallback, useEffect, useRef, useState } from "react";
import { clearDraft, draftIsNewer, readDraft, writeDraft } from "../../lib/drafts";
import { updateDocument } from "../../services/documents";
import type { DocumentRecord, SaveStatus } from "../../types/documents";

const DEBOUNCE_MS = 600;

export function useAutosave(document: DocumentRecord | null, enabled: boolean) {
  const [title, setTitle] = useState(document?.title ?? "");
  const [description, setDescription] = useState(document?.description ?? "");
  const [status, setStatus] = useState<SaveStatus>("saved");
  const generation = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const latest = useRef({ title: document?.title ?? "", description: document?.description ?? "" });
  const statusRef = useRef<SaveStatus>("saved");
  const appliedId = useRef<string | null>(null);

  useEffect(() => {
    statusRef.current = status;
  }, [status]);

  const persist = useCallback(
    async (id: string, generationAtSchedule: number) => {
      if (!enabled) return;
      if (!navigator.onLine) {
        setStatus("offline");
        return;
      }
      const snapshot = { ...latest.current };
      setStatus("saving");
      try {
        await updateDocument(id, snapshot);
        if (
          generation.current !== generationAtSchedule ||
          latest.current.title !== snapshot.title ||
          latest.current.description !== snapshot.description
        ) {
          return;
        }
        clearDraft(localStorage, id);
        setStatus("saved");
      } catch {
        if (generation.current !== generationAtSchedule) return;
        setStatus(navigator.onLine ? "error" : "offline");
      }
    },
    [enabled],
  );

  const schedule = useCallback(
    (id: string) => {
      if (timer.current) window.clearTimeout(timer.current);
      const generationAtSchedule = generation.current;
      timer.current = window.setTimeout(() => {
        void persist(id, generationAtSchedule);
      }, DEBOUNCE_MS);
    },
    [persist],
  );

  useEffect(() => {
    if (!document || appliedId.current === document.id) return;
    appliedId.current = document.id;
    const draft = readDraft(localStorage, document.id);
    if (enabled && draft && draftIsNewer(draft, document.updated_at)) {
      setTitle(draft.title);
      setDescription(draft.description);
      latest.current = { title: draft.title, description: draft.description };
      if (!navigator.onLine) {
        setStatus("offline");
        return;
      }
      generation.current += 1;
      setStatus("saving");
      schedule(document.id);
      return;
    }
    setTitle(document.title);
    setDescription(document.description);
    latest.current = { title: document.title, description: document.description };
    setStatus("saved");
  }, [document, enabled, schedule]);

  useEffect(() => {
    function onOnline() {
      if (!document || !enabled) return;
      if (!readDraft(localStorage, document.id)) return;
      generation.current += 1;
      setStatus("saving");
      schedule(document.id);
    }
    function onOffline() {
      if (statusRef.current === "saving") setStatus("offline");
    }
    function onLeave() {
      if (!document || !enabled || statusRef.current === "saved") return;
      writeDraft(localStorage, document.id, {
        title: latest.current.title,
        description: latest.current.description,
        savedAt: new Date().toISOString(),
      });
    }
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    window.addEventListener("beforeunload", onLeave);
    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
      window.removeEventListener("beforeunload", onLeave);
    };
  }, [document, enabled, schedule]);

  useEffect(() => {
    return () => {
      if (timer.current) window.clearTimeout(timer.current);
    };
  }, []);

  function remember(nextTitle: string, nextDescription: string) {
    if (!document || !enabled) return;
    latest.current = { title: nextTitle, description: nextDescription };
    writeDraft(localStorage, document.id, {
      title: nextTitle,
      description: nextDescription,
      savedAt: new Date().toISOString(),
    });
    generation.current += 1;
    if (!navigator.onLine) {
      setStatus("offline");
      return;
    }
    setStatus("saving");
    schedule(document.id);
  }

  return {
    title,
    description,
    status,
    setTitle: (value: string) => {
      setTitle(value);
      remember(value, latest.current.description);
    },
    setDescription: (value: string) => {
      setDescription(value);
      remember(latest.current.title, value);
    },
    retry: () => {
      if (!document || !enabled) return;
      generation.current += 1;
      setStatus("saving");
      schedule(document.id);
    },
  };
}
