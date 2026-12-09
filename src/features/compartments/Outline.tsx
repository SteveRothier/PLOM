import { useState } from "react";
import { ChevronRight, Copy, Heading, Heading2, Lightbulb, NotebookPen, Pencil, Trash2 } from "lucide-react";
import { useTranslation } from "react-i18next";
import { childrenOf, dropDestination, hasChildren, type DropPlace } from "../../lib/compartments";
import type { OutlineNode } from "../../lib/page";
import type { CompartmentType } from "../../types/compartments";
import { Menu } from "../../components/ui/Menu";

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
          onOpen={onOpen}
          onPlace={onPlace}
          onToggle={onToggle}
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
  const Icon = type === "idea" ? Lightbulb : type === "fiche" ? NotebookPen : type === "heading" ? Heading : Heading2;
  return <Icon size={14} className="shrink-0 text-muted" aria-hidden />;
}

function OutlineBranch({
  item,
  items,
  depth,
  editable,
  selectedId,
  onOpen,
  onPlace,
  onToggle,
  onRename,
  onDuplicate,
  onRemove,
}: {
  item: OutlineNode;
  items: OutlineNode[];
  depth: number;
  editable: boolean;
  selectedId: string | null;
  onOpen: (id: string) => void;
  onPlace: (id: string, parentId: string | null, index: number) => void;
  onToggle: (id: string, collapsed: boolean) => void;
  onRename?: (id: string) => void;
  onDuplicate?: (id: string) => void;
  onRemove?: (id: string) => void;
}) {
  const { t } = useTranslation();
  const [place, setPlace] = useState<DropPlace | null>(null);
  const nested = childrenOf(items, item.id);
  const label = item.title.trim() || t(`compartments.${item.type}`);
  const selected = item.id === selectedId;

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
        className={`group relative flex items-center gap-1 rounded-lg pr-2 ${selected ? "bg-accent-soft" : ""} ${place === "before" ? "border-t-2 border-accent" : ""} ${place === "after" ? "border-b-2 border-accent" : ""} ${place === "inside" ? "bg-accent-soft" : ""}`}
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
            aria-label={item.collapsed ? t("compartments.unfold") : t("compartments.fold")}
            aria-expanded={!item.collapsed}
            onClick={() => onToggle(item.id, !item.collapsed)}
          >
            <ChevronRight size={14} className={`transition ${item.collapsed ? "" : "rotate-90"}`} aria-hidden />
          </button>
        ) : (
          <span className="w-6" />
        )}
        <TypeIcon type={item.type} />
        <button
          type="button"
          draggable={editable}
          className={`min-w-0 flex-1 truncate py-1 text-left text-sm ${selected ? "text-accent" : "text-ink"} ${editable ? "pr-16" : ""}`}
          onDragStart={(event) => {
            event.dataTransfer.setData("text/plain", item.id);
            event.dataTransfer.effectAllowed = "move";
          }}
          onClick={() => onOpen(item.id)}
        >
          {label}
        </button>
        {editable ? (
          <div className="absolute top-0.5 right-1 hidden items-center group-focus-within:flex group-hover:flex">
            {onRename ? (
              <button
                type="button"
                className="rounded-full p-1 text-muted hover:bg-ink/5 hover:text-ink"
                aria-label={t("compartments.rename")}
                onClick={() => onRename(item.id)}
              >
                <Pencil size={13} aria-hidden />
              </button>
            ) : null}
            {onDuplicate ? (
              <button
                type="button"
                className="rounded-full p-1 text-muted hover:bg-ink/5 hover:text-ink"
                aria-label={t("compartments.duplicate")}
                onClick={() => onDuplicate(item.id)}
              >
                <Copy size={13} aria-hidden />
              </button>
            ) : null}
            {onRemove ? (
              <button
                type="button"
                className="rounded-full p-1 text-muted hover:bg-ink/5 hover:text-danger"
                aria-label={t("compartments.delete")}
                onClick={() => onRemove(item.id)}
              >
                <Trash2 size={13} aria-hidden />
              </button>
            ) : null}
          </div>
        ) : null}
      </div>
      {item.collapsed
        ? null
        : nested.map((child) => (
            <OutlineBranch
              key={child.id}
              item={child}
              items={items}
              depth={depth + 1}
              editable={editable}
              selectedId={selectedId}
              onOpen={onOpen}
              onPlace={onPlace}
              onToggle={onToggle}
              onRename={onRename}
              onDuplicate={onDuplicate}
              onRemove={onRemove}
            />
          ))}
    </div>
  );
}
