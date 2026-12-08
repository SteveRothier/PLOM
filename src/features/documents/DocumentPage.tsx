import { useEffect, useRef, useState } from "react";
import { useLocation, useNavigate, useParams } from "react-router";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { Banner, Splash } from "../../components/layout/Chrome";
import { DocumentShell } from "../../components/layout/DocumentShell";
import { Button } from "../../components/ui/Button";
import { Dialog } from "../../components/ui/Dialog";
import { Menu } from "../../components/ui/Menu";
import { canDeleteDocument, canDuplicateDocument, canEditMetadata } from "../../lib/documents";
import { duplicateDocument, getDocument, softDeleteDocument } from "../../services/documents";
import type { DocumentRecord, SaveStatus } from "../../types/documents";
import { useAutosave } from "./useAutosave";

export function DocumentPage() {
  const { t } = useTranslation();
  const { documentId = "" } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const titleRef = useRef<HTMLInputElement>(null);
  const [record, setRecord] = useState<DocumentRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [missing, setMissing] = useState(false);
  const [error, setError] = useState("");
  const [confirming, setConfirming] = useState(false);
  const focusTitle = Boolean((location.state as { focusTitle?: boolean } | null)?.focusTitle);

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

  const editable = record ? canEditMetadata(record.role) : false;
  const autosave = useAutosave(record, editable);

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

  async function onDuplicate() {
    if (!record) return;
    setError("");
    try {
      const copy = await duplicateDocument({
        title: autosave.title,
        description: autosave.description,
      });
      void navigate(`/d/${copy.id}`, { state: { focusTitle: true } });
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : t("home.loadError"));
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
    <>
      <DocumentShell
        title={autosave.title}
        onTitleChange={autosave.setTitle}
        titleRef={titleRef}
        readOnly={!editable}
        status={
          editable ? (
            <SaveState status={autosave.status} onRetry={autosave.retry} />
          ) : (
            <span className="text-xs text-muted">{t("documents.readOnly")}</span>
          )
        }
        menu={
          <Menu
            label={t("documents.actions")}
            items={[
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
      >
        {error ? (
          <div className="mb-6">
            <Banner>{error}</Banner>
          </div>
        ) : null}
        <textarea
          value={autosave.description}
          readOnly={!editable}
          aria-label={t("documents.description")}
          placeholder={t("documents.description")}
          onChange={(event) => autosave.setDescription(event.target.value)}
          className="min-h-40 w-full resize-y bg-transparent text-base leading-relaxed text-ink outline-none placeholder:text-muted/70 read-only:cursor-default"
        />
      </DocumentShell>
      <Dialog
        open={confirming}
        title={t("documents.confirmTitle")}
        description={t("documents.confirmBody")}
        confirmLabel={t("documents.delete")}
        cancelLabel={t("documents.cancel")}
        onClose={() => setConfirming(false)}
        onConfirm={() => void onDelete()}
      />
    </>
  );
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
