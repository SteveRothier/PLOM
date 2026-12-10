import { useEffect, useRef, useState, type DragEvent } from "react";
import { ChevronDown, ChevronRight, Plus, Star } from "lucide-react";
import { useTranslation } from "react-i18next";
import type { JSONContent } from "@tiptap/core";
import { Menu, type MenuItem } from "../../components/ui/Menu";
import { textStyles } from "../../editor/headings";
import { useEditorSession } from "../../editor/session";
import { Outline } from "../compartments/Outline";
import { childrenOf, dropDestination, type DropPlace } from "../../lib/compartments";
import { compartmentDestinations, summaryFromPage, tocHeadingFromPage, type OutlineNode, type SummaryNode } from "../../lib/page";
import { scrollDocumentTo } from "../../lib/scrollDocument";
import { useUiStore } from "../../stores/uiStore";
import type { CompartmentType } from "../../types/compartments";

const emptyFavoriteIds: string[] = [];

type Props = {
  documentId: string;
  editable: boolean;
  page: JSONContent;
  items: OutlineNode[];
  followedId: string | null;
  pickedId: string | null;
  onPick: (id: string) => void;
  onOpen: (id: string) => void;
  onPlace: (id: string, parentId: string | null, index: number) => void;
  onToggle: (id: string, collapsed: boolean) => void;
  onRename: (id: string) => void;
  onDuplicate: (id: string) => void;
  onRemove: (id: string) => void;
  onAdd?: (type: CompartmentType) => void;
  onAddChild: (id: string, kind: "heading" | CompartmentType) => void;
  onLevel: (id: string, level: 1 | 2 | 3 | 4 | 5) => void;
  onTransform: (id: string, type: CompartmentType) => void;
  onMove: (id: string, parentId: string) => void;
  onSaveTemplate: (id: string) => void;
  onCopyLink: (id: string) => void;
};

export function SideNav(props: Props) {
  const favoriteIds = useUiStore((state) => state.favorites[props.documentId] ?? emptyFavoriteIds);
  const [foldRequest, setFoldRequest] = useState(0);
  return (
    <div className="h-full min-h-0">
      <PlanTab {...props} foldRequest={foldRequest} onFold={setFoldRequest} favoriteIds={favoriteIds} />
    </div>
  );
}

function PlanTab({
  items,
  page,
  editable,
  followedId,
  pickedId,
  foldRequest,
  onFold,
  favoriteIds,
  onPick,
  onOpen,
  ...actions
}: Props & {
  foldRequest: number;
  onFold: (value: number) => void;
  favoriteIds: string[];
}) {
  const { t } = useTranslation();
  const scrollRef = useRef<HTMLDivElement>(null);
  const [query, setQuery] = useState("");
  const [openKeys, setOpenKeys] = useState<Set<string>>(new Set());
  const summary = summaryFromPage(page);
  const needle = query.trim().toLowerCase();
  const visibleSummary = needle ? filterSummary(summary, needle) : summary;
  const toc = summary.length > 0 ? tocHeadingFromPage(page) : null;
  const showToc = Boolean(toc && (!needle || toc.text.toLowerCase().includes(needle)));
  const tocSelected = Boolean(toc?.id && toc.id === pickedId);
  const outlineItems = summary.length > 0 ? withoutSummaryHeadings(items, summary, toc?.id ?? null) : items;
  const searching = needle.length > 0;
  const currentKey = visibleSummaryKey(summary, followedId || pickedId, openKeys, searching);
  useEffect(() => {
    if (foldRequest === 0) return;
    setOpenKeys(foldRequest > 0 ? new Set(summaryBranchKeys(summary)) : new Set());
  }, [foldRequest]);
  useEffect(() => {
    if (!currentKey) return;
    const row = document.querySelector(`#document-plan [data-summary-key="${CSS.escape(currentKey)}"]`);
    if (!(row instanceof HTMLElement)) return;
    const pane = scrollRef.current;
    if (!pane) return;
    const rowBox = row.getBoundingClientRect();
    const paneBox = pane.getBoundingClientRect();
    if (rowBox.top >= paneBox.top && rowBox.bottom <= paneBox.bottom) return;
    row.scrollIntoView({ block: "nearest" });
  }, [currentKey]);
  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="shrink-0 border-b border-line/80 pr-2 pb-2 pl-1">
        <div className="flex items-center gap-0.5">
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={t("nav.filterPlan")}
            aria-label={t("nav.filterPlan")}
            className="h-7 min-w-0 flex-1 rounded-md bg-transparent px-1.5 text-[12px] text-ink outline-none placeholder:text-muted/70 focus:bg-ink/[0.04]"
          />
          {editable && actions.onAdd ? (
            <Menu
              align="end"
              label={t("chrome.add")}
              triggerContent={<Plus size={14} aria-hidden />}
              items={[
                { id: "section", label: t("compartments.section"), onSelect: () => actions.onAdd?.("section") },
                { id: "idea", label: t("compartments.idea"), onSelect: () => actions.onAdd?.("idea") },
                { id: "fiche", label: t("compartments.fiche"), onSelect: () => actions.onAdd?.("fiche") },
              ]}
            />
          ) : null}
          <Menu
            align="end"
            label={t("nav.planOptions")}
            items={[
              { id: "expand", label: t("nav.expandAll"), onSelect: () => onFold(Date.now()) },
              { id: "collapse", label: t("nav.collapseAll"), onSelect: () => onFold(-Date.now()) },
            ]}
          />
        </div>
      </div>
      <div ref={scrollRef} className="plan-scroll min-h-0 flex-1 overflow-y-auto">
        {searching && summary.length > 0 && visibleSummary.length === 0 && !showToc && !outlineItems.some((item) => item.title.toLowerCase().includes(needle)) ? (
          <p className="px-1 py-2 text-[12px] text-muted">{t("nav.noMatch")}</p>
        ) : null}
        {summary.length > 0 ? (
          <div>
            {showToc && toc ? (
              <div className={planRow(tocSelected, null)}>
                {tocSelected ? <span className="absolute inset-y-1 left-0 w-0.5 rounded-full bg-accent/80" aria-hidden /> : null}
                <button type="button" title={toc.text} className="flex h-full min-w-0 flex-1 items-center truncate px-1 text-left text-[13px] font-normal text-ink" onClick={() => openToc(toc, onPick, onOpen)}>
                  {toc.text}
                </button>
              </div>
            ) : null}
            {visibleSummary.map((node, index) => (
              <SummaryBranch
                key={node.key}
                node={node}
                depth={0}
                lead={index === 0}
                items={items}
                editable={editable}
                pickedId={pickedId}
                followedId={followedId}
                open={openKeys.has(node.key)}
                openKeys={openKeys}
                forceOpen={searching}
                onToggle={(key) =>
                  setOpenKeys((current) => {
                    const next = new Set(current);
                    if (next.has(key)) next.delete(key);
                    else next.add(key);
                    return next;
                  })
                }
                onPick={onPick}
                onOpen={onOpen}
                onPlace={actions.onPlace}
                moreItems={(item) => rowMenu(item, page, items, favoriteIds, editable, actions, t)}
              />
            ))}
          </div>
        ) : null}
        <Outline
          items={outlineItems}
          quietEmpty={summary.length > 0}
          editable={editable}
          pickedId={pickedId}
          followedId={followedId}
          lead={summary.length === 0}
          query={query}
          foldRequest={foldRequest}
          moreItems={(item) => rowMenu(item, page, outlineItems, favoriteIds, editable, actions, t)}
          onOpen={(id) => {
            onPick(id);
            onOpen(id);
          }}
          onPlace={actions.onPlace}
          onToggle={actions.onToggle}
          onRename={actions.onRename}
          onDuplicate={actions.onDuplicate}
          onRemove={actions.onRemove}
        />
      </div>
    </div>
  );
}

function SummaryBranch({
  node,
  depth,
  lead = false,
  items,
  editable,
  pickedId,
  followedId,
  open,
  openKeys,
  forceOpen,
  onToggle,
  onPick,
  onOpen,
  onPlace,
  moreItems,
}: {
  node: SummaryNode;
  depth: number;
  lead?: boolean;
  items: OutlineNode[];
  editable: boolean;
  pickedId: string | null;
  followedId: string | null;
  open: boolean;
  openKeys: Set<string>;
  forceOpen: boolean;
  onToggle: (key: string) => void;
  onPick: (id: string) => void;
  onOpen: (id: string) => void;
  onPlace: (id: string, parentId: string | null, index: number) => void;
  moreItems: (item: OutlineNode) => MenuItem[];
}) {
  const { t } = useTranslation();
  const [place, setPlace] = useState<DropPlace | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const item = node.anchorId ? items.find((entry) => entry.id === node.anchorId) ?? null : null;
  const label = summaryLabel(node);
  const selected = Boolean(node.anchorId && node.anchorId === pickedId);
  const menu = item ? openBranchOnAdd(moreItems(item), () => { if (!open) onToggle(node.key); }) : [];

  function reveal() {
    if (node.anchorId) {
      onPick(node.anchorId);
      onOpen(node.anchorId);
      return;
    }
    if (!node.synthetic && node.anchorText) {
      revealSummaryText(node.anchorText);
      return;
    }
    const target = firstSummaryAnchor(node);
    if (target?.anchorId) {
      onPick(target.anchorId);
      onOpen(target.anchorId);
    } else if (target?.anchorText) revealSummaryText(target.anchorText);
  }

  function onDrop(event: DragEvent<HTMLDivElement>) {
    if (!item) return;
    event.preventDefault();
    event.stopPropagation();
    setPlace(null);
    const dragId = event.dataTransfer.getData("text/plain");
    if (!dragId) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const ratio = rect.height === 0 ? 0.5 : (event.clientY - rect.top) / rect.height;
    const nextPlace = pointerPlace(ratio);
    const destination = dropDestination(items, dragId, item.id, nextPlace);
    if (!destination) return;
    onPlace(dragId, destination.parentId, destination.index);
  }

  if (!label) {
    return (
      <>
        {node.children.map((child, index) => (
          <SummaryBranch
            key={child.key}
            node={child}
            depth={depth}
            lead={lead && index === 0}
            items={items}
            editable={editable}
            pickedId={pickedId}
            followedId={followedId}
            open={forceOpen || openKeys.has(child.key)}
            openKeys={openKeys}
            forceOpen={forceOpen}
            onToggle={onToggle}
            onPick={onPick}
            onOpen={onOpen}
            onPlace={onPlace}
            moreItems={moreItems}
          />
        ))}
      </>
    );
  }

  const branched = hasVisibleChild(node);
  const expanded = lead || open;

  return (
    <div>
      <div
        data-outline-id={item?.id}
        data-summary-key={node.key}
        className={planRow(selected, place)}
        style={{ paddingLeft: planIndent(depth) }}
        draggable={Boolean(item)}
        onDragStart={(event) => {
          if (!item) return;
          event.dataTransfer.setData("text/plain", item.id);
          event.dataTransfer.effectAllowed = "move";
        }}
        onDragOver={
          item && editable
            ? (event) => {
                event.preventDefault();
                const rect = event.currentTarget.getBoundingClientRect();
                const ratio = rect.height === 0 ? 0.5 : (event.clientY - rect.top) / rect.height;
                setPlace(pointerPlace(ratio));
              }
            : undefined
        }
        onDragLeave={() => setPlace(null)}
        onDrop={item && editable ? onDrop : undefined}
      >
        {selected ? <span className="absolute inset-y-1 left-0 w-0.5 rounded-full bg-accent/80" aria-hidden /> : null}
        {branched && !lead ? (
          <button type="button" className="flex h-7 w-3.5 shrink-0 items-center justify-center text-muted hover:text-ink" aria-expanded={open} aria-label={open ? t("compartments.fold") : t("compartments.unfold")} onClick={() => onToggle(node.key)}>
            {open ? <ChevronDown size={12} strokeWidth={1.75} aria-hidden /> : <ChevronRight size={12} strokeWidth={1.75} aria-hidden />}
          </button>
        ) : null}
        <button type="button" title={label} className={`flex h-full min-w-0 flex-1 items-center truncate text-left text-[13px] font-normal text-ink ${menu.length > 0 ? "group-hover:pr-6 group-focus-within:pr-6" : ""} ${menuOpen ? "pr-6" : ""}`} onClick={reveal}>
          {label}
        </button>
        {menu.length > 0 ? (
          <div className={`absolute top-0.5 right-0.5 ${menuOpen ? "flex" : "hidden group-focus-within:flex group-hover:flex"}`}>
            <Menu align="end" label={t("compartments.actions")} items={menu} onOpenChange={setMenuOpen} />
          </div>
        ) : null}
      </div>
      {expanded
        ? node.children.map((child) => (
            <SummaryBranch
              key={child.key}
              node={child}
              depth={depth + 1}
              items={items}
              editable={editable}
              pickedId={pickedId}
              followedId={followedId}
              open={forceOpen || openKeys.has(child.key)}
              openKeys={openKeys}
              forceOpen={forceOpen}
              onToggle={onToggle}
              onPick={onPick}
              onOpen={onOpen}
              onPlace={onPlace}
              moreItems={moreItems}
            />
          ))
        : null}
    </div>
  );
}

function containsAnchor(node: SummaryNode, id: string | null): boolean {
  if (!id) return false;
  return node.children.some((child) => child.anchorId === id || containsAnchor(child, id));
}

function summaryLabel(node: SummaryNode) {
  return (node.anchorText || node.label).trim();
}

function hasVisibleChild(node: SummaryNode): boolean {
  return node.children.some((child) => summaryLabel(child).length > 0 || hasVisibleChild(child));
}

function pointerPlace(ratio: number): DropPlace {
  if (ratio < 0.28) return "before";
  if (ratio > 0.72) return "after";
  return "inside";
}

function planIndent(depth: number) {
  return depth * 12;
}

function planRow(selected: boolean, place: DropPlace | null) {
  return [
    "group relative flex h-7 items-center rounded-sm pr-0.5",
    place === "inside" ? "bg-ink/10" : selected ? "bg-ink/[0.06]" : "hover:bg-ink/[0.04]",
    place === "before" ? "shadow-[inset_0_2px_0_0_var(--color-accent)]" : "",
    place === "after" ? "shadow-[inset_0_-2px_0_0_var(--color-accent)]" : "",
  ]
    .filter(Boolean)
    .join(" ");
}

function summaryBranchKeys(nodes: SummaryNode[]) {
  const keys: string[] = [];
  function walk(list: SummaryNode[]) {
    for (const node of list) {
      if (hasVisibleChild(node)) keys.push(node.key);
      walk(node.children);
    }
  }
  walk(nodes);
  return keys;
}

function filterSummary(nodes: SummaryNode[], needle: string): SummaryNode[] {
  const next: SummaryNode[] = [];
  for (const node of nodes) {
    const children = filterSummary(node.children, needle);
    const label = summaryLabel(node).toLowerCase();
    if ((label.length > 0 && label.includes(needle)) || children.length > 0) next.push({ ...node, children });
  }
  return next;
}

function openBranchOnAdd(items: MenuItem[], ensure: () => void): MenuItem[] {
  return items.map((entry) => ({
    ...entry,
    onSelect: entry.onSelect
      ? () => {
          if (entry.id === "add" || entry.id.startsWith("add-")) ensure();
          entry.onSelect?.();
        }
      : entry.onSelect,
    children: entry.children ? openBranchOnAdd(entry.children, ensure) : undefined,
  }));
}

function visibleSummaryKey(nodes: SummaryNode[], id: string | null, openKeys: Set<string>, forceOpen: boolean): string | null {
  if (!id) return null;
  function walk(list: SummaryNode[]): string | null {
    for (const node of list) {
      const shown = summaryLabel(node).length > 0;
      if (node.anchorId === id) return shown ? node.key : null;
      if (!containsAnchor(node, id)) continue;
      const opened = !shown || forceOpen || openKeys.has(node.key);
      if (!opened) return node.key;
      return walk(node.children) ?? (shown ? node.key : null);
    }
    return null;
  }
  return walk(nodes);
}

function firstSummaryAnchor(node: SummaryNode): SummaryNode | null {
  if (!node.synthetic && (node.anchorId || node.anchorText)) return node;
  for (const child of node.children) {
    const found = firstSummaryAnchor(child);
    if (found) return found;
  }
  return null;
}

function openToc(toc: { id: string | null; text: string } | null, onPick: (id: string) => void, onOpen: (id: string) => void) {
  if (!toc) return;
  if (toc.id) {
    onPick(toc.id);
    onOpen(toc.id);
    return;
  }
  revealSummaryText(toc.text);
}

function revealSummaryText(text: string) {
  const editor = useEditorSession.getState().editor;
  if (!editor) return;
  let found = false;
  editor.state.doc.descendants((node, pos) => {
    if (found || !node.isTextblock) return;
    if (node.textContent.replace(/\s+/g, " ").trim() !== text) return;
    const dom = editor.view.nodeDOM(pos);
    if (dom instanceof HTMLElement) scrollDocumentTo(dom);
    found = true;
    return false;
  });
}

function withoutSummaryHeadings(items: OutlineNode[], summary: SummaryNode[], tocId: string | null) {
  const used = new Set<string>();
  if (tocId) used.add(tocId);
  function walk(nodes: SummaryNode[]) {
    for (const node of nodes) {
      if (node.anchorId) used.add(node.anchorId);
      walk(node.children);
    }
  }
  walk(summary);
  const byId = new Map(items.map((item) => [item.id, item]));
  function lifted(parentId: string | null): string | null {
    let current = parentId;
    while (current && used.has(current)) current = byId.get(current)?.parentId ?? null;
    return current;
  }
  return items.filter((item) => !used.has(item.id)).map((item) => ({ ...item, parentId: lifted(item.parentId) }));
}

function rowMenu(
  item: OutlineNode,
  page: JSONContent,
  outline: OutlineNode[],
  favoriteIds: string[],
  editable: boolean,
  actions: Pick<Props, "onLevel" | "onTransform" | "onMove" | "onSaveTemplate" | "onCopyLink" | "onRename" | "onDuplicate" | "onRemove" | "onAddChild" | "onPlace" | "documentId">,
  t: (key: string) => string,
): MenuItem[] {
  const menu: MenuItem[] = [];
  if (!editable) {
    menu.push({ id: "link", label: t("nav.copyLink"), onSelect: () => actions.onCopyLink(item.id) });
    menu.push(favoriteItem(item.id, favoriteIds, actions.documentId, t));
    return menu;
  }
  menu.push({ id: "rename", label: t("compartments.rename"), onSelect: () => actions.onRename(item.id) });
  if (item.type === "heading") {
    const rank = headingRank(page, item.id);
    menu.push({
      id: "add",
      label: t("compartments.addChild"),
      disabled: rank >= 5,
      onSelect: () => actions.onAddChild(item.id, "heading"),
    });
  } else {
    menu.push({
      id: "add",
      label: t("compartments.addChild"),
      children: (["section", "idea", "fiche"] as const).map((type) => ({
        id: `add-${type}`,
        label: t(`compartments.${type}`),
        onSelect: () => actions.onAddChild(item.id, type),
      })),
    });
  }
  if (item.type === "heading") {
    const siblings = childrenOf(outline, item.parentId);
    const index = siblings.findIndex((entry) => entry.id === item.id);
    menu.push({
      id: "move",
      label: t("compartments.move"),
      children: [
        { id: "up", label: t("compartments.moveUp"), disabled: index <= 0, onSelect: () => actions.onPlace(item.id, item.parentId, index - 1) },
        { id: "down", label: t("compartments.moveDown"), disabled: index < 0 || index >= siblings.length - 1, onSelect: () => actions.onPlace(item.id, item.parentId, index + 1) },
      ],
    });
  } else {
    const destinations = compartmentDestinations(page, item.id);
    menu.push({
      id: "move",
      label: t("compartments.move"),
      children:
        destinations.length > 0
          ? destinations.map((target) => ({
              id: target.id,
              label: target.title || t("documents.untitled"),
              onSelect: () => actions.onMove(item.id, target.id),
            }))
          : [{ id: "none", label: t("chrome.noDestination"), disabled: true, onSelect: () => undefined }],
    });
  }
  menu.push({ id: "duplicate", label: t("compartments.duplicate"), onSelect: () => actions.onDuplicate(item.id) });
  menu.push({ id: "link", label: t("nav.copyLink"), onSelect: () => actions.onCopyLink(item.id) });
  menu.push(favoriteItem(item.id, favoriteIds, actions.documentId, t));
  if (item.type !== "heading") menu.push({ id: "template", label: t("templates.saveCompartment"), onSelect: () => actions.onSaveTemplate(item.id) });
  if (item.type === "heading") {
    menu.push({
      id: "level",
      label: t("chrome.transform"),
      children: textStyles.flatMap((style) =>
        style.level
          ? [{ id: style.id, label: t(style.labelKey), onSelect: () => actions.onLevel(item.id, style.level as 1 | 2 | 3 | 4 | 5) }]
          : [],
      ),
    });
  } else {
    menu.push({
      id: "transform",
      label: t("chrome.transform"),
      children: (["section", "idea", "fiche"] as const).map((type) => ({
        id: type,
        label: t(`compartments.${type}`),
        disabled: type === item.type,
        onSelect: () => actions.onTransform(item.id, type),
      })),
    });
  }
  menu.push({ id: "delete", label: t("compartments.delete"), tone: "danger", onSelect: () => actions.onRemove(item.id) });
  return menu;
}

function favoriteItem(id: string, favoriteIds: string[], documentId: string, t: (key: string) => string): MenuItem {
  return {
    id: "star",
    icon: <Star size={16} />,
    label: favoriteIds.includes(id) ? t("nav.unfavorite") : t("chrome.favorite"),
    onSelect: () => useUiStore.getState().toggleFavorite(documentId, id),
  };
}

function headingRank(page: JSONContent, id: string) {
  let level = 1;
  let found = false;
  function walk(nodes: JSONContent[] | undefined) {
    for (const node of nodes ?? []) {
      if (found) return;
      if (node.type === "heading" && node.attrs?.id === id) {
        const value = node.attrs?.level;
        level = typeof value === "number" ? value : 1;
        found = true;
        return;
      }
      walk(node.content);
    }
  }
  walk(page.content);
  return level;
}

