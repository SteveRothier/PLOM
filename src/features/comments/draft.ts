import { create } from "zustand";

export type CommentDraft = {
  quote: string;
  from: number;
  to: number;
};

type CommentUi = {
  draft: CommentDraft | null;
  focusId: string | null;
  start: (draft: CommentDraft) => void;
  clear: () => void;
  focus: (id: string | null) => void;
};

export const useCommentUi = create<CommentUi>((set) => ({
  draft: null,
  focusId: null,
  start: (draft) => set({ draft, focusId: null }),
  clear: () => set({ draft: null }),
  focus: (id) => set({ focusId: id, draft: null }),
}));
