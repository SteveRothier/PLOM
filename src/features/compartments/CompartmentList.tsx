import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { ReadingContent } from "../../editor/ReadingContent";
import { RichText, type SlashCreate } from "../../editor/RichText";
import { useCollab } from "../collab/DocumentCollab";
import { useOpenSync } from "../collab/useOpenSync";
import { childrenOf, hasChildren } from "../../lib/compartments";
import { Dialog } from "../../components/ui/Dialog";
import { Menu } from "../../components/ui/Menu";
import type { Compartment, CompartmentType, FicheField } from "../../types/compartments";

type FieldLabels = { name: string; description: string };

type SlashTemplate = { id: string; title: string };

type Props = {
  items: Compartment[];
  editable: boolean;
  openId: string | null;
  onOpen: (id: string) => void;
  onClose: () => void;
  focusId: string | null;
  onFocusHandled: () => void;
  templates?: SlashTemplate[];
  onPatch: (id: string, partial: { title?: string; content?: Compartment["content"]; fields?: FicheField[] }) => void;
  onAdd: (type: CompartmentType, parentId: string | null, index: number, labels: FieldLabels) => void;
  onInsertTemplate?: (templateId: string, parentId: string | null, index: number) => void;
  onSaveTemplate?: (id: string) => void;
  onPlace: (id: string, parentId: string | null, index: number) => void;
  onRemove: (id: string, mode: "subtree" | "promote") => void;
  onDuplicate: (id: string) => void;
  onTransform: (id: string) => void;
  onToggle: (id: string, collapsed: boolean) => void;
  renameId?: string | null;
  onRenameHandled?: () => void;
};

export function CompartmentList({
  items,
  editable,
  openId,
  onOpen,
  onClose,
  focusId,
  onFocusHandled,
  templates = [],
  onPatch,
  onInsertTemplate,
  onSaveTemplate,
  onAdd,
  onPlace,
  onRemove,
  onDuplicate,
  onTransform,
  onToggle,
  renameId = null,
  onRenameHandled,
}: Props) {
  const { t } = useTranslation();
  const [pending, setPending] = useState<Compartment | null>(null);
  const [endTarget, setEndTarget] = useState<{ id: string; token: number } | null>(null);
  const labels = { name: t("compartments.defaultName"), description: t("compartments.defaultDescription") };
  const roots = childrenOf(items, null);

  useEffect(() => {
    if (!focusId) return;
    const root = document.getElementById(`compartment-${focusId}`);
    const target = root?.querySelector(".tiptap") ?? root?.querySelector("[data-field-value]");
    if (target instanceof HTMLElement) target.focus();
    onFocusHandled();
  }, [focusId, items, openId, onFocusHandled]);

  useEffect(() => {
    if (!openId) return;
    function onKey(event: KeyboardEvent) {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      if (document.querySelector("[role=menu], [role=dialog]")) return;
      onClose();
    }
    function onPointer(event: MouseEvent) {
      const target = event.target;
      if (!(target instanceof Node)) return;
      if (document.querySelector("[role=dialog]")?.contains(target)) return;
      if (target instanceof Element && target.closest("[data-writing], [data-editor-chrome], [role=menu]")) return;
      const root = document.getElementById(`compartment-${openId}`);
      if (root?.contains(target)) return;
      onClose();
    }
    document.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onPointer);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("mousedown", onPointer);
    };
  }, [openId, onClose]);

  function insertAfter(item: Compartment, type: SlashCreate) {
    const peers = childrenOf(items, item.parentId);
    const index = peers.findIndex((entry) => entry.id === item.id);
    onAdd(type, item.parentId, index + 1, labels);
  }

  function focusSurface(target: Element) {
    if (!editable) return;
    if (!target.closest("[data-writing]")) return;
    if (target.closest("article, button, a, input, textarea, [role=menu], [role=dialog]")) return;
    const last = lastVisibleId(items);
    if (!last) {
      onAdd("section", null, 0, labels);
      return;
    }
    onOpen(last);
    setEndTarget((current) => ({ id: last, token: (current?.token ?? 0) + 1 }));
  }

  useEffect(() => {
    if (!editable) return;
    function onClick(event: MouseEvent) {
      if (!(event.target instanceof Element)) return;
      focusSurface(event.target);
    }
    document.addEventListener("click", onClick);
    return () => document.removeEventListener("click", onClick);
  }, [editable, items, labels, onAdd, onOpen]);

  useEffect(() => {
    if (!endTarget) return;
    setEndTarget(null);
  }, [endTarget]);

  const collab = useCollab();
  const collabRef = useRef(collab);
  collabRef.current = collab;
  useEffect(() => {
    collabRef.current?.setOpenCompartment(openId);
    return () => collabRef.current?.setOpenCompartment(null);
  }, [openId]);

  return (
    <div className="flex flex-1 flex-col">
      {roots.map((item) => (
          <CompartmentBranch
            key={item.id}
            item={item}
            items={items}
            editable={editable}
            openId={openId}
            onOpen={onOpen}
            endTarget={endTarget}
            depth={0}
            onPatch={onPatch}
            onInsert={insertAfter}
            templates={templates}
            onInsertTemplate={onInsertTemplate}
            onSaveTemplate={onSaveTemplate}
            onPlace={onPlace}
            onAskDelete={setPending}
            onDuplicate={onDuplicate}
            onTransform={onTransform}
            onToggle={onToggle}
            renameId={renameId}
            onRenameHandled={onRenameHandled}
          />
        ))}
      <div className="min-h-16 flex-1" />
      <Dialog
        open={pending !== null}
        title={
          pending && hasChildren(items, pending.id)
            ? t("compartments.deleteParentTitle")
            : t("compartments.deleteTitle")
        }
        description={
          pending && hasChildren(items, pending.id)
            ? t("compartments.deleteParentBody")
            : t("compartments.deleteBody")
        }
        confirmLabel={
          pending && hasChildren(items, pending.id)
            ? t("compartments.deleteWithChildren")
            : t("compartments.delete")
        }
        alternateLabel={
          pending && hasChildren(items, pending.id) ? t("compartments.promoteChildren") : undefined
        }
        cancelLabel={t("documents.cancel")}
        onClose={() => setPending(null)}
        onConfirm={() => {
          if (!pending) return;
          const id = pending.id;
          setPending(null);
          onRemove(id, "subtree");
        }}
        onAlternate={
          pending && hasChildren(items, pending.id)
            ? () => {
                const id = pending.id;
                setPending(null);
                onRemove(id, "promote");
              }
            : undefined
        }
      />
    </div>
  );
}

function lastVisibleId(items: Compartment[]): string | null {
  let last: string | null = null;
  function walk(nodes: Compartment[]) {
    for (const node of nodes) {
      last = node.id;
      if (!node.collapsed) walk(childrenOf(items, node.id));
    }
  }
  walk(childrenOf(items, null));
  return last;
}

function titleClass(type: CompartmentType, depth: number) {
  const size = depth === 0 && type === "section" ? "text-3xl" : depth >= 2 ? "text-xl" : "text-2xl";
  const weight = type === "idea" ? "font-normal" : "";
  return `font-reading text-ink ${size} ${weight}`;
}

function CompartmentBranch({
  item,
  items,
  editable,
  openId,
  onOpen,
  endTarget,
  depth,
  onPatch,
  onInsert,
  templates,
  onInsertTemplate,
  onSaveTemplate,
  onPlace,
  onAskDelete,
  onDuplicate,
  onTransform,
  onToggle,
  renameId = null,
  onRenameHandled,
}: {
  item: Compartment;
  items: Compartment[];
  editable: boolean;
  openId: string | null;
  onOpen: (id: string) => void;
  endTarget: { id: string; token: number } | null;
  depth: number;
  onPatch: Props["onPatch"];
  onInsert: (item: Compartment, type: SlashCreate) => void;
  templates: SlashTemplate[];
  onInsertTemplate?: Props["onInsertTemplate"];
  onSaveTemplate?: Props["onSaveTemplate"];
  onPlace: Props["onPlace"];
  onAskDelete: (item: Compartment) => void;
  onDuplicate: (id: string) => void;
  onTransform: (id: string) => void;
  onToggle: (id: string, collapsed: boolean) => void;
  renameId?: string | null;
  onRenameHandled?: () => void;
}) {
  const { t } = useTranslation();
  const collab = useCollab();
  const [naming, setNaming] = useState(false);
  const open = editable && openId === item.id;
  const focusEndToken = endTarget?.id === item.id ? endTarget.token : 0;
  const showTitle = naming || item.title.trim().length > 0;
  const nested = childrenOf(items, item.id);
  const peers = childrenOf(items, item.parentId);
  const index = peers.findIndex((entry) => entry.id === item.id);
  const titlePlaceholder =
    item.type === "idea"
      ? t("compartments.ideaTitle")
      : item.type === "fiche"
        ? t("compartments.ficheTitle")
        : t("compartments.sectionTitle");

  const heading = depth === 0 ? "h2" : depth === 1 ? "h3" : "h4";
  const Heading = heading;

  function openAt(target: "title" | "body") {
    onOpen(item.id);
    requestAnimationFrame(() => {
      const node =
        target === "title"
          ? document.getElementById(`compartment-title-${item.id}`)
          : (document.querySelector(`#compartment-${item.id} .tiptap`) ??
            document.querySelector(`#compartment-${item.id} [data-field-value]`));
      if (node instanceof HTMLElement) node.focus();
    });
  }

  useEffect(() => {
    if (!renameId || renameId !== item.id) return;
    setNaming(true);
    onOpen(item.id);
    onRenameHandled?.();
  }, [renameId, item.id, onOpen, onRenameHandled]);

  useEffect(() => {
    if (!naming) return;
    document.getElementById(`compartment-title-${item.id}`)?.focus();
  }, [naming, item.id]);

  useEffect(() => {
    if (!open || item.type !== "fiche" || !focusEndToken) return;
    const field = document.querySelector(`#compartment-${item.id} [data-field-value]`);
    if (field instanceof HTMLElement) field.focus();
  }, [open, item.type, item.id, focusEndToken]);

  return (
    <div>
      <article
        id={`compartment-${item.id}`}
        className={`group/head relative my-5 border-l-2 pl-4 ${
          item.type === "idea" ? "border-accent/45" : item.type === "fiche" ? "border-muted/80" : "border-line"
        }`}
      >
        <p className="mb-1 text-[0.65rem] font-medium tracking-[0.14em] text-muted uppercase">
          {t(`compartments.${item.type}`)}
        </p>
        {editable ? (
          <div className={`absolute top-0 right-0 z-10 ${open ? "" : "opacity-0 group-hover/head:opacity-100 focus-within:opacity-100"}`}>
            <Menu
              label={t("compartments.actions")}
              items={[
                {
                  id: "rename",
                  label: t("compartments.rename"),
                  onSelect: () => {
                    setNaming(true);
                    onOpen(item.id);
                  },
                },
                { id: "add-section", label: t("compartments.section"), onSelect: () => onInsert(item, "section") },
                { id: "add-idea", label: t("compartments.idea"), onSelect: () => onInsert(item, "idea") },
                { id: "add-fiche", label: t("compartments.fiche"), onSelect: () => onInsert(item, "fiche") },
                ...(onInsertTemplate
                  ? templates.map((template) => ({
                      id: `template-${template.id}`,
                      label: template.title,
                      onSelect: () => onInsertTemplate(template.id, item.parentId, index + 1),
                    }))
                  : []),
                { id: "duplicate", label: t("compartments.duplicate"), onSelect: () => onDuplicate(item.id) },
                ...(onSaveTemplate
                  ? [{ id: "save-template", label: t("templates.saveCompartment"), onSelect: () => onSaveTemplate(item.id) }]
                  : []),
                ...(index > 0
                  ? [
                      {
                        id: "up",
                        label: t("compartments.moveUp"),
                        onSelect: () => onPlace(item.id, item.parentId, index - 1),
                      },
                    ]
                  : []),
                ...(index >= 0 && index < peers.length - 1
                  ? [
                      {
                        id: "down",
                        label: t("compartments.moveDown"),
                        onSelect: () => onPlace(item.id, item.parentId, index + 1),
                      },
                    ]
                  : []),
                ...(item.type === "idea"
                  ? [
                      {
                        id: "transform",
                        label: t("compartments.toSection"),
                        onSelect: () => onTransform(item.id),
                      },
                    ]
                  : []),
                ...(hasChildren(items, item.id)
                  ? [
                      {
                        id: "fold",
                        label: item.collapsed ? t("compartments.unfold") : t("compartments.fold"),
                        onSelect: () => onToggle(item.id, !item.collapsed),
                      },
                    ]
                  : []),
                {
                  id: "delete",
                  label: t("compartments.delete"),
                  tone: "danger" as const,
                  onSelect: () => onAskDelete(item),
                },
              ]}
            />
          </div>
        ) : null}
        {showTitle ? (
          open ? (
            <input
              id={`compartment-title-${item.id}`}
              value={item.title}
              placeholder={titlePlaceholder}
              aria-label={titlePlaceholder}
              onChange={(event) => onPatch(item.id, { title: event.target.value })}
              onBlur={() => {
                if (!item.title.trim()) setNaming(false);
              }}
              className={`w-full bg-transparent pr-8 outline-none placeholder:text-muted/60 ${titleClass(item.type, depth)}`}
            />
          ) : (
            <Heading className={`pr-8 ${titleClass(item.type, depth)}`}>
              {editable ? (
                <button type="button" className="w-full bg-transparent text-left" onClick={() => openAt("body")}>
                  {item.title}
                </button>
              ) : (
                item.title
              )}
            </Heading>
          )
        ) : null}
        {item.collapsed && !open ? null : open ? (
          item.type === "fiche" ? (
            <FicheFields fields={item.fields} onChange={(fields) => onPatch(item.id, { fields })} />
          ) : (
            <div className="mt-1">
              {collab ? (
                <SyncedText
                  item={item}
                  templates={templates}
                  focusEndToken={focusEndToken}
                  onChange={(content) => onPatch(item.id, { content })}
                  onCreate={(type) => onInsert(item, type)}
                  onTemplate={
                    onInsertTemplate
                      ? (templateId) => onInsertTemplate(templateId, item.parentId, index + 1)
                      : undefined
                  }
                />
              ) : (
                <RichText
                  key={item.id}
                  compartmentId={item.id}
                  initialContent={item.content}
                  editable
                  placeholder={t("compartments.placeholder")}
                  templates={templates}
                  onChange={(content) => onPatch(item.id, { content })}
                  onCreateCompartment={(type) => onInsert(item, type)}
                  onInsertTemplate={(templateId) => onInsertTemplate?.(templateId, item.parentId, index + 1)}
                  focusEndToken={focusEndToken}
                />
              )}
            </div>
          )
        ) : item.type === "fiche" ? (
          <div className={editable ? "cursor-text" : ""} onClick={editable ? () => openAt("body") : undefined}>
            <FicheReading fields={item.fields} />
          </div>
        ) : (
          <div
            className={editable ? "mt-1 min-h-8 cursor-text" : "mt-1"}
            onClick={editable ? () => openAt("body") : undefined}
          >
            <ReadingContent content={item.content} />
          </div>
        )}
      </article>
      {item.collapsed
        ? null
        : nested.map((child) => (
            <CompartmentBranch
              key={child.id}
              item={child}
              items={items}
              editable={editable}
              openId={openId}
              onOpen={onOpen}
              endTarget={endTarget}
              depth={depth + 1}
              onPatch={onPatch}
              onInsert={onInsert}
              templates={templates}
              onInsertTemplate={onInsertTemplate}
              onSaveTemplate={onSaveTemplate}
              onPlace={onPlace}
              onAskDelete={onAskDelete}
              onDuplicate={onDuplicate}
              onTransform={onTransform}
              onToggle={onToggle}
              renameId={renameId}
              onRenameHandled={onRenameHandled}
            />
          ))}
    </div>
  );
}

function FicheReading({ fields }: { fields: FicheField[] }) {
  return (
    <dl className="mt-2 space-y-3">
      {fields.map((field) => (
        <div key={field.id}>
          <dt className="text-xs tracking-[0.14em] text-muted uppercase">{field.label}</dt>
          {field.value.trim() ? <dd className="mt-1 font-reading text-base">{field.value}</dd> : null}
        </div>
      ))}
    </dl>
  );
}

function FicheFields({
  fields,
  onChange,
}: {
  fields: FicheField[];
  onChange: (fields: FicheField[]) => void;
}) {
  const { t } = useTranslation();

  return (
    <div className="mt-3 space-y-4">
      {fields.map((field) => (
        <div key={field.id} className="group">
          <div className="flex items-center gap-2">
            <input
              value={field.label}
              aria-label={t("compartments.fieldLabel")}
              data-field-label={field.id}
              onChange={(event) =>
                onChange(fields.map((entry) => (entry.id === field.id ? { ...entry, label: event.target.value } : entry)))
              }
              className="min-w-0 flex-1 bg-transparent text-xs tracking-[0.14em] text-muted uppercase outline-none"
            />
            <button
              type="button"
              className="text-xs text-muted hover:text-danger"
              onClick={() => onChange(fields.filter((entry) => entry.id !== field.id))}
            >
              {t("compartments.removeField")}
            </button>
          </div>
          <input
            value={field.value}
            aria-label={t("compartments.fieldValue")}
            placeholder={t("compartments.fieldValue")}
            onChange={(event) =>
              onChange(fields.map((entry) => (entry.id === field.id ? { ...entry, value: event.target.value } : entry)))
            }
            data-field-value=""
            data-field-id={field.id}
            className="mt-1 w-full border-b border-line bg-transparent py-1 text-base outline-none placeholder:text-muted/60"
          />
        </div>
      ))}
      <button
        type="button"
        className="text-sm text-muted hover:text-ink"
        onClick={() =>
          onChange([...fields, { id: crypto.randomUUID(), label: t("compartments.newField"), value: "" }])
        }
      >
        {t("compartments.addField")}
      </button>
    </div>
  );
}

function SyncedText({
  item,
  templates,
  focusEndToken,
  onChange,
  onCreate,
  onTemplate,
}: {
  item: Compartment;
  templates: SlashTemplate[];
  focusEndToken: number;
  onChange: (content: Compartment["content"]) => void;
  onCreate: (type: SlashCreate) => void;
  onTemplate?: (templateId: string) => void;
}) {
  const { t } = useTranslation();
  const collab = useCollab();
  const binding = useOpenSync(item.id, item.content);
  if (!collab?.user || !binding) return <ReadingContent content={item.content} />;
  return (
    <RichText
      compartmentId={item.id}
      initialContent={item.content}
      editable
      placeholder={t("compartments.placeholder")}
      templates={templates}
      collaboration={{
        document: binding.document,
        awareness: binding.awareness,
        user: { name: collab.user.name, color: collab.user.color },
      }}
      onChange={onChange}
      onCreateCompartment={onCreate}
      onInsertTemplate={onTemplate}
      focusEndToken={focusEndToken}
    />
  );
}
