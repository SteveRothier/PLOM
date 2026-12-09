import type { ReactNode } from "react";
import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { Button } from "./Button";

type Props = {
  open: boolean;
  title: string;
  description: string;
  confirmLabel: string;
  confirmVariant?: "primary" | "danger";
  confirmDisabled?: boolean;
  alternateLabel?: string;
  cancelLabel: string;
  children?: ReactNode;
  onConfirm: () => void;
  onAlternate?: () => void;
  onClose: () => void;
};

export function Dialog({
  open,
  title,
  description,
  confirmLabel,
  confirmVariant = "danger",
  confirmDisabled = false,
  alternateLabel,
  cancelLabel,
  children,
  onConfirm,
  onAlternate,
  onClose,
}: Props) {
  const cancelRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    cancelRef.current?.focus();
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-ink/30 p-4 sm:items-center">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="dialog-title"
        className="w-full max-w-md rounded-2xl bg-paper-raised p-6 shadow-lg"
      >
        <h2 id="dialog-title" className="font-reading text-2xl">
          {title}
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-muted">{description}</p>
        {children ? <div className="mt-4">{children}</div> : null}
        <div className="mt-6 flex justify-end gap-2">
          <Button ref={cancelRef} variant="quiet" onClick={onClose}>
            {cancelLabel}
          </Button>
          {alternateLabel && onAlternate ? (
            <Button variant="quiet" onClick={onAlternate}>
              {alternateLabel}
            </Button>
          ) : null}
          <Button variant={confirmVariant} disabled={confirmDisabled} onClick={onConfirm}>
            {confirmLabel}
          </Button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
