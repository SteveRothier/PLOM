import { useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Check, ChevronDown, ChevronLeft, ChevronRight, MoreHorizontal } from "lucide-react";
import { useTranslation } from "react-i18next";

export type MenuItem = {
  id: string;
  label?: string;
  labelStyle?: CSSProperties;
  onSelect?: () => void;
  tone?: "danger";
  disabled?: boolean;
  checked?: boolean;
  selected?: boolean;
  heading?: boolean;
  shortcut?: string;
  icon?: ReactNode;
  children?: MenuItem[];
  separator?: boolean;
};

type Anchor = { top: number; left: number; width: number; height: number };

type Props = {
  label: string;
  items: MenuItem[];
  trigger?: "icon" | "text";
  appearance?: "plain" | "field";
  align?: "start" | "end";
  disabled?: boolean;
  className?: string;
  minWidth?: number;
  triggerContent?: ReactNode;
  onOpenChange?: (open: boolean) => void;
};

export const menuPanelClass =
  "z-50 min-w-64 max-h-[min(24rem,70vh)] overflow-y-auto rounded-md border border-line bg-paper-raised p-1 shadow-[0_8px_24px_rgba(28,25,21,0.08)]";

export function useNarrowMenu() {
  const [narrow, setNarrow] = useState(() => window.matchMedia("(max-width: 767px)").matches);
  useEffect(() => {
    const media = window.matchMedia("(max-width: 767px)");
    const sync = () => setNarrow(media.matches);
    media.addEventListener("change", sync);
    return () => media.removeEventListener("change", sync);
  }, []);
  return narrow;
}

function enabledIndexes(items: MenuItem[]) {
  return items.flatMap((item, index) => (item.separator || item.heading || item.disabled ? [] : [index]));
}

function clamp(anchor: Anchor, width: number, height: number, placement: "below" | "side", align: "start" | "end" = "start") {
  const margin = 8;
  let left = placement === "side" ? anchor.left + anchor.width + 4 : anchor.left;
  if (placement === "below" && align === "end") left = anchor.left + anchor.width - width;
  let top = placement === "side" ? anchor.top : anchor.top + anchor.height + 4;
  if (left + width > window.innerWidth - margin) left = anchor.left - width - 4;
  if (left < margin) left = margin;
  if (left + width > window.innerWidth - margin) left = Math.max(margin, window.innerWidth - width - margin);
  if (top + height > window.innerHeight - margin) top = anchor.top - height - 4;
  if (top < margin) top = Math.max(margin, window.innerHeight - height - margin);
  return { top, left };
}

export function Menu({
  label,
  items,
  trigger = "icon",
  appearance = "plain",
  align = "end",
  disabled = false,
  className = "",
  minWidth,
  triggerContent,
  onOpenChange,
}: Props) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuId = useId();

  function setOpened(next: boolean) {
    setOpen(next);
    onOpenChange?.(next);
  }

  if (items.length === 0) return null;

  function toggle() {
    if (disabled) return;
    setOpened(!open);
  }

  const rect = buttonRef.current?.getBoundingClientRect();
  const anchor: Anchor | null =
    open && rect ? { top: rect.top, left: rect.left, width: rect.width, height: rect.height } : null;

  return (
    <div ref={rootRef} className={`relative ${className}`}>
      <button
        ref={buttonRef}
        type="button"
        aria-label={trigger === "text" && !triggerContent ? undefined : label}
        title={label}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={menuId}
        disabled={disabled}
        className={
          triggerContent
            ? "rounded-md p-1.5 text-ink hover:bg-ink/5 disabled:cursor-not-allowed disabled:opacity-40"
            : appearance === "field"
              ? "flex h-7 max-w-44 items-center gap-0.5 rounded-md px-1.5 text-sm whitespace-nowrap text-ink hover:bg-ink/5 disabled:cursor-not-allowed disabled:opacity-40"
              : trigger === "text"
                ? "rounded-md px-2 py-1 text-sm whitespace-nowrap text-ink hover:bg-ink/5 disabled:cursor-not-allowed disabled:opacity-40"
                : "rounded-md p-1.5 text-muted hover:bg-ink/5 hover:text-ink disabled:cursor-not-allowed disabled:opacity-40"
        }
        onMouseDown={(event) => event.preventDefault()}
        onClick={toggle}
      >
        {triggerContent ? (
          triggerContent
        ) : appearance === "field" ? (
          <>
            <span className="min-w-0 truncate">{label}</span>
            <ChevronDown size={14} className="shrink-0 text-muted/80" aria-hidden />
          </>
        ) : trigger === "text" ? (
          label
        ) : (
          <MoreHorizontal size={16} aria-hidden />
        )}
      </button>
      {open && anchor ? (
        <FloatingMenu
          id={menuId}
          label={label}
          items={items}
          anchor={anchor}
          align={align}
          minWidth={minWidth}
          ignore={rootRef}
          onClose={() => setOpened(false)}
        />
      ) : null}
    </div>
  );
}

export function FloatingMenu({
  id,
  label,
  items,
  anchor,
  align = "start",
  minWidth,
  ignore,
  onClose,
}: {
  id?: string;
  label: string;
  items: MenuItem[];
  anchor: Anchor;
  align?: "start" | "end";
  minWidth?: number;
  ignore?: React.RefObject<HTMLElement | null>;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const narrow = useNarrowMenu();
  const [path, setPath] = useState<string[]>([]);
  const [active, setActive] = useState(() => enabledIndexes(items)[0] ?? 0);
  const [tick, setTick] = useState(0);
  const rootRef = useRef<HTMLDivElement>(null);

  const levels = [items];
  for (const id of path) {
    const parent = levels[levels.length - 1]?.find((item) => item.id === id);
    if (!parent?.children?.length) break;
    levels.push(parent.children);
  }
  const current = levels[levels.length - 1] ?? items;
  const choices = enabledIndexes(current);
  const choiceKey = choices.join(",");

  useLayoutEffect(() => {
    setTick((value) => value + 1);
  }, [path, items]);

  useEffect(() => {
    function onPointer(event: PointerEvent) {
      const target = event.target as Node;
      if (rootRef.current?.contains(target) || ignore?.current?.contains(target)) return;
      onClose();
    }
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        if (path.length > 0) setPath((value) => value.slice(0, -1));
        else onClose();
        return;
      }
      if (choices.length === 0) return;
      const at = choices.indexOf(active);
      const currentIndex = at === -1 ? -1 : at;
      if (event.key === "ArrowDown") {
        event.preventDefault();
        setActive(choices[(currentIndex + 1) % choices.length] ?? choices[0] ?? 0);
      } else if (event.key === "ArrowUp") {
        event.preventDefault();
        setActive(choices[(currentIndex - 1 + choices.length) % choices.length] ?? choices[0] ?? 0);
      } else if (event.key === "Home") {
        event.preventDefault();
        setActive(choices[0] ?? 0);
      } else if (event.key === "End") {
        event.preventDefault();
        setActive(choices[choices.length - 1] ?? 0);
      } else if (event.key === "ArrowRight") {
        const item = current[active];
        if (!item?.children?.length) return;
        event.preventDefault();
        setPath([...path, item.id]);
        setActive(enabledIndexes(item.children)[0] ?? 0);
      } else if (event.key === "ArrowLeft") {
        if (path.length === 0) return;
        event.preventDefault();
        setPath((value) => value.slice(0, -1));
      } else if (event.key === "Enter") {
        const item = current[active];
        if (!item || item.disabled || item.separator || item.heading) return;
        event.preventDefault();
        if (item.children?.length) {
          setPath([...path, item.id]);
          setActive(enabledIndexes(item.children)[0] ?? 0);
          return;
        }
        onClose();
        item.onSelect?.();
      }
    }
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [active, choiceKey, current, ignore, narrow, onClose, path]);

  function choose(item: MenuItem, depth: number) {
    if (item.disabled || item.separator || item.heading) return;
    if (item.children?.length) {
      setPath([...path.slice(0, depth), item.id]);
      setActive(enabledIndexes(item.children)[0] ?? 0);
      return;
    }
    onClose();
    item.onSelect?.();
  }

  if (narrow) {
    return createPortal(
      <div ref={rootRef} className="fixed inset-0 z-50 flex items-end bg-ink/30" onMouseDown={(event) => event.preventDefault()}>
        <div id={id} role="menu" aria-label={label} className="max-h-[70vh] w-full overflow-y-auto rounded-t-md border border-line bg-paper-raised p-2 pb-4">
          {path.length > 0 ? (
            <button type="button" className="mb-1 flex items-center gap-2 rounded-md px-2 py-2 text-sm text-muted" onClick={() => setPath((value) => value.slice(0, -1))}>
              <ChevronLeft size={16} aria-hidden />
              {t("chrome.menuBack")}
            </button>
          ) : null}
          <ItemList items={current} active={active} onActive={setActive} onChoose={(item) => choose(item, path.length)} roomy />
        </div>
      </div>,
      document.body,
    );
  }

  return createPortal(
    <div ref={rootRef}>
      {levels.map((level, index) => (
        <Level
          key={path.slice(0, index).join("/") || "root"}
          id={index === 0 ? id : undefined}
          label={label}
          items={level}
          anchor={index === 0 ? anchor : null}
          align={index === 0 ? align : "start"}
          tick={tick}
          minWidth={minWidth}
          parentId={path[index - 1]}
          active={index === levels.length - 1 ? active : level.findIndex((item) => item.id === path[index])}
          onActive={index === levels.length - 1 ? setActive : undefined}
          onChoose={(item) => choose(item, index)}
          onHover={(item) => {
            if (item.children?.length) {
              setPath([...path.slice(0, index), item.id]);
              return;
            }
            setPath(path.slice(0, index));
          }}
        />
      ))}
    </div>,
    document.body,
  );
}

function Level({
  id,
  label,
  items,
  anchor,
  align,
  tick,
  minWidth,
  parentId,
  active,
  onActive,
  onChoose,
  onHover,
}: {
  id?: string;
  label: string;
  items: MenuItem[];
  anchor: Anchor | null;
  align: "start" | "end";
  tick: number;
  minWidth?: number;
  parentId?: string;
  active: number;
  onActive?: (index: number) => void;
  onChoose: (item: MenuItem) => void;
  onHover: (item: MenuItem) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState<{ top: number; left: number } | null>(null);

  useLayoutEffect(() => {
    const panel = ref.current;
    if (!panel) return;
    const source = anchor
      ? anchor
      : document.getElementById(`menu-item-${parentId}`)?.getBoundingClientRect();
    if (!source) return;
    const rect = "width" in source ? source : source;
    const width = panel.offsetWidth;
    const height = panel.offsetHeight;
    const placed = clamp(
      { top: rect.top, left: rect.left, width: rect.width, height: rect.height },
      width,
      height,
      anchor ? "below" : "side",
      align,
    );
    setBox(placed);
  }, [align, anchor, items, parentId, tick]);

  return (
    <div
      ref={ref}
      id={id}
      role="menu"
      aria-label={label}
      className={`fixed ${menuPanelClass}`}
      style={box ? { top: box.top, left: box.left, minWidth } : { top: -9999, left: 0, minWidth }}
      onMouseDown={(event) => event.preventDefault()}
    >
      <ItemList items={items} active={active} onActive={onActive} onChoose={onChoose} onHover={onHover} />
    </div>
  );
}

function ItemList({
  items,
  active,
  onActive,
  onChoose,
  onHover,
  roomy = false,
}: {
  items: MenuItem[];
  active: number;
  onActive?: (index: number) => void;
  onChoose: (item: MenuItem) => void;
  onHover?: (item: MenuItem) => void;
  roomy?: boolean;
}) {
  return (
    <>
      {items.map((item, index) =>
        item.separator ? (
          <div key={item.id} className="-mx-1 my-1 h-px bg-line" role="separator" />
        ) : item.heading ? (
          <p key={item.id} className="px-2 pt-2 pb-1 text-[11px] tracking-wide text-muted uppercase">
            {item.label}
          </p>
        ) : (
          <button
            key={item.id}
            id={`menu-item-${item.id}`}
            type="button"
            role="menuitem"
            aria-disabled={item.disabled || undefined}
            aria-checked={item.checked || undefined}
            aria-haspopup={item.children?.length ? "menu" : undefined}
            disabled={item.disabled}
            className={`flex min-h-8 w-full items-center gap-3 rounded-sm text-left text-sm disabled:cursor-not-allowed disabled:opacity-40 ${
              roomy ? "px-3 py-2.5" : "px-2"
            } ${
              item.disabled
                ? "text-muted"
                : item.tone === "danger"
                  ? "text-danger hover:bg-ink/5"
                  : "text-ink hover:bg-ink/5"
            } ${index === active || item.selected || item.checked ? "bg-ink/5" : ""}`}
            onMouseEnter={() => {
              onActive?.(index);
              onHover?.(item);
            }}
            onClick={() => onChoose(item)}
          >
            <span className="flex w-4 shrink-0 items-center justify-center">
              {item.checked && !item.icon ? <Check size={14} aria-hidden /> : item.icon}
            </span>
            <span className="min-w-0 flex-1 truncate" style={item.labelStyle}>
              {item.label}
            </span>
            {item.shortcut ? <span className="shrink-0 text-xs text-muted">{item.shortcut}</span> : null}
            {item.children?.length ? <ChevronRight size={14} className="shrink-0 text-muted" aria-hidden /> : null}
          </button>
        ),
      )}
    </>
  );
}
