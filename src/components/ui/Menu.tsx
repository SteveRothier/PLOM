import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { MoreHorizontal } from "lucide-react";

export type MenuItem = {
  id: string;
  label: string;
  onSelect: () => void;
  tone?: "danger";
  disabled?: boolean;
  shortcut?: string;
};

type Props = {
  label: string;
  items: MenuItem[];
  trigger?: "icon" | "text";
  align?: "start" | "end";
  disabled?: boolean;
};

export function Menu({ label, items, trigger = "icon", align = "end", disabled = false }: Props) {
  const [open, setOpen] = useState(false);
  const [box, setBox] = useState<{ top: number; left?: number; right?: number } | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuId = useId();

  useEffect(() => {
    if (!open) return;
    function onPointer(event: PointerEvent) {
      const target = event.target as Node;
      if (rootRef.current?.contains(target) || menuRef.current?.contains(target)) return;
      setOpen(false);
    }
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  if (items.length === 0) return null;

  function toggle() {
    if (disabled) return;
    const rect = buttonRef.current?.getBoundingClientRect();
    if (!rect) return;
    setBox(
      align === "end"
        ? { top: rect.bottom + 4, right: Math.max(8, window.innerWidth - rect.right) }
        : { top: rect.bottom + 4, left: Math.max(8, rect.left) },
    );
    setOpen((value) => !value);
  }

  return (
    <div ref={rootRef} className="relative">
      <button
        ref={buttonRef}
        type="button"
        aria-label={trigger === "icon" ? label : undefined}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={menuId}
        disabled={disabled}
        className={
          trigger === "text"
            ? "rounded-md px-2 py-1 text-sm whitespace-nowrap text-ink hover:bg-ink/5 disabled:cursor-not-allowed disabled:opacity-40"
            : "rounded-full p-2 text-muted hover:bg-ink/5 hover:text-ink disabled:cursor-not-allowed disabled:opacity-40"
        }
        onClick={toggle}
      >
        {trigger === "text" ? label : <MoreHorizontal size={18} aria-hidden />}
      </button>
      {open && box
        ? createPortal(
            <div
              ref={menuRef}
              id={menuId}
              role="menu"
              className="fixed z-50 min-w-52 rounded-xl border border-line bg-paper-raised p-1 shadow-lg"
              style={box}
            >
              {items.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  role="menuitem"
                  aria-disabled={item.disabled || undefined}
                  disabled={item.disabled}
                  className={`flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-sm disabled:cursor-not-allowed disabled:opacity-40 ${
                    item.disabled
                      ? "text-muted"
                      : item.tone === "danger"
                        ? "text-danger hover:bg-ink/5"
                        : "text-ink hover:bg-ink/5"
                  }`}
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => {
                    if (item.disabled) return;
                    setOpen(false);
                    item.onSelect();
                  }}
                >
                  <span className="min-w-0 flex-1">{item.label}</span>
                  {item.shortcut ? <span className="text-xs text-muted">{item.shortcut}</span> : null}
                </button>
              ))}
            </div>,
            document.body,
          )
        : null}
    </div>
  );
}
