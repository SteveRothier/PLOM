import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router";
import { LayoutGrid, List, Plus, Search } from "lucide-react";
import { useTranslation } from "react-i18next";
import { HomeShell } from "../../components/layout/HomeShell";
import { Banner } from "../../components/layout/Chrome";
import { Button } from "../../components/ui/Button";
import { Dialog } from "../../components/ui/Dialog";
import { Menu } from "../../components/ui/Menu";
import { formatUpdated } from "../../lib/dates";
import { canDeleteDocument, canDuplicateDocument, partitionDocuments } from "../../lib/documents";
import { matchesTemplate } from "../../lib/templates";
import { listCompartmentSearchText } from "../../services/compartments";
import { createDocument, duplicateDocument, listDocuments, softDeleteDocument } from "../../services/documents";
import { createDocumentFromTemplate, deleteTemplate, listTemplates } from "../../services/templates";
import type { TemplateRecord } from "../../types/templates";
import { useAuth } from "../../app/providers/AuthProvider";
import { useUiStore } from "../../stores/uiStore";
import type { DocumentRecord } from "../../types/documents";

export function HomePage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { session } = useAuth();
  const userId = session?.user.id ?? "";
  const viewMode = useUiStore((state) => state.viewMode);
  const setViewMode = useUiStore((state) => state.setViewMode);
  const [documents, setDocuments] = useState<DocumentRecord[]>([]);
  const [searchText, setSearchText] = useState<Record<string, string>>({});
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [creating, setCreating] = useState(false);
  const creatingRef = useRef(false);
  const [pendingDelete, setPendingDelete] = useState<DocumentRecord | null>(null);
  const [templates, setTemplates] = useState<TemplateRecord[]>([]);
  const [pendingTemplate, setPendingTemplate] = useState<TemplateRecord | null>(null);

  async function load() {
    setLoading(true);
    setError("");
    try {
      const next = await listDocuments("active");
      setDocuments(next);
      try {
        setTemplates(await listTemplates());
      } catch (caught) {
        setTemplates([]);
        setError(caught instanceof Error ? caught.message : t("home.loadError"));
      }
      try {
        setSearchText(await listCompartmentSearchText(next.map((document) => document.id)));
      } catch (caught) {
        setSearchText({});
        setError(caught instanceof Error ? caught.message : t("home.loadError"));
      }
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : t("home.loadError"));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  const groups = partitionDocuments(documents, userId, query, searchText);
  const templateHits = templates.filter((template) => matchesTemplate(template, query));
  const nothingMatches =
    query.trim().length > 0 &&
    groups.personal.length === 0 &&
    groups.shared.length === 0 &&
    templateHits.length === 0;

  async function onCreate() {
    if (creatingRef.current) return;
    creatingRef.current = true;
    setCreating(true);
    setError("");
    try {
      const created = await createDocument();
      void navigate(`/d/${created.id}`, { state: { focusTitle: true } });
    } catch (caught) {
      creatingRef.current = false;
      setError(caught instanceof Error ? caught.message : t("home.loadError"));
      setCreating(false);
    }
  }

  async function onUseTemplate(template: TemplateRecord) {
    if (creatingRef.current) return;
    creatingRef.current = true;
    setCreating(true);
    setError("");
    try {
      const created = await createDocumentFromTemplate(template);
      void navigate(`/d/${created.id}`);
    } catch (caught) {
      creatingRef.current = false;
      setError(caught instanceof Error ? caught.message : t("home.loadError"));
      setCreating(false);
    }
  }

  async function onDeleteTemplate() {
    if (!pendingTemplate) return;
    const target = pendingTemplate;
    setPendingTemplate(null);
    setError("");
    try {
      await deleteTemplate(target.id);
      setTemplates((current) => current.filter((template) => template.id !== target.id));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : t("templates.saveError"));
    }
  }

  async function onDuplicate(document: DocumentRecord) {
    setError("");
    try {
      const copy = await duplicateDocument(document);
      void navigate(`/d/${copy.id}`, { state: { focusTitle: true } });
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : t("home.loadError"));
    }
  }

  async function onDelete() {
    if (!pendingDelete) return;
    const target = pendingDelete;
    setPendingDelete(null);
    setError("");
    try {
      await softDeleteDocument(target.id);
      setDocuments((current) => current.filter((document) => document.id !== target.id));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : t("home.loadError"));
    }
  }

  return (
    <HomeShell
      actions={
        <Button onClick={() => void onCreate()} disabled={creating}>
          <Plus size={16} aria-hidden />
          {creating ? t("home.creating") : t("home.create")}
        </Button>
      }
      search={
        <label className="relative block">
          <span className="sr-only">{t("home.searchLabel")}</span>
          <Search size={16} aria-hidden className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted" />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={t("home.search")}
            className="w-full rounded-full border border-line bg-paper-raised py-2.5 pr-4 pl-10 text-sm outline-none focus-visible:border-accent"
          />
        </label>
      }
    >
      <div className="mb-8 flex items-end justify-between gap-4">
        <div>
          <h1 className="font-reading text-4xl">{t("home.documents")}</h1>
          <p className="mt-2 text-sm text-muted">{t("app.slogan")}</p>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            aria-label={t("home.list")}
            aria-pressed={viewMode === "list"}
            className={`rounded-full p-2 ${viewMode === "list" ? "bg-accent-soft text-accent" : "text-muted hover:bg-ink/5"}`}
            onClick={() => setViewMode("list")}
          >
            <List size={16} aria-hidden />
          </button>
          <button
            type="button"
            aria-label={t("home.grid")}
            aria-pressed={viewMode === "grid"}
            className={`rounded-full p-2 ${viewMode === "grid" ? "bg-accent-soft text-accent" : "text-muted hover:bg-ink/5"}`}
            onClick={() => setViewMode("grid")}
          >
            <LayoutGrid size={16} aria-hidden />
          </button>
          <Link to="/corbeille" className="ml-2 text-sm text-muted no-underline hover:text-ink">
            {t("home.trash")}
          </Link>
        </div>
      </div>

      {error ? (
        <div className="mb-6">
          <Banner>{error}</Banner>
          <Button variant="quiet" className="mt-3" onClick={() => void load()}>
            {t("home.retry")}
          </Button>
        </div>
      ) : null}

      {loading ? <p className="text-sm text-muted">{t("app.loading")}</p> : null}

      {!loading && documents.length === 0 && !query.trim() ? (
        <div className="flex flex-wrap items-center gap-4">
          <p className="max-w-md text-sm leading-relaxed text-muted">{t("home.empty")}</p>
          <Button onClick={() => void onCreate()} disabled={creating}>
            <Plus size={16} aria-hidden />
            {creating ? t("home.creating") : t("home.create")}
          </Button>
        </div>
      ) : null}

      {!loading && nothingMatches ? <p className="text-sm text-muted">{t("home.emptySearch")}</p> : null}

      {!loading && documents.length > 0 && !nothingMatches ? (
        <div className="space-y-10">
          <DocumentSection
            title={t("home.personal")}
            documents={groups.personal}
            userId={userId}
            viewMode={viewMode}
            query={query}
            onDuplicate={onDuplicate}
            onDelete={setPendingDelete}
          />
          {groups.shared.length > 0 ? (
            <DocumentSection
              title={t("home.shared")}
              documents={groups.shared}
              userId={userId}
              viewMode={viewMode}
              query={query}
              onDuplicate={onDuplicate}
              onDelete={setPendingDelete}
            />
          ) : null}
        </div>
      ) : null}

      {!loading && templateHits.length > 0 ? (
        <TemplateSection
          templates={templateHits}
          onUse={(template) => void onUseTemplate(template)}
          onDelete={setPendingTemplate}
        />
      ) : null}

      <Dialog
        open={pendingTemplate !== null}
        title={t("templates.deleteTitle")}
        description={t("templates.deleteBody")}
        confirmLabel={t("documents.delete")}
        cancelLabel={t("documents.cancel")}
        onClose={() => setPendingTemplate(null)}
        onConfirm={() => void onDeleteTemplate()}
      />

      <Dialog
        open={pendingDelete !== null}
        title={t("documents.confirmTitle")}
        description={t("documents.confirmBody")}
        confirmLabel={t("documents.delete")}
        cancelLabel={t("documents.cancel")}
        onClose={() => setPendingDelete(null)}
        onConfirm={() => void onDelete()}
      />
    </HomeShell>
  );
}

function TemplateSection({
  templates,
  onUse,
  onDelete,
}: {
  templates: TemplateRecord[];
  onUse: (template: TemplateRecord) => void;
  onDelete: (template: TemplateRecord) => void;
}) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const documents = templates.filter((template) => template.kind === "document");
  const compartments = templates.filter((template) => template.kind === "compartment");

  return (
    <section className="mt-12">
      <h2 className="text-xs font-medium tracking-[0.16em] text-muted uppercase">{t("templates.title")}</h2>
      <p className="mt-3 max-w-xl text-sm leading-relaxed text-muted">{t("templates.hint")}</p>
      <TemplateGroup title={t("templates.documents")} templates={documents} onUse={onUse} onDelete={onDelete} onOpen={(id) => void navigate(`/m/${id}`)} />
      <TemplateGroup title={t("templates.compartments")} templates={compartments} onUse={onUse} onDelete={onDelete} onOpen={(id) => void navigate(`/m/${id}`)} />
    </section>
  );
}

function TemplateGroup({
  title,
  templates,
  onUse,
  onDelete,
  onOpen,
}: {
  title: string;
  templates: TemplateRecord[];
  onUse: (template: TemplateRecord) => void;
  onDelete: (template: TemplateRecord) => void;
  onOpen: (id: string) => void;
}) {
  const { t } = useTranslation();
  if (templates.length === 0) return null;
  return (
    <div className="mt-6">
      <h3 className="text-sm text-muted">{title}</h3>
      <ul className="mt-2 divide-y divide-line">
        {templates.map((template) => (
          <li key={template.id} className="flex items-start gap-3 py-3">
            <button type="button" className="min-w-0 flex-1 text-left" onClick={() => onUse(template)}>
              <span className="block truncate font-reading text-xl text-ink">{template.title}</span>
              {template.description ? (
                <span className="mt-1 block truncate text-sm text-muted">{template.description}</span>
              ) : null}
            </button>
            {template.builtIn ? (
              <button type="button" className="text-sm text-muted hover:text-ink" onClick={() => onOpen(template.id)}>
                {t("templates.view")}
              </button>
            ) : (
              <Menu
                label={t("templates.actions")}
                items={[
                  { id: "edit", label: t("templates.edit"), onSelect: () => onOpen(template.id) },
                  {
                    id: "delete",
                    label: t("documents.delete"),
                    tone: "danger",
                    onSelect: () => onDelete(template),
                  },
                ]}
              />
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

function DocumentSection({
  title,
  documents,
  userId,
  viewMode,
  query,
  empty,
  onDuplicate,
  onDelete,
}: {
  title: string;
  documents: DocumentRecord[];
  userId: string;
  viewMode: "list" | "grid";
  query: string;
  empty?: string;
  onDuplicate: (document: DocumentRecord) => void;
  onDelete: (document: DocumentRecord) => void;
}) {
  const { t } = useTranslation();
  if (documents.length === 0 && !empty) return null;

  return (
    <section>
      <h2 className="text-xs font-medium tracking-[0.16em] text-muted uppercase">{title}</h2>
      {documents.length === 0 ? <p className="mt-3 text-sm text-muted">{empty}</p> : null}
      {documents.length > 0 ? (
        <ul className={viewMode === "grid" ? "mt-3 grid gap-3 sm:grid-cols-2" : "mt-2 divide-y divide-line"}>
          {documents.map((document) => (
            <li key={document.id} className={viewMode === "grid" ? "rounded-xl border border-line px-4 py-4" : ""}>
              <div className={`flex items-start gap-3 ${viewMode === "grid" ? "" : "py-3"}`}>
                <Link to={`/d/${document.id}`} className="min-w-0 flex-1 no-underline">
                  <span className="block truncate font-reading text-xl text-ink">
                    {document.title.trim() || t("documents.untitled")}
                  </span>
                  <span className="mt-1 block text-sm text-muted">
                    {t("documents.updated", { date: formatUpdated(document.updated_at) })}
                  </span>
                  {query.trim() && document.description.trim() ? (
                    <span className="mt-1 block truncate text-sm text-muted">{document.description}</span>
                  ) : null}
                </Link>
                <div className="flex items-center gap-2">
                  {document.owner_id !== userId ? (
                    <span className="text-xs text-muted">{t("documents.sharedBadge")}</span>
                  ) : null}
                  {document.visibility === "invited" ? (
                    <span className="text-xs text-muted">{t("documents.visibilityInvited")}</span>
                  ) : null}
                  {document.visibility === "link" ? (
                    <span className="text-xs text-muted">{t("documents.visibilityLink")}</span>
                  ) : null}
                  <Menu
                    label={t("documents.actions")}
                    items={[
                      ...(canDuplicateDocument(document.role)
                        ? [{ id: "duplicate", label: t("documents.duplicate"), onSelect: () => onDuplicate(document) }]
                        : []),
                      ...(canDeleteDocument(document.role)
                        ? [
                            {
                              id: "delete",
                              label: t("documents.delete"),
                              tone: "danger" as const,
                              onSelect: () => onDelete(document),
                            },
                          ]
                        : []),
                    ]}
                  />
                </div>
              </div>
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}
