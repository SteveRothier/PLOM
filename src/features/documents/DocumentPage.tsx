import { useEffect, useRef, useState } from "react";
import { useLocation, useNavigate, useParams } from "react-router";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { Banner, Splash } from "../../components/layout/Chrome";
import { DocumentShell } from "../../components/layout/DocumentShell";
import { Button } from "../../components/ui/Button";
import { Dialog } from "../../components/ui/Dialog";
import { Menu } from "../../components/ui/Menu";
import { CompartmentList } from "../compartments/CompartmentList";
import { useOpenCompartment } from "../compartments/useOpenCompartment";
import { Outline } from "../compartments/Outline";
import { useCompartments } from "../compartments/useCompartments";
import { canDeleteDocument, canDuplicateDocument, canEditMetadata } from "../../lib/documents";
import { combineStatus } from "../../lib/saveStatus";
import { snapshotSubtree, templateNodesFromCompartments } from "../../lib/templates";
import { duplicateDocument, getDocument, softDeleteDocument } from "../../services/documents";
import { createTemplate, listTemplates } from "../../services/templates";
import type { TemplateRecord } from "../../types/templates";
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
  const [notice, setNotice] = useState("");
  const [templates, setTemplates] = useState<TemplateRecord[]>([]);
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

  useEffect(() => {
    void listTemplates()
      .then((found) => setTemplates(found.filter((template) => template.kind === "compartment")))
      .catch(() => undefined);
  }, []);

  const editable = record ? canEditMetadata(record.role) : false;
  const autosave = useAutosave(record, editable);
  const compartments = useCompartments(documentId, editable);
  const opened = useOpenCompartment(compartments.focusId, documentId, editable);
  const seededFor = useRef<string | null>(null);

  useEffect(() => {
    if (!editable || !compartments.ready || compartments.items.length > 0) return;
    if (seededFor.current === documentId) return;
    seededFor.current = documentId;
    void compartments.add("section", null, 0, {
      name: t("compartments.defaultName"),
      description: t("compartments.defaultDescription"),
    });
  }, [documentId, editable, compartments.ready, compartments.items.length, compartments.add, t]);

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

  async function saveDocumentTemplate() {
    if (!record) return;
    setError("");
    try {
      await createTemplate({
        kind: "document",
        title: autosave.title,
        description: autosave.description,
        body: templateNodesFromCompartments(compartments.items),
      });
      setNotice(t("templates.saved"));
    } catch (caught) {
      setNotice("");
      setError(caught instanceof Error ? caught.message : t("templates.saveError"));
    }
  }

  async function saveCompartmentTemplate(id: string) {
    const source = compartments.items.find((item) => item.id === id);
    setError("");
    try {
      await createTemplate({
        kind: "compartment",
        title: source?.title.trim() || t("templates.savedCompartment"),
        description: "",
        body: snapshotSubtree(compartments.items, id),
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
        description={{
          value: autosave.description,
          onChange: autosave.setDescription,
          label: t("documents.description"),
          placeholder: t("documents.description"),
        }}
        status={
          editable ? (
            <SaveState
              status={combineStatus(autosave.status, compartments.status)}
              onRetry={() => {
                autosave.retry();
                compartments.retry();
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
        plan={
          <Outline
            items={compartments.items}
            editable={editable}
            onOpen={(id) => {
              if (editable) opened.open(id);
              else document.getElementById(`compartment-${id}`)?.scrollIntoView({ behavior: "smooth", block: "start" });
            }}
            onPlace={(id, parentId, index) => void compartments.place(id, parentId, index)}
            onToggle={(id, collapsed) => void compartments.setCollapsed(id, collapsed)}
          />
        }
      >
        {error || compartments.error ? (
          <div className="mb-6">
            <Banner>{error || compartments.error}</Banner>
          </div>
        ) : null}
        {notice ? <p className="mb-6 text-sm text-muted">{notice}</p> : null}
        <CompartmentList
          items={compartments.items}
          editable={editable}
          openId={opened.openId}
          onOpen={opened.setOpenId}
          onClose={opened.close}
          focusId={compartments.focusId}
          onFocusHandled={compartments.clearFocus}
          templates={templates.map((template) => ({ id: template.id, title: template.title }))}
          onPatch={compartments.patch}
          onInsertTemplate={(templateId, parentId, index) => {
            const template = templates.find((item) => item.id === templateId);
            if (!template) return;
            void compartments.insertTree(template.body, parentId, index);
          }}
          onSaveTemplate={(id) => void saveCompartmentTemplate(id)}
          onAdd={(type, parentId, index, labels) => void compartments.add(type, parentId, index, labels)}
          onPlace={(id, parentId, index) => void compartments.place(id, parentId, index)}
          onRemove={(id, mode) => void compartments.remove(id, mode)}
          onDuplicate={(id) => void compartments.duplicate(id)}
          onTransform={(id) => void compartments.transform(id)}
          onToggle={(id, collapsed) => void compartments.setCollapsed(id, collapsed)}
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
