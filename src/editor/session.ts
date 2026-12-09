import type { Editor } from "@tiptap/core";
import { create } from "zustand";

export type PendingSelection = {
  compartmentId: string;
  query: string;
  index: number;
};

type Session = {
  editor: Editor | null;
  compartmentId: string | null;
  pending: PendingSelection | null;
  register: (compartmentId: string, editor: Editor) => void;
  unregister: (compartmentId: string) => void;
  requestSelect: (pending: PendingSelection) => void;
  takePending: (compartmentId: string) => PendingSelection | null;
};

export const useEditorSession = create<Session>((set, get) => ({
  editor: null,
  compartmentId: null,
  pending: null,
  register: (compartmentId, editor) => set({ compartmentId, editor }),
  unregister: (compartmentId) =>
    set((state) => (state.compartmentId === compartmentId ? { editor: null, compartmentId: null } : state)),
  requestSelect: (pending) => set({ pending }),
  takePending: (compartmentId) => {
    const pending = get().pending;
    if (!pending || pending.compartmentId !== compartmentId) return null;
    set({ pending: null });
    return pending;
  },
}));
