import { useEffect, useMemo, useRef, useState } from "react";

const emptyIds: string[] = [];
import { useLocation, useNavigate, useParams } from "react-router";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { Banner, Splash } from "../../components/layout/Chrome";
import { DocumentBar } from "../../components/layout/DocumentBar";
import { DocumentMenus } from "../../components/layout/DocumentMenus";
import { DocumentShell } from "../../components/layout/DocumentShell";
import { FindBar } from "../../components/layout/FindBar";
import { SideNav } from "./SideNav";
import { FormatBar } from "../../components/layout/FormatBar";
import { SidePanel } from "../../components/layout/SidePanel";
import { Button } from "../../components/ui/Button";
import { Dialog } from "../../components/ui/Dialog";
import { Menu } from "../../components/ui/Menu";
import type { Editor, JSONContent } from "@tiptap/core";
import { useEditorState } from "@tiptap/react";
import { DocumentCollab } from "../collab/DocumentCollab";
import { Presence } from "../collab/Presence";
import { PageCanvas } from "./PageCanvas";
import { useEditorSession } from "../../editor/session";
import { childrenOf } from "../../lib/compartments";
import { canDeleteDocument, canDuplicateDocument, canEditMetadata, canInvite } from "../../lib/documents";
import { pageMarkdown } from "../../lib/markdown";
import { scrollDocumentTo } from "../../lib/scrollDocument";
import { combineStatus } from "../../lib/saveStatus";
import {
  duplicateOutlinePiece,
  emptyBlock,
  insertOutlineChild,
  emptyPage,
  hasNestedBlocks,
  moveOutlineNode,
  moveOutlinePiece,
  outlineFromPage,
  outlineSignature,
  pageCounts,
  pageFromCompartments,
  reassignIds,
  removeOutlinePiece,
  removePageNode,
} from "../../lib/page";
import { templateNodesFromPage } from "../../lib/templates";
import type { SelectedBlock } from "../../components/layout/SidePanel";
import { inviteDocumentMember } from "../../services/collab";
import { createDocument, duplicateDocument, getDocument, softDeleteDocument } from "../../services/documents";
import { uploadDocumentFile } from "../../services/files";
import { createTemplate, listTemplates } from "../../services/templates";
import { applyStructure, useStructureUi } from "../assistant/structure";
import { useUiStore } from "../../stores/uiStore";
import type { TemplateRecord } from "../../types/templates";
import type { CompartmentType, FicheField } from "../../types/compartments";
import type { DocumentRecord, SaveStatus } from "../../types/documents";
import { useAutosave } from "./useAutosave";
import { useFind } from "./useFind";

export function DocumentPage() {
  const { t } = useTranslation();
  const structure = useStructureUi();
  const { documentId = "" } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const titleRef = useRef<HTMLInputElement>(null);
  const [record, setRecord] = useState<DocumentRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [missing, setMissing] = useState(false);
  const [error, setError] = useState("");
  const [confirming, setConfirming] = useState(false);
  const [inviting, setInviting] = useState(false);
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRole, setInviteRole] = useState<"editor" | "reader">("editor");
  const [inviteError, setInviteError] = useState("");
  const [inviteWorking, setInviteWorking] = useState(false);
  const [notice, setNotice] = useState("");
  const [templates, setTemplates] = useState<TemplateRecord[]>([]);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [wordsOpen, setWordsOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [page, setPage] = useState<JSONContent>(emptyPage());
  const [pageStatus, setPageStatus] = useState<SaveStatus>("saved");
  const [outlineTarget, setOutlineTarget] = useState<string | null>(null);
  const focusTitle = Boolean((location.state as { focusTitle?: boolean } | null)?.focusTitle);
  const reading = useUiStore((state) => state.reading);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setMissing(false);
    setRecord(null);
    void getDocument(documentId)
      .then((found) => {
        if (cancelled) return;
        setRecord(found);
        setMissing(!found);
      })
      .catch((caught: unknown) => {
        if (!cancelled) setError(caught instanceof Error ? caught.message : t("documents.missing"));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [documentId, t]);

  useEffect(() => {
    void listTemplates()
      .then((found) => setTemplates(found.filter((template) => template.kind === "compartment")))
      .catch(() => undefined);
  }, []);

  const editable = record ? canEditMetadata(record.role) : false;
  const writing = editable && !reading;
  const autosave = useAutosave(record, editable);
  const editor = useEditorSession((state) => state.editor);
  const [followedId, setFollowedId] = useState<string | null>(null);
  const [pickedId, setPickedId] = useState<string | null>(null);
  const hashSeen = useRef(false);
  const selected = useEditorState({
    editor,
    selector: (snapshot): SelectedBlock | null => {
      const current = snapshot.editor;
      if (!current) return null;
      const { $from } = current.state.selection;
      for (let depth = $from.depth; depth > 0; depth -= 1) {
        const node = $from.node(depth);
        if (node.type.name !== "section" && node.type.name !== "idea" && node.type.name !== "fiche") continue;
        return {
          id: typeof node.attrs.id === "string" ? node.attrs.id : "",
          type: node.type.name,
          title: typeof node.attrs.title === "string" ? node.attrs.title : "",
          fields: Array.isArray(node.attrs.fields) ? (node.attrs.fields as FicheField[]) : [],
        };
      }
      return null;
    },
  });

  useEffect(() => {
    const root = document.querySelector(".document-scroll");
    if (!(root instanceof HTMLElement)) return;
    const sync = () => {
      const current = useEditorSession.getState().editor;
      const fromCursor = current ? headingIdBefore(current) : null;
      if (fromCursor && headingVisible(root, fromCursor)) {
        setFollowedId(fromCursor);
        return;
      }
      setFollowedId(topVisibleHeading(root) ?? fromCursor);
    };
    sync();
    editor?.on("selectionUpdate", sync);
    root.addEventListener("scroll", sync, { passive: true });
    return () => {
      editor?.off("selectionUpdate", sync);
      root.removeEventListener("scroll", sync);
    };
  }, [editor]);

  useEffect(() => {
    if (!record) {
      window.document.title = "PLOM";
      return;
    }
    const label = (autosave.title.trim() || t("documents.untitled")) + " — PLOM";
    window.document.title = label;
    return () => {
      window.document.title = "PLOM";
    };
  }, [autosave.title, record, t]);

  useEffect(() => {
    if (!focusTitle || !record) return;
    titleRef.current?.focus();
    titleRef.current?.select();
  }, [focusTitle, record]);

  useEffect(() => {
    useUiStore.getState().setReading(false);
    return () => useUiStore.getState().setReading(false);
  }, [documentId]);

  const find = useFind({ editable: writing });
  const counts = pageCounts(page);
  const signature = outlineSignature(page);
  const outline = useMemo(() => outlineFromPage(page), [signature]);
  const savedIds = useUiStore((state) => (record ? state.favorites[record.id] : undefined) ?? emptyIds);

  async function onCreate() {
    setError("");
    try {
      const created = await createDocument();
      void navigate(`/d/${created.id}`, { state: { focusTitle: true } });
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : t("home.loadError"));
    }
  }

  function insertAt(type: CompartmentType) {
    useEditorSession.getState().editor?.chain().focus().insertContent(emptyBlock(type, t("compartments.defaultName"))).run();
  }

  function insertTemplateAt(templateId: string) {
    const template = templates.find((item) => item.id === templateId);
    const current = useEditorSession.getState().editor;
    if (!template || !current) return;
    current.chain().focus().insertContent(pageFromCompartments(template.body).content ?? []).run();
  }

  useEffect(() => {
    if (hashSeen.current) return;
    const hash = window.location.hash;
    if (!hash.startsWith("#b=")) return;
    const id = decodeURIComponent(hash.slice(3));
    const node = document.querySelector(`[data-block-id="${CSS.escape(id)}"]`);
    if (!(node instanceof HTMLElement)) return;
    hashSeen.current = true;
    setPickedId(id);
    scrollDocumentTo(node);
  }, [signature]);

  function focusCreated(id: string, heading: boolean) {
    const current = useEditorSession.getState().editor;
    requestAnimationFrame(() => {
      const target = document.querySelector(`[data-block-id="${CSS.escape(id)}"]`);
      if (target instanceof HTMLElement) scrollDocumentTo(target);
      if (!current) return;
      if (!heading) {
        const input = target?.querySelector("input");
        if (input instanceof HTMLElement) input.focus();
        return;
      }
      current.state.doc.descendants((node, pos) => {
        if (node.attrs.id !== id || node.type.name !== "heading") return;
        current.chain().focus().setTextSelection(pos + 1).run();
        return false;
      });
    });
  }

  function replacePage(body: JSONContent) {
    const current = useEditorSession.getState().editor;
    if (!current) return;
    current.commands.command(({ tr, state }) => {
      const node = state.schema.nodeFromJSON(body);
      tr.replaceWith(0, state.doc.content.size, node.content);
      return true;
    });
  }

  function downloadMarkdown() {
    const markdown = pageMarkdown(autosave.title, page);
    const blob = new Blob([markdown], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    const base = autosave.title.trim() || t("documents.untitled");
    link.href = url;
    link.download = `${base.replace(/[\\/:*?"<>|]+/g, " ").trim() || "document"}.md`;
    link.click();
    URL.revokeObjectURL(url);
  }

  function showPlan() {
    const wide = window.matchMedia("(min-width: 768px)").matches;
    if (wide) useUiStore.getState().setNavOpen(true);
    else useUiStore.getState().setPlanDrawer(true);
    requestAnimationFrame(() => {
      const plan = document.getElementById("document-plan");
      const button = plan?.querySelector("button");
      if (button instanceof HTMLElement) button.focus();
    });
  }

  async function saveDocumentTemplate() {
    if (!record) return;
    setError("");
    try {
      await createTemplate({
        kind: "document",
        title: autosave.title,
        description: autosave.description,
        body: templateNodesFromPage(page),
      });
      setNotice(t("templates.saved"));
    } catch (caught) {
      setNotice("");
      setError(caught instanceof Error ? caught.message : t("templates.saveError"));
    }
  }

  async function sendFile(file: File) {
    if (!record) return;
    setError("");
    try {
      const stored = await uploadDocumentFile(record.id, file);
      useEditorSession.getState().editor?.chain().focus().insertContent({ type: "file", attrs: { path: stored.path, name: stored.name } }).run();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : t("chrome.filePrompt"));
    }
  }

  async function saveCompartmentTemplate(id: string) {
    const source = findBlock(page, id);
    setError("");
    try {
      await createTemplate({
        kind: "compartment",
        title: titleOf(source) || t("templates.savedCompartment"),
        description: "",
        body: templateNodesFromPage({ type: "doc", content: source ? [source] : [] }),
      });
      setTemplates((await listTemplates()).filter((template) => template.kind === "compartment"));
      setNotice(t("templates.saved"));
    } catch (caught) {
      setNotice("");
      setError(caught instanceof Error ? caught.message : t("templates.saveError"));
    }
  }

  async function onDuplicate() {
    if (!record) return;
    setError("");
    try {
      const copy = await duplicateDocument({
        id: record.id,
        title: autosave.title,
        description: autosave.description,
      });
      void navigate(`/d/${copy.id}`, { state: { focusTitle: true } });
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : t("home.loadError"));
    }
  }

  async function onInvite() {
    if (!record || inviteWorking) return;
    setInviteWorking(true);
    setInviteError("");
    try {
      const name = await inviteDocumentMember(record.id, inviteEmail, inviteRole);
      setInviting(false);
      setInviteEmail("");
      setNotice(t("collab.invited", { name }));
    } catch (caught) {
      const code = caught instanceof Error ? caught.message : "";
      setInviteError(
        t(code === "unknown_account" ? "collab.unknown" : code === "already_owner" ? "collab.alreadyOwner" : "collab.failed"),
      );
    } finally {
      setInviteWorking(false);
    }
  }

  async function onDelete() {
    if (!record) return;
    setConfirming(false);
    try {
      await softDeleteDocument(record.id);
      void navigate("/");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : t("home.loadError"));
    }
  }

  if (loading) return <Splash label={t("app.loading")} />;

  if (missing || !record) {
    return (
      <main className="mx-auto flex min-h-svh max-w-lg flex-col justify-center px-6">
        <h1 className="font-reading text-3xl">{t("documents.missing")}</h1>
        {error ? (
          <div className="mt-4">
            <Banner>{error}</Banner>
          </div>
        ) : null}
        <Link to="/" className="mt-6 text-sm text-accent no-underline">
          {t("documents.backHome")}
        </Link>
      </main>
    );
  }

  return (
    <DocumentCollab documentId={record.id} onTree={() => undefined}>
      <DocumentShell
        bar={
          <DocumentBar
            title={autosave.title}
            onTitleChange={autosave.setTitle}
            titleRef={titleRef}
            readOnly={!editable}
            canShare={canInvite(record.role)}
            onShare={() => setInviting(true)}
            presence={<Presence />}
            status={
              editable ? (
                <SaveState
                  status={combineStatus(autosave.status, pageStatus)}
                  onRetry={() => {
                    autosave.retry();
                  }}
                />
              ) : (
                <span className="text-xs text-muted">{t("documents.readOnly")}</span>
              )
            }
            menu={
              <Menu
                label={t("documents.actions")}
                items={[
                  ...(canInvite(record.role)
                    ? [{ id: "invite", label: t("collab.invite"), onSelect: () => setInviting(true) }]
                    : []),
                  ...(editable
                    ? [{ id: "template", label: t("templates.saveDocument"), onSelect: () => void saveDocumentTemplate() }]
                    : []),
                  ...(canDuplicateDocument(record.role)
                    ? [{ id: "duplicate", label: t("documents.duplicate"), onSelect: () => void onDuplicate() }]
                    : []),
                  ...(canDeleteDocument(record.role)
                    ? [
                        {
                          id: "delete",
                          label: t("documents.delete"),
                          tone: "danger" as const,
                          onSelect: () => setConfirming(true),
                        },
                      ]
                    : []),
                ]}
              />
            }
          />
        }
        menus={
          <DocumentMenus
            editable={writing}
            canDuplicate={canDuplicateDocument(record.role)}
            templates={templates.map((template) => ({ id: template.id, title: template.title }))}
            onCreate={() => void onCreate()}
            onOpen={() => void navigate("/")}
            onDuplicate={() => void onDuplicate()}
            onRename={() => {
              titleRef.current?.focus();
              titleRef.current?.select();
            }}
            onDownload={downloadMarkdown}
            onPrint={() => window.print()}
            onSettings={() => setSettingsOpen(true)}
            onFind={() => find.openFind("find")}
            onReplace={() => find.openFind("replace")}
            onInsert={insertAt}
            onTemplate={insertTemplateAt}
            onFile={() => document.getElementById("document-file")?.click()}
            onWordCount={() => setWordsOpen(true)}
            onShortcuts={() => setShortcutsOpen(true)}
            onNavigate={showPlan}
            onNotice={setNotice}
            favoriteLabel={(followedId || selected?.id) && savedIds.includes((followedId || selected?.id) ?? "") ? t("nav.unfavorite") : t("chrome.favorite")}
            favoriteDisabled={!(followedId || selected?.id)}
            onFavorite={() => {
              const id = followedId || selected?.id;
              if (!id) return;
              useUiStore.getState().toggleFavorite(record.id, id);
            }}
          />
        }
        toolbar={
          <FormatBar
            editable={writing}
            templates={templates.map((template) => ({ id: template.id, title: template.title }))}
            onFind={() => find.openFind("find")}
            onPrint={() => window.print()}
            onInsert={insertAt}
            onTemplate={insertTemplateAt}
          />
        }
        find={
          find.open ? (
            <FindBar
              query={find.query}
              replacement={find.replacement}
              countLabel={find.countLabel}
              canReplace={find.canReplace}
              queryRef={find.queryRef}
              replaceRef={find.replaceRef}
              onQuery={find.setQuery}
              onReplacement={find.setReplacement}
              onPrevious={find.previous}
              onNext={find.next}
              onReplace={find.replace}
              onReplaceAll={find.replaceAll}
              onClose={find.closeFind}
            />
          ) : null
        }
        planTitle={false}
        plan={
          <SideNav
            documentId={record.id}
            editable={writing}
            page={page}
            items={outline}
            followedId={followedId}
            pickedId={pickedId}
            onPick={setPickedId}
            onOpen={(id) => {
              useUiStore.getState().setPlanDrawer(false);
              const target = document.querySelector(`[data-block-id="${CSS.escape(id)}"]`);
              if (target instanceof HTMLElement) scrollDocumentTo(target);
            }}
            onLevel={(id, level) => {
              useEditorSession.getState().editor?.commands.command(({ tr, state }) => {
                let found = false;
                state.doc.descendants((node, pos) => {
                  if (found || node.type.name !== "heading" || node.attrs.id !== id) return;
                  tr.setNodeMarkup(pos, undefined, { ...node.attrs, level });
                  found = true;
                  return false;
                });
                return found;
              });
            }}
            onTransform={(id, type) => {
              useEditorSession.getState().editor?.commands.command(({ tr, state }) => {
                let found = false;
                state.doc.descendants((node, pos) => {
                  if (found || node.attrs.id !== id) return;
                  const next = state.schema.nodes[type];
                  if (!next) return false;
                  const fields = type === "fiche" ? (Array.isArray(node.attrs.fields) ? node.attrs.fields : []) : [];
                  tr.setNodeMarkup(pos, next, { ...node.attrs, fields });
                  found = true;
                  return false;
                });
                return found;
              });
            }}
            onMove={(id, parentId) => {
              const current = useEditorSession.getState().editor;
              if (current) replacePage(moveOutlineNode(current.getJSON(), id, parentId, 999));
            }}
            onSaveTemplate={(id) => void saveCompartmentTemplate(id)}
            onCopyLink={(id) => {
              const url = new URL(window.location.href);
              url.hash = `b=${id}`;
              void navigator.clipboard.writeText(url.toString()).catch(() => setNotice(t("chrome.clipboardError")));
            }}
            onPlace={(id, parentId, index) => {
              const current = useEditorSession.getState().editor;
              if (!current) return;
              const dragged = outline.find((item) => item.id === id);
              const scope = dragged?.type === "heading" ? "section" : "node";
              const peers = childrenOf(outline, parentId).filter((item) => item.id !== id);
              const body = current.getJSON();
              if (index < peers.length) {
                const target = peers[index];
                if (target) replacePage(moveOutlinePiece(body, id, target.id, "before", scope));
                return;
              }
              const last = peers[peers.length - 1];
              if (last) {
                replacePage(moveOutlinePiece(body, id, last.id, "after", scope));
                return;
              }
              replacePage(moveOutlinePiece(body, id, parentId, "into", scope));
            }}
            onToggle={(id, collapsed) => {
              const current = useEditorSession.getState().editor;
              current?.commands.command(({ tr, state }) => {
                let found = false;
                state.doc.descendants((node, pos) => {
                  if (found || node.attrs.id !== id) return;
                  tr.setNodeMarkup(pos, undefined, { ...node.attrs, collapsed });
                  found = true;
                  return false;
                });
                return found;
              });
            }}
            onRename={(id) => {
              const target = document.querySelector(`[data-block-id="${CSS.escape(id)}"]`);
              if (target instanceof HTMLElement) scrollDocumentTo(target);
              const current = useEditorSession.getState().editor;
              let heading = false;
              current?.state.doc.descendants((node, pos) => {
                if (heading || node.attrs.id !== id || node.type.name !== "heading") return;
                current.chain().focus().setTextSelection({ from: pos + 1, to: pos + node.nodeSize - 1 }).run();
                heading = true;
                return false;
              });
              if (heading) return;
              const input = document.querySelector(`[data-block-id="${CSS.escape(id)}"] input`);
              if (input instanceof HTMLElement) input.focus();
            }}
            onDuplicate={(id) => {
              const current = useEditorSession.getState().editor;
              if (!current) return;
              if (outline.find((item) => item.id === id)?.type === "heading") {
                replacePage(duplicateOutlinePiece(current.getJSON(), id, "section"));
                return;
              }
              current.commands.command(({ tr, state }) => {
                let found = false;
                state.doc.descendants((node, pos) => {
                  if (found || node.attrs.id !== id) return;
                  tr.insert(pos + node.nodeSize, state.schema.nodeFromJSON(reassignIds(node.toJSON())));
                  found = true;
                  return false;
                });
                return found;
              });
            }}
            onRemove={(id) => setOutlineTarget(id)}
            onAdd={insertAt}
            onAddChild={(id, kind) => {
              const current = useEditorSession.getState().editor;
              if (!current) return;
              if (kind === "heading") {
                let level = 2;
                let found = false;
                current.state.doc.descendants((node) => {
                  if (found || node.attrs.id !== id || node.type.name !== "heading") return;
                  level = typeof node.attrs.level === "number" ? node.attrs.level : 2;
                  found = true;
                  return false;
                });
                if (!found || level >= 5) return;
                const created = crypto.randomUUID();
                replacePage(insertOutlineChild(current.getJSON(), id, { type: "heading", attrs: { id: created, level: level + 1 } }));
                setPickedId(created);
                focusCreated(created, true);
                return;
              }
              const child = emptyBlock(kind, t("compartments.defaultName"));
              const created = typeof child.attrs?.id === "string" ? child.attrs.id : "";
              if (!created) return;
              replacePage(insertOutlineChild(current.getJSON(), id, child));
              setPickedId(created);
              focusCreated(created, false);
            }}
          />
        }
        side={<SidePanel block={selected ?? null} documentId={record.id} role={record.role} />}
      >
        {error ? (
          <div className="mb-6">
            <Banner>{error}</Banner>
          </div>
        ) : null}
        {notice ? <p className="mb-6 text-sm text-muted">{notice}</p> : null}
        <PageCanvas
          documentId={record.id}
          editable={editable}
          writing={writing}
          templates={templates
            .filter((template) => template.kind === "compartment")
            .map((template) => ({ id: template.id, title: template.title, body: template.body }))}
          onPage={setPage}
          onStatus={setPageStatus}
          onError={setError}
          onSaveTemplate={(id) => void saveCompartmentTemplate(id)}
        />
      </DocumentShell>
      <input
        id="document-file"
        type="file"
        className="hidden"
        aria-label={t("chrome.filePrompt")}
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (file) void sendFile(file);
        }}
      />
      <Dialog
        open={structure.sections !== null}
        title={t("chrome.structureTitle")}
        description={t("chrome.structureBody")}
        confirmLabel={t("chrome.structureAccept")}
        confirmVariant="primary"
        cancelLabel={t("documents.cancel")}
        onClose={() => structure.close()}
        onConfirm={() => {
          const editor = useEditorSession.getState().editor;
          if (editor && structure.sections) applyStructure(editor, structure.sections, structure.range);
          structure.close();
        }}
      >
        <ul className="max-h-64 space-y-3 overflow-y-auto text-sm">
          {structure.sections?.map((section, index) => (
            <li key={`${section.title}-${index}`}>
              <p className="font-medium text-ink">{section.title}</p>
              <p className="text-muted">{section.body}</p>
            </li>
          ))}
        </ul>
      </Dialog>
      <Dialog
        open={inviting}
        title={t("collab.inviteTitle")}
        description={t("collab.inviteBody")}
        confirmLabel={t("collab.send")}
        confirmVariant="primary"
        confirmDisabled={inviteWorking || inviteEmail.trim().length === 0}
        cancelLabel={t("documents.cancel")}
        onClose={() => {
          setInviting(false);
          setInviteError("");
        }}
        onConfirm={() => void onInvite()}
      >
        <label className="block text-sm text-muted">
          {t("collab.email")}
          <input
            value={inviteEmail}
            type="email"
            autoComplete="off"
            onChange={(event) => setInviteEmail(event.target.value)}
            className="mt-1 w-full rounded-lg border border-line bg-transparent px-3 py-2 text-ink outline-none"
          />
        </label>
        <label className="mt-3 block text-sm text-muted">
          {t("collab.role")}
          <select
            value={inviteRole}
            onChange={(event) => setInviteRole(event.target.value === "reader" ? "reader" : "editor")}
            className="mt-1 w-full rounded-lg border border-line bg-transparent px-3 py-2 text-ink outline-none"
          >
            <option value="editor">{t("collab.editor")}</option>
            <option value="reader">{t("collab.reader")}</option>
          </select>
        </label>
        {inviteError ? <p className="mt-3 text-sm text-danger">{inviteError}</p> : null}
      </Dialog>
      <Dialog
        open={confirming}
        title={t("documents.confirmTitle")}
        description={t("documents.confirmBody")}
        confirmLabel={t("documents.delete")}
        cancelLabel={t("documents.cancel")}
        onClose={() => setConfirming(false)}
        onConfirm={() => void onDelete()}
      />
      <Dialog
        open={settingsOpen}
        title={t("chrome.settings")}
        description={t("chrome.settingsBody")}
        confirmLabel={t("chrome.close")}
        confirmVariant="primary"
        cancelLabel={t("documents.cancel")}
        onClose={() => setSettingsOpen(false)}
        onConfirm={() => setSettingsOpen(false)}
      >
        <textarea
          value={autosave.description}
          readOnly={!editable}
          rows={4}
          aria-label={t("documents.description")}
          placeholder={t("documents.description")}
          onChange={(event) => autosave.setDescription(event.target.value)}
          className="mt-3 w-full rounded-lg border border-line bg-transparent px-3 py-2 text-sm text-ink outline-none"
        />
      </Dialog>
      <Dialog
        open={wordsOpen}
        title={t("chrome.wordCount")}
        description={t("chrome.wordCountBody", counts)}
        confirmLabel={t("chrome.close")}
        confirmVariant="primary"
        cancelLabel={t("documents.cancel")}
        onClose={() => setWordsOpen(false)}
        onConfirm={() => setWordsOpen(false)}
      />
      <Dialog
        open={shortcutsOpen}
        title={t("chrome.shortcuts")}
        description={t("chrome.shortcutsBody")}
        confirmLabel={t("chrome.close")}
        confirmVariant="primary"
        cancelLabel={t("documents.cancel")}
        onClose={() => setShortcutsOpen(false)}
        onConfirm={() => setShortcutsOpen(false)}
      >
        <ul className="mt-4 space-y-2 text-sm">
          {[
            ["Ctrl+Z", t("chrome.undo")],
            ["Ctrl+Y", t("chrome.redo")],
            ["Ctrl+B", t("compartments.bold")],
            ["Ctrl+I", t("compartments.italic")],
            ["Ctrl+U", t("compartments.underline")],
            ["Ctrl+F", t("chrome.find")],
            ["/", t("compartments.slashLabel")],
          ].map(([keys, label]) => (
            <li key={keys} className="flex items-center justify-between gap-4">
              <span>{label}</span>
              <span className="text-muted">{keys}</span>
            </li>
          ))}
        </ul>
      </Dialog>
      <Dialog
        open={outlineTarget !== null}
        title={
          outlineTarget && outline.find((item) => item.id === outlineTarget)?.type === "heading"
            ? t("compartments.deleteHeadingTitle")
            : outlineTarget && hasNestedBlocks(page, outlineTarget)
              ? t("compartments.deleteParentTitle")
              : t("compartments.deleteTitle")
        }
        description={
          outlineTarget && outline.find((item) => item.id === outlineTarget)?.type === "heading"
            ? t("compartments.deleteHeadingBody")
            : outlineTarget && hasNestedBlocks(page, outlineTarget)
              ? t("compartments.deleteParentBody")
              : t("compartments.deleteBody")
        }
        confirmLabel={outlineTarget && outline.find((item) => item.id === outlineTarget)?.type !== "heading" && hasNestedBlocks(page, outlineTarget) ? t("compartments.deleteWithChildren") : t("compartments.delete")}
        alternateLabel={outlineTarget && outline.find((item) => item.id === outlineTarget)?.type !== "heading" && hasNestedBlocks(page, outlineTarget) ? t("compartments.promoteChildren") : undefined}
        cancelLabel={t("documents.cancel")}
        onClose={() => setOutlineTarget(null)}
        onConfirm={() => {
          if (!outlineTarget) return;
          const current = useEditorSession.getState().editor;
          if (current) {
            const heading = outline.find((item) => item.id === outlineTarget)?.type === "heading";
            replacePage(
              heading
                ? removeOutlinePiece(current.getJSON(), outlineTarget, "section")
                : removePageNode(current.getJSON(), outlineTarget, "subtree"),
            );
          }
          setOutlineTarget(null);
        }}
        onAlternate={
          outlineTarget && hasNestedBlocks(page, outlineTarget)
            ? () => {
                const current = useEditorSession.getState().editor;
                if (current && outlineTarget) replacePage(removePageNode(current.getJSON(), outlineTarget, "promote"));
                setOutlineTarget(null);
              }
            : undefined
        }
      />
    </DocumentCollab>
  );
}

function headingIdBefore(editor: Editor) {
  let found: string | null = null;
  editor.state.doc.nodesBetween(0, editor.state.selection.from, (node) => {
    if (node.type.name === "heading" && typeof node.attrs.id === "string") found = node.attrs.id;
  });
  return found;
}

function headingVisible(root: HTMLElement, id: string) {
  const node = root.querySelector(`[data-block-id="${CSS.escape(id)}"]`);
  if (!(node instanceof HTMLElement)) return false;
  const box = root.getBoundingClientRect();
  const rect = node.getBoundingClientRect();
  return rect.bottom > box.top && rect.top < box.bottom;
}

function topVisibleHeading(root: HTMLElement) {
  const box = root.getBoundingClientRect();
  let best: { id: string; top: number } | null = null;
  for (const heading of root.querySelectorAll("h1[data-block-id], h2[data-block-id], h3[data-block-id], h4[data-block-id], h5[data-block-id]")) {
    const id = heading.getAttribute("data-block-id");
    if (!id) continue;
    const rect = heading.getBoundingClientRect();
    if (rect.bottom <= box.top || rect.top >= box.bottom) continue;
    if (!best || rect.top < best.top) best = { id, top: rect.top };
  }
  return best?.id ?? null;
}

function findBlock(body: JSONContent, id: string): JSONContent | null {
  for (const node of body.content ?? []) {
    if (node.attrs?.id === id) return node;
    const nested = findBlock({ type: "doc", content: node.content }, id);
    if (nested) return nested;
  }
  return null;
}

function titleOf(node: JSONContent | null) {
  return node && typeof node.attrs?.title === "string" ? node.attrs.title.trim() : "";
}

function SaveState({ status, onRetry }: { status: SaveStatus; onRetry: () => void }) {
  const { t } = useTranslation();
  const tone = status === "error" ? "text-danger" : status === "offline" ? "text-muted" : "text-muted";
  return (
    <span className={`flex items-center gap-2 text-xs ${tone}`} role="status" aria-live="polite">
      {t(`save.${status}`)}
      {status === "error" ? (
        <Button variant="quiet" className="px-2 py-1" onClick={onRetry}>
          {t("save.retry")}
        </Button>
      ) : null}
    </span>
  );
}
