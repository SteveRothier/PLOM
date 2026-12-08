import { useCallback, useState } from "react";

export function useOpenCompartment(focusId: string | null, scopeId: string, editable: boolean) {
  const [openId, setOpenId] = useState<string | null>(null);
  const [seenFocus, setSeenFocus] = useState<string | null>(null);
  const [seenScope, setSeenScope] = useState(scopeId);

  if (scopeId !== seenScope) {
    setSeenScope(scopeId);
    setSeenFocus(focusId);
    setOpenId(editable ? focusId : null);
  } else if (focusId !== seenFocus) {
    setSeenFocus(focusId);
    if (focusId && editable) setOpenId(focusId);
  }

  const close = useCallback(() => setOpenId(null), []);

  const open = useCallback((id: string) => {
    setOpenId(id);
    requestAnimationFrame(() => {
      document.getElementById(`compartment-${id}`)?.scrollIntoView({ behavior: "smooth", block: "start" });
      const title = document.getElementById(`compartment-title-${id}`);
      if (title instanceof HTMLElement) title.focus();
    });
  }, []);

  return { openId: editable ? openId : null, setOpenId, open, close };
}
