import { useState } from "react";
import { ChevronRight } from "lucide-react";
import { useTranslation } from "react-i18next";
import { childrenOf, dropDestination, hasChildren, type DropPlace } from "../../lib/compartments";
import type { Compartment } from "../../types/compartments";

type Props = {
  items: Compartment[];
  editable: boolean;
  onOpen: (id: string) => void;
  onPlace: (id: string, parentId: string | null, index: number) => void;
  onToggle: (id: string, collapsed: boolean) => void;
};

export function Outline({ items, editable, onOpen, onPlace, onToggle }: Props) {
  const { t } = useTranslation();
  const roots = childrenOf(items, null);
  if (roots.length === 0) {
    return <p className="text-sm leading-relaxed text-muted">{t("nav.empty")}</p>;
  }
  return (
    <div className="flex flex-col gap-0.5">
      {roots.map((item) => (
        <OutlineBranch
          key={item.id}
          item={item}
          items={items}
          depth={0}
          editable={editable}
          onOpen={onOpen}
          onPlace={onPlace}
          onToggle={onToggle}
        />
      ))}
    </div>
  );
}

function OutlineBranch({
  item,
  items,
  depth,
  editable,
  onOpen,
  onPlace,
  onToggle,
}: {
  item: Compartment;
  items: Compartment[];
  depth: number;
  editable: boolean;
  onOpen: (id: string) => void;
  onPlace: (id: string, parentId: string | null, index: number) => void;
  onToggle: (id: string, collapsed: boolean) => void;
}) {
  const { t } = useTranslation();
  const [place, setPlace] = useState<DropPlace | null>(null);
  const nested = childrenOf(items, item.id);
  const label = item.title.trim() || t(`compartments.${item.type}`);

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
        className={`flex items-center gap-1 rounded-lg pr-2 ${place === "before" ? "border-t-2 border-accent" : ""} ${place === "after" ? "border-b-2 border-accent" : ""} ${place === "inside" ? "bg-accent-soft" : ""}`}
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
        <button
          type="button"
          draggable={editable}
          className="min-w-0 flex-1 truncate py-1 text-left text-sm text-ink"
          onDragStart={(event) => {
            event.dataTransfer.setData("text/plain", item.id);
            event.dataTransfer.effectAllowed = "move";
          }}
          onClick={() => onOpen(item.id)}
        >
          {label}
        </button>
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
              onOpen={onOpen}
              onPlace={onPlace}
              onToggle={onToggle}
            />
          ))}
    </div>
  );
}
