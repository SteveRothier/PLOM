import { useEffect, useState } from "react";
import { ChevronDown, ChevronRight, Copy, Pencil, Trash2 } from "lucide-react";
import { useTranslation } from "react-i18next";
import { childrenOf, dropDestination, hasChildren, type DropPlace } from "../../lib/compartments";
import type { OutlineNode } from "../../lib/page";
import type { CompartmentType } from "../../types/compartments";
import { Menu, type MenuItem } from "../../components/ui/Menu";

type Props = {
  items: OutlineNode[];
  editable: boolean;
  selectedId?: string | null;
  pickedId?: string | null;
  followedId?: string | null;
  query?: string;
  foldRequest?: number;
  moreItems?: (item: OutlineNode) => MenuItem[];
  onOpen: (id: string) => void;
  onPlace: (id: string, parentId: string | null, index: number) => void;
  onToggle: (id: string, collapsed: boolean) => void;
  onRename?: (id: string) => void;
  onDuplicate?: (id: string) => void;
  onRemove?: (id: string) => void;
  onAdd?: (type: CompartmentType) => void;
  quietEmpty?: boolean;
  lead?: boolean;
};

export function Outline({
  items,
  editable,
  selectedId = null,
  pickedId = null,
  followedId = null,
  query = "",
  foldRequest = 0,
  moreItems,
  onOpen,
  onPlace,
  onToggle,
  onRename,
  onDuplicate,
  onRemove,
  onAdd,
  quietEmpty = false,
  lead = false,
}: Props) {
  const { t } = useTranslation();
  const roots = childrenOf(items, null);
  const visible = visibleIds(items, query);
  const [folded, setFolded] = useState<Set<string>>(new Set());
  const shown = visible ? roots.filter((item) => visible.has(item.id)) : roots;

  useEffect(() => {
    if (foldRequest === 0) return;
    if (foldRequest > 0) {
      setFolded(new Set());
      return;
    }
    setFolded(new Set(items.filter((item) => hasChildren(items, item.id)).map((item) => item.id)));
  }, [foldRequest, items]);

  useEffect(() => {
    const target = followedId || pickedId || selectedId;
    if (!target) return;
    const row = document.querySelector(`#document-plan [data-outline-id="${CSS.escape(target)}"]`);
    if (!(row instanceof HTMLElement)) return;
    const pane = row.closest(".overflow-y-auto");
    if (!(pane instanceof HTMLElement)) return;
    const rowBox = row.getBoundingClientRect();
    const paneBox = pane.getBoundingClientRect();
    if (rowBox.top >= paneBox.top && rowBox.bottom <= paneBox.bottom) return;
    row.scrollIntoView({ block: "nearest" });
  }, [followedId, pickedId, selectedId]);

  function foldHeading(id: string) {
    setFolded((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  return (
    <div className="flex flex-col">
      {roots.length === 0 && !quietEmpty ? <p className="text-sm leading-relaxed text-muted">{t("nav.emptyPage")}</p> : null}
      {roots.length > 0 && shown.length === 0 && !quietEmpty ? <p className="px-1 py-2 text-[12px] text-muted">{t("nav.noMatch")}</p> : null}
      {shown.map((item, index) => (
        <OutlineBranch
          key={item.id}
          item={item}
          items={items}
          depth={0}
          lead={lead && index === 0}
          editable={editable}
          selectedId={pickedId || selectedId}
          followedId={followedId}
          visible={visible}
          forceOpen={query.trim().length > 0}
          folded={folded}
          onOpen={onOpen}
          onPlace={onPlace}
          onToggle={onToggle}
          onFoldHeading={foldHeading}
          onRename={onRename}
          onDuplicate={onDuplicate}
          onRemove={onRemove}
          moreItems={moreItems}
        />
      ))}
      {editable && onAdd ? (
        <div className="mt-3">
          <Menu
            trigger="text"
            align="start"
            label={t("chrome.add")}
            items={[
              { id: "section", label: t("compartments.section"), onSelect: () => onAdd("section") },
              { id: "idea", label: t("compartments.idea"), onSelect: () => onAdd("idea") },
              { id: "fiche", label: t("compartments.fiche"), onSelect: () => onAdd("fiche") },
            ]}
          />
        </div>
      ) : null}
    </div>
  );
}

function OutlineBranch({
  item,
  items,
  depth,
  lead = false,
  editable,
  selectedId,
  followedId,
  visible,
  forceOpen,
  folded,
  onOpen,
  onPlace,
  onToggle,
  onFoldHeading,
  onRename,
  onDuplicate,
  onRemove,
  moreItems,
}: {
  item: OutlineNode;
  items: OutlineNode[];
  depth: number;
  lead?: boolean;
  editable: boolean;
  selectedId: string | null;
  followedId: string | null;
  visible: Set<string> | null;
  forceOpen: boolean;
  folded: Set<string>;
  onOpen: (id: string) => void;
  onPlace: (id: string, parentId: string | null, index: number) => void;
  onToggle: (id: string, collapsed: boolean) => void;
  onFoldHeading: (id: string) => void;
  onRename?: (id: string) => void;
  onDuplicate?: (id: string) => void;
  onRemove?: (id: string) => void;
  moreItems?: (item: OutlineNode) => MenuItem[];
}) {
  const { t } = useTranslation();
  const [place, setPlace] = useState<DropPlace | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const nested = childrenOf(items, item.id).filter((child) => !visible || visible.has(child.id));
  const label = item.title.trim() || t(`compartments.${item.type}`);
  const selected = item.id === selectedId;
  const collapsed = lead ? false : forceOpen ? false : folded.has(item.id) || (item.type !== "heading" && item.collapsed);
  const provided = moreItems?.(item) ?? [];
  const seen = new Set(provided.map((entry) => entry.id));
  const actions: MenuItem[] = [...provided];
  if (onRename && !seen.has("rename")) actions.push({ id: "rename", icon: <Pencil size={16} />, label: t("compartments.rename"), onSelect: () => onRename(item.id) });
  if (onDuplicate && !seen.has("duplicate")) actions.push({ id: "duplicate", icon: <Copy size={16} />, label: t("compartments.duplicate"), onSelect: () => onDuplicate(item.id) });
  if (onRemove && !seen.has("delete")) actions.push({ id: "delete", icon: <Trash2 size={16} />, label: t("compartments.delete"), tone: "danger", onSelect: () => onRemove(item.id) });
  const menu = actions.map((entry) => revealAdded(entry, () => openBranch()));

  function openBranch() {
    if (folded.has(item.id)) onFoldHeading(item.id);
    if (item.type !== "heading" && item.collapsed) onToggle(item.id, false);
  }

  function onDrop(event: React.DragEvent<HTMLDivElement>) {
    event.preventDefault();
    event.stopPropagation();
    setPlace(null);
    const dragId = event.dataTransfer.getData("text/plain");
    if (!dragId) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const ratio = rect.height === 0 ? 0.5 : (event.clientY - rect.top) / rect.height;
    const nextPlace: DropPlace = ratio < 0.28 ? "before" : ratio > 0.72 ? "after" : "inside";
    const destination = dropDestination(items, dragId, item.id, nextPlace);
    if (!destination) return;
    onPlace(dragId, destination.parentId, destination.index);
  }

  return (
    <div>
      <div
        data-outline-id={item.id}
        className={`group relative flex h-7 items-center rounded-sm pr-0.5 ${place === "before" ? "shadow-[inset_0_2px_0_0_var(--color-accent)]" : ""} ${place === "after" ? "shadow-[inset_0_-2px_0_0_var(--color-accent)]" : ""} ${place === "inside" ? "bg-ink/10" : selected ? "bg-ink/[0.06]" : "hover:bg-ink/[0.04]"}`}
        style={{ paddingLeft: `${depth * 12}px` }}
        onDragOver={(event) => {
          if (!editable) return;
          event.preventDefault();
          const rect = event.currentTarget.getBoundingClientRect();
          const ratio = rect.height === 0 ? 0.5 : (event.clientY - rect.top) / rect.height;
          setPlace(ratio < 0.28 ? "before" : ratio > 0.72 ? "after" : "inside");
        }}
        onDragLeave={() => setPlace(null)}
        onDrop={editable ? onDrop : undefined}
      >
        {selected ? <span className="absolute inset-y-1 left-0 w-0.5 rounded-full bg-accent/80" aria-hidden /> : null}
        {hasChildren(items, item.id) && !lead ? (
          <button
            type="button"
            className="flex h-7 w-3.5 shrink-0 items-center justify-center text-muted hover:text-ink"
            aria-label={collapsed ? t("compartments.unfold") : t("compartments.fold")}
            aria-expanded={!collapsed}
            onClick={() => (item.type === "heading" || folded.has(item.id) ? onFoldHeading(item.id) : onToggle(item.id, !item.collapsed))}
          >
            {collapsed ? <ChevronRight size={12} strokeWidth={1.75} aria-hidden /> : <ChevronDown size={12} strokeWidth={1.75} aria-hidden />}
          </button>
        ) : null}
        <button
          type="button"
          draggable={editable}
          title={label}
          className={`flex h-full min-w-0 flex-1 items-center truncate text-left text-[13px] font-normal text-ink ${menu.length > 0 ? "group-hover:pr-6 group-focus-within:pr-6" : ""} ${menuOpen ? "pr-6" : ""}`}
          onDragStart={(event) => {
            event.dataTransfer.setData("text/plain", item.id);
            event.dataTransfer.effectAllowed = "move";
          }}
          onClick={() => onOpen(item.id)}
        >
          {label}
        </button>
        {menu.length > 0 ? (
          <div className={`absolute top-0.5 right-0.5 ${menuOpen ? "flex" : "hidden group-focus-within:flex group-hover:flex"}`}>
            <Menu align="end" label={t("compartments.actions")} items={menu} onOpenChange={setMenuOpen} />
          </div>
        ) : null}
      </div>
      {collapsed
        ? null
        : nested.map((child) => (
            <OutlineBranch
              key={child.id}
              item={child}
              items={items}
              depth={depth + 1}
              editable={editable}
              selectedId={selectedId}
              followedId={followedId}
              visible={visible}
              forceOpen={forceOpen}
              folded={folded}
              onOpen={onOpen}
              onPlace={onPlace}
              onToggle={onToggle}
              onFoldHeading={onFoldHeading}
              onRename={onRename}
              onDuplicate={onDuplicate}
              onRemove={onRemove}
              moreItems={moreItems}
            />
          ))}
    </div>
  );
}

function revealAdded(entry: MenuItem, ensure: () => void): MenuItem {
  return {
    ...entry,
    onSelect: entry.onSelect
      ? () => {
          if (entry.id === "add" || entry.id.startsWith("add-")) ensure();
          entry.onSelect?.();
        }
      : entry.onSelect,
    children: entry.children?.map((child) => revealAdded(child, ensure)),
  };
}

function visibleIds(items: OutlineNode[], query: string) {
  const needle = query.trim().toLowerCase();
  if (!needle) return null;
  const byId = new Map(items.map((item) => [item.id, item]));
  const keep = new Set<string>();
  for (const item of items) {
    if (!item.title.toLowerCase().includes(needle)) continue;
    let current: OutlineNode | undefined = item;
    while (current) {
      keep.add(current.id);
      current = current.parentId ? byId.get(current.parentId) : undefined;
    }
  }
  return keep;
}
