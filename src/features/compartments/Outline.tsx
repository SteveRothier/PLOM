import { useEffect, useState } from "react";
import { ChevronRight, Copy, Heading2, Lightbulb, NotebookPen, Pencil, Trash2 } from "lucide-react";
import { useTranslation } from "react-i18next";
import { childrenOf, dropDestination, hasChildren, type DropPlace } from "../../lib/compartments";
import type { OutlineNode } from "../../lib/page";
import type { CompartmentType } from "../../types/compartments";
import { Menu, type MenuItem } from "../../components/ui/Menu";

type Props = {
  items: OutlineNode[];
  editable: boolean;
  selectedId?: string | null;
  onOpen: (id: string) => void;
  onPlace: (id: string, parentId: string | null, index: number) => void;
  onToggle: (id: string, collapsed: boolean) => void;
  onRename?: (id: string) => void;
  onDuplicate?: (id: string) => void;
  onRemove?: (id: string) => void;
  onAdd?: (type: CompartmentType) => void;
};

export function Outline({
  items,
  editable,
  selectedId = null,
  onOpen,
  onPlace,
  onToggle,
  onRename,
  onDuplicate,
  onRemove,
  onAdd,
}: Props) {
  const { t } = useTranslation();
  const roots = childrenOf(items, null);
  const [folded, setFolded] = useState<Set<string>>(new Set());

  useEffect(() => {
    if (!selectedId) return;
    const row = document.querySelector(`#document-plan [data-outline-id="${CSS.escape(selectedId)}"]`);
    if (!(row instanceof HTMLElement)) return;
    const pane = row.closest(".overflow-y-auto");
    if (!(pane instanceof HTMLElement)) return;
    const rowBox = row.getBoundingClientRect();
    const paneBox = pane.getBoundingClientRect();
    if (rowBox.top >= paneBox.top && rowBox.bottom <= paneBox.bottom) return;
    row.scrollIntoView({ block: "nearest" });
  }, [selectedId]);

  function foldHeading(id: string) {
    setFolded((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  return (
    <div className="flex flex-col gap-0.5">
      {roots.length === 0 ? <p className="text-sm leading-relaxed text-muted">{t("nav.empty")}</p> : null}
      {roots.map((item) => (
        <OutlineBranch
          key={item.id}
          item={item}
          items={items}
          depth={0}
          editable={editable}
          selectedId={selectedId}
          folded={folded}
          onOpen={onOpen}
          onPlace={onPlace}
          onToggle={onToggle}
          onFoldHeading={foldHeading}
          onRename={onRename}
          onDuplicate={onDuplicate}
          onRemove={onRemove}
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

function TypeIcon({ type }: { type: OutlineNode["type"] }) {
  if (type === "heading") return null;
  const Icon = type === "idea" ? Lightbulb : type === "fiche" ? NotebookPen : type === "section" ? Heading2 : null;
  if (!Icon) return null;
  return <Icon size={14} className="shrink-0 text-muted" aria-hidden />;
}

function OutlineBranch({
  item,
  items,
  depth,
  editable,
  selectedId,
  folded,
  onOpen,
  onPlace,
  onToggle,
  onFoldHeading,
  onRename,
  onDuplicate,
  onRemove,
}: {
  item: OutlineNode;
  items: OutlineNode[];
  depth: number;
  editable: boolean;
  selectedId: string | null;
  folded: Set<string>;
  onOpen: (id: string) => void;
  onPlace: (id: string, parentId: string | null, index: number) => void;
  onToggle: (id: string, collapsed: boolean) => void;
  onFoldHeading: (id: string) => void;
  onRename?: (id: string) => void;
  onDuplicate?: (id: string) => void;
  onRemove?: (id: string) => void;
}) {
  const { t } = useTranslation();
  const [place, setPlace] = useState<DropPlace | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const nested = childrenOf(items, item.id);
  const label = item.title.trim() || t(`compartments.${item.type}`);
  const selected = item.id === selectedId;
  const collapsed = item.type === "heading" ? folded.has(item.id) : item.collapsed;
  const actions: MenuItem[] = [];
  if (onRename) actions.push({ id: "rename", icon: <Pencil size={16} />, label: t("compartments.rename"), onSelect: () => onRename(item.id) });
  if (onDuplicate) actions.push({ id: "duplicate", icon: <Copy size={16} />, label: t("compartments.duplicate"), onSelect: () => onDuplicate(item.id) });
  if (onRemove) actions.push({ id: "delete", icon: <Trash2 size={16} />, label: t("compartments.delete"), tone: "danger", onSelect: () => onRemove(item.id) });

  function onDrop(event: React.DragEvent<HTMLDivElement>) {
    event.preventDefault();
    event.stopPropagation();
    setPlace(null);
    const dragId = event.dataTransfer.getData("text/plain");
    if (!dragId) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const ratio = rect.height === 0 ? 0.5 : (event.clientY - rect.top) / rect.height;
    const nextPlace: DropPlace = ratio < 0.28 ? "before" : ratio > 0.72 || item.type === "heading" ? "after" : "inside";
    const destination = dropDestination(items, dragId, item.id, nextPlace);
    if (!destination) return;
    onPlace(dragId, destination.parentId, destination.index);
  }

  return (
    <div>
      <div
        data-outline-id={item.id}
        className={`group relative flex items-center gap-1 rounded-lg pr-1 ${selected ? "bg-accent-soft" : ""} ${place === "before" ? "border-t-2 border-accent" : ""} ${place === "after" ? "border-b-2 border-accent" : ""} ${place === "inside" ? "bg-accent-soft" : ""}`}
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
        {hasChildren(items, item.id) ? (
          <button
            type="button"
            className="rounded-full p-1 text-muted hover:bg-ink/5"
            aria-label={collapsed ? t("compartments.unfold") : t("compartments.fold")}
            aria-expanded={!collapsed}
            onClick={() => (item.type === "heading" ? onFoldHeading(item.id) : onToggle(item.id, !item.collapsed))}
          >
            <ChevronRight size={14} className={`transition ${collapsed ? "" : "rotate-90"}`} aria-hidden />
          </button>
        ) : null}
        <TypeIcon type={item.type} />
        <button
          type="button"
          draggable={editable}
          title={label}
          className={`min-w-0 flex-1 truncate py-1 text-left text-sm ${selected ? "text-accent" : "text-ink"} ${actions.length > 0 ? "group-hover:pr-7 group-focus-within:pr-7" : ""} ${menuOpen ? "pr-7" : ""}`}
          onDragStart={(event) => {
            event.dataTransfer.setData("text/plain", item.id);
            event.dataTransfer.effectAllowed = "move";
          }}
          onClick={() => onOpen(item.id)}
        >
          {label}
        </button>
        {editable && actions.length > 0 ? (
          <div className={`absolute top-0.5 right-0.5 ${menuOpen ? "flex" : "hidden group-focus-within:flex group-hover:flex"}`}>
            <Menu align="end" label={t("compartments.actions")} items={actions} onOpenChange={setMenuOpen} />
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
              folded={folded}
              onOpen={onOpen}
              onPlace={onPlace}
              onToggle={onToggle}
              onFoldHeading={onFoldHeading}
              onRename={onRename}
              onDuplicate={onDuplicate}
              onRemove={onRemove}
            />
          ))}
    </div>
  );
}
