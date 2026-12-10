import { Node, mergeAttributes, type JSONContent } from "@tiptap/core";
import { NodeViewContent, NodeViewWrapper, ReactNodeViewRenderer, type NodeViewProps } from "@tiptap/react";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Menu } from "../components/ui/Menu";
import { blockPlainText, isPageBlock, moveOutlineNode, reassignIds, type PageBlockType } from "../lib/page";
import type { FicheField } from "../types/compartments";

export type BlockActions = {
  askDelete: (id: string, nested: boolean) => void;
  saveTemplate?: (id: string) => void;
};

declare module "@tiptap/core" {
  interface Storage {
    section: BlockActions;
  }
}

function fieldsOf(value: unknown): FicheField[] {
  if (!Array.isArray(value)) return [];
  return value.filter((field): field is FicheField => {
    if (!field || typeof field !== "object") return false;
    const row = field as FicheField;
    return typeof row.id === "string" && typeof row.label === "string" && typeof row.value === "string";
  });
}

function useLiveEditable(editor: NodeViewProps["editor"]) {
  const [live, setLive] = useState(editor.isEditable);
  useEffect(() => {
    const sync = () => setLive((current) => (current === editor.isEditable ? current : editor.isEditable));
    editor.on("update", sync);
    return () => {
      editor.off("update", sync);
    };
  }, [editor]);
  return live;
}

function BlockView({ node, updateAttributes, editor, getPos }: NodeViewProps) {
  const { t } = useTranslation();
  const titleRef = useRef<HTMLInputElement>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const live = useLiveEditable(editor);
  const type = node.type.name as PageBlockType;
  const id = typeof node.attrs.id === "string" ? node.attrs.id : "";
  const fields = fieldsOf(node.attrs.fields);
  let nested = false;
  node.forEach((child) => {
    if (child.type.name === "section" || child.type.name === "idea" || child.type.name === "fiche") nested = true;
  });
  const tone = type === "idea" ? "plom-idea" : type === "fiche" ? "plom-fiche" : "plom-section";

  function changeFields(next: FicheField[]) {
    updateAttributes({ fields: next });
  }

  function runAt(apply: (pos: number) => void) {
    const pos = getPos();
    if (typeof pos !== "number") return;
    apply(pos);
  }

  return (
    <NodeViewWrapper data-block-id={id} data-kind={type} className={`plom-block group ${tone}`} data-collapsed={node.attrs.collapsed ? "true" : "false"}>
      <div className="mb-2 flex items-start gap-2" contentEditable={false}>
        <div className="min-w-0 flex-1">
          <p className="text-[0.65rem] font-medium tracking-[0.14em] text-muted uppercase">{t(`compartments.${type}`)}</p>
          <input
            ref={titleRef}
            value={typeof node.attrs.title === "string" ? node.attrs.title : ""}
            readOnly={!live}
            placeholder={t("documents.untitled")}
            aria-label={t("chrome.titleLabel")}
            className="mt-1 w-full bg-transparent font-reading text-2xl text-ink outline-none placeholder:text-muted/70"
            onMouseDown={(event) => event.stopPropagation()}
            onChange={(event) => updateAttributes({ title: event.target.value })}
          />
        </div>
        {live ? (
          <Menu
            label={t("compartments.actions")}
            className={menuOpen ? "opacity-100" : "opacity-0 group-hover:opacity-100 focus-within:opacity-100"}
            onOpenChange={setMenuOpen}
            items={[
              { id: "edit", label: t("chrome.modify"), onSelect: () => runAt((pos) => editor.chain().focus(pos + 1).run()) },
              { id: "rename", label: t("compartments.rename"), onSelect: () => titleRef.current?.focus() },
              {
                id: "duplicate",
                label: t("compartments.duplicate"),
                onSelect: () =>
                  runAt((pos) => {
                    const current = editor.state.doc.nodeAt(pos);
                    if (!current) return;
                    const copy = editor.schema.nodeFromJSON(reassignIds(current.toJSON() as JSONContent));
                    editor.view.dispatch(editor.state.tr.insert(pos + current.nodeSize, copy));
                  }),
              },
              {
                id: "copy",
                label: t("chrome.copy"),
                onSelect: () => runAt((pos) => {
                  const current = editor.state.doc.nodeAt(pos);
                  if (!current) return;
                  void navigator.clipboard.writeText(blockPlainText(current.toJSON() as JSONContent));
                }),
              },
              {
                id: "move",
                label: t("chrome.moveTo"),
                children: (() => {
                  const targets = moveTargets(editor.getJSON(), id);
                  if (targets.length === 0) return [{ id: "none", label: t("chrome.noDestination"), disabled: true, onSelect: () => undefined }];
                  return targets.map((target) => ({
                    id: `move-${target.id}`,
                    label: target.title || t("documents.untitled"),
                    onSelect: () =>
                      runAt(() => {
                        const next = moveOutlineNode(editor.getJSON(), id, target.id, 999);
                        editor.commands.command(({ tr, state }) => {
                          const doc = state.schema.nodeFromJSON(next);
                          tr.replaceWith(0, state.doc.content.size, doc.content);
                          return true;
                        });
                      }),
                  }));
                })(),
              },
              {
                id: "transform",
                label: t("chrome.transform"),
                children: (["section", "idea", "fiche"] as const).map((next) => ({
                  id: `to-${next}`,
                  label: t(`compartments.${next}`),
                  disabled: next === type,
                  onSelect: () => runAt((pos) => changeKind(editor, pos, next)),
                })),
              },
              {
                id: "fold",
                label: node.attrs.collapsed ? t("compartments.unfold") : t("compartments.fold"),
                onSelect: () => updateAttributes({ collapsed: !node.attrs.collapsed }),
              },
              ...(editor.storage.section.saveTemplate
                ? [{ id: "template", label: t("templates.saveCompartment"), onSelect: () => editor.storage.section.saveTemplate?.(id) }]
                : []),
              { id: "sep-delete", separator: true },
              {
                id: "delete",
                label: t("compartments.delete"),
                tone: "danger" as const,
                onSelect: () => editor.storage.section.askDelete(id, nested),
              },
            ]}
          />
        ) : null}
      </div>
      {type === "fiche" ? (
        <div className="mb-3 space-y-2" contentEditable={false}>
          {fields.map((field, index) => (
            <div key={field.id} className="grid gap-2 sm:grid-cols-[minmax(0,10rem)_1fr_auto]">
              <input
                value={field.label}
                readOnly={!live}
                aria-label={t("chrome.fields")}
                data-field-label={field.id}
                className="bg-transparent text-sm text-muted outline-none"
                onMouseDown={(event) => event.stopPropagation()}
                onChange={(event) => changeFields(fields.map((item) => (item.id === field.id ? { ...item, label: event.target.value } : item)))}
              />
              <input
                value={field.value}
                readOnly={!live}
                data-field-id={field.id}
                className="bg-transparent text-sm text-ink outline-none"
                onMouseDown={(event) => event.stopPropagation()}
                onChange={(event) => changeFields(fields.map((item) => (item.id === field.id ? { ...item, value: event.target.value } : item)))}
              />
              {live ? (
                <span className="flex gap-1">
                  <button type="button" className="text-xs text-muted" disabled={index === 0} onClick={() => changeFields(swap(fields, index, index - 1))}>
                    {t("compartments.moveUp")}
                  </button>
                  <button
                    type="button"
                    className="text-xs text-muted"
                    disabled={index === fields.length - 1}
                    onClick={() => changeFields(swap(fields, index, index + 1))}
                  >
                    {t("compartments.moveDown")}
                  </button>
                  <button type="button" className="text-xs text-danger" onClick={() => changeFields(fields.filter((item) => item.id !== field.id))}>
                    {t("compartments.delete")}
                  </button>
                </span>
              ) : null}
            </div>
          ))}
          {live ? (
            <button
              type="button"
              className="text-sm text-muted hover:text-ink"
              onClick={() => changeFields([...fields, { id: crypto.randomUUID(), label: t("compartments.newField"), value: "" }])}
            >
              {t("compartments.addField")}
            </button>
          ) : null}
        </div>
      ) : null}
      <div className={node.attrs.collapsed ? "hidden" : ""}>
        <NodeViewContent />
      </div>
    </NodeViewWrapper>
  );
}

function moveTargets(body: JSONContent, selfId: string) {
  const targets: { id: string; title: string }[] = [];
  function walk(nodes: JSONContent[] | undefined, insideSelf: boolean) {
    for (const node of nodes ?? []) {
      const nodeId = typeof node.attrs?.id === "string" ? node.attrs.id : "";
      const self = nodeId === selfId;
      if (isPageBlock(node) && nodeId && !insideSelf && !self) {
        targets.push({ id: nodeId, title: typeof node.attrs?.title === "string" ? node.attrs.title : "" });
      }
      walk(node.content, insideSelf || self);
    }
  }
  walk(body.content, false);
  return targets;
}

function swap(fields: FicheField[], from: number, to: number) {
  if (to < 0 || to >= fields.length) return fields;
  const next = [...fields];
  const moving = next[from];
  const target = next[to];
  if (!moving || !target) return fields;
  next[from] = target;
  next[to] = moving;
  return next;
}

function changeKind(editor: NodeViewProps["editor"], pos: number, type: PageBlockType) {
  const current = editor.state.doc.nodeAt(pos);
  const next = editor.schema.nodes[type];
  if (!current || !next) return;
  const fields = type === "fiche" ? fieldsOf(current.attrs.fields) : [];
  editor.view.dispatch(editor.state.tr.setNodeMarkup(pos, next, { ...current.attrs, fields }));
}

function createBlock(name: PageBlockType) {
  return Node.create({
    name,
    group: "block",
    content: "block+",
    defining: true,
    addAttributes() {
      return {
        id: { default: null },
        title: { default: "" },
        collapsed: { default: false },
        fields: { default: [] },
      };
    },
    parseHTML() {
      return [{ tag: `div[data-kind="${name}"]` }];
    },
    renderHTML({ HTMLAttributes }) {
      return ["div", mergeAttributes(HTMLAttributes, { "data-kind": name, "data-block-id": HTMLAttributes.id }), 0];
    },
    addNodeView() {
      return ReactNodeViewRenderer(BlockView);
    },
    addStorage() {
      return name === "section" ? { askDelete: () => undefined } : {};
    },
  });
}

export const sectionBlock = createBlock("section");
export const ideaBlock = createBlock("idea");
export const ficheBlock = createBlock("fiche");
