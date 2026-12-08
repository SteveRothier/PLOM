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
import { createDocument, duplicateDocument, listDocuments, softDeleteDocument } from "../../services/documents";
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
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [creating, setCreating] = useState(false);
  const creatingRef = useRef(false);
  const [pendingDelete, setPendingDelete] = useState<DocumentRecord | null>(null);

  async function load() {
    setLoading(true);
    setError("");
    try {
      setDocuments(await listDocuments("active"));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : t("home.loadError"));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  const groups = partitionDocuments(documents, userId, query);
  const nothingMatches = query.trim().length > 0 && groups.personal.length === 0 && groups.shared.length === 0;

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
        <p className="max-w-md text-sm leading-relaxed text-muted">{t("home.empty")}</p>
      ) : null}

      {!loading && nothingMatches ? <p className="text-sm text-muted">{t("home.emptySearch")}</p> : null}

      {!loading && !nothingMatches ? (
        <div className="space-y-10">
          <DocumentSection
            title={t("home.recent")}
            documents={groups.recent}
            userId={userId}
            viewMode={viewMode}
            query={query}
            onDuplicate={onDuplicate}
            onDelete={setPendingDelete}
          />
          <DocumentSection
            title={t("home.personal")}
            documents={groups.personal}
            userId={userId}
            viewMode={viewMode}
            query={query}
            onDuplicate={onDuplicate}
            onDelete={setPendingDelete}
          />
          <DocumentSection
            title={t("home.shared")}
            documents={groups.shared}
            userId={userId}
            viewMode={viewMode}
            query={query}
            empty={t("home.emptyShared")}
            onDuplicate={onDuplicate}
            onDelete={setPendingDelete}
          />
        </div>
      ) : null}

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
        <ul className={viewMode === "grid" ? "mt-3 grid gap-px overflow-hidden rounded-xl bg-line sm:grid-cols-2" : "mt-2 divide-y divide-line"}>
          {documents.map((document) => (
            <li key={document.id} className={viewMode === "grid" ? "bg-paper" : ""}>
              <div className="flex items-start gap-3 py-3">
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
