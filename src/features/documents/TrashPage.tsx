import { useEffect, useState } from "react";
import { Link } from "react-router";
import { useTranslation } from "react-i18next";
import { HomeShell } from "../../components/layout/HomeShell";
import { Banner } from "../../components/layout/Chrome";
import { Button } from "../../components/ui/Button";
import { formatUpdated } from "../../lib/dates";
import { canRestoreDocument } from "../../lib/documents";
import { listDocuments, restoreDocument } from "../../services/documents";
import type { DocumentRecord } from "../../types/documents";

export function TrashPage() {
  const { t } = useTranslation();
  const [documents, setDocuments] = useState<DocumentRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    void listDocuments("trash")
      .then((found) => {
        if (!cancelled) setDocuments(found);
      })
      .catch((caught: unknown) => {
        if (!cancelled) setError(caught instanceof Error ? caught.message : t("home.loadError"));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [t]);

  async function onRestore(document: DocumentRecord) {
    setError("");
    try {
      await restoreDocument(document.id);
      setDocuments((current) => current.filter((item) => item.id !== document.id));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : t("home.loadError"));
    }
  }

  return (
    <HomeShell>
      <div className="mb-8 flex items-end justify-between gap-4">
        <h1 className="font-reading text-4xl">{t("documents.trashTitle")}</h1>
        <Link to="/" className="text-sm text-muted no-underline hover:text-ink">
          {t("documents.backHome")}
        </Link>
      </div>
      {error ? (
        <div className="mb-6">
          <Banner>{error}</Banner>
        </div>
      ) : null}
      {loading ? <p className="text-sm text-muted">{t("app.loading")}</p> : null}
      {!loading && documents.length === 0 ? <p className="text-sm text-muted">{t("documents.trashEmpty")}</p> : null}
      <ul className="divide-y divide-line">
        {documents.map((document) => (
          <li key={document.id} className="flex items-center gap-4 py-3">
            <div className="min-w-0 flex-1">
              <p className="truncate font-reading text-xl">{document.title.trim() || t("documents.untitled")}</p>
              <p className="mt-1 text-sm text-muted">
                {t("documents.deletedOn", { date: formatUpdated(document.deleted_at ?? document.updated_at) })}
              </p>
            </div>
            {canRestoreDocument(document.role) ? (
              <Button variant="quiet" onClick={() => void onRestore(document)}>
                {t("documents.restore")}
              </Button>
            ) : null}
          </li>
        ))}
      </ul>
    </HomeShell>
  );
}
