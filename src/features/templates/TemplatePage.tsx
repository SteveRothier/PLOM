import { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { useTranslation } from "react-i18next";
import { Banner, Logo, Splash } from "../../components/layout/Chrome";
import { DocumentShell } from "../../components/layout/DocumentShell";
import { Button } from "../../components/ui/Button";
import { Outline } from "../compartments/Outline";
import { CompartmentList } from "../compartments/CompartmentList";
import { useOpenCompartment } from "../compartments/useOpenCompartment";
import { copyTemplate, createDocumentFromTemplate } from "../../services/templates";
import type { SaveStatus } from "../../types/documents";
import { useTemplateEditor } from "./useTemplateEditor";

export function TemplatePage() {
  const { t } = useTranslation();
  const { templateId = "" } = useParams();
  const navigate = useNavigate();
  const editor = useTemplateEditor(templateId);
  const opened = useOpenCompartment(editor.focusId, templateId, editor.editable);
  const seededFor = useRef<string | null>(null);

  useEffect(() => {
    if (!editor.editable || !editor.ready || editor.items.length > 0) return;
    if (seededFor.current === templateId) return;
    seededFor.current = templateId;
    editor.add("section", null, 0, {
      name: t("compartments.defaultName"),
      description: t("compartments.defaultDescription"),
    });
  }, [templateId, editor.editable, editor.ready, editor.items.length, editor.add, t]);
  const [error, setError] = useState("");
  const [working, setWorking] = useState(false);

  useEffect(() => {
    setWorking(false);
    setError("");
  }, [templateId]);

  useEffect(() => {
    if (!editor.template) {
      window.document.title = "PLOM";
      return;
    }
    window.document.title = `${editor.title.trim() || t("documents.untitled")} — PLOM`;
    return () => {
      window.document.title = "PLOM";
    };
  }, [editor.template, editor.title, t]);

  async function useTemplate() {
    if (!editor.template || working) return;
    setWorking(true);
    setError("");
    try {
      const document = await createDocumentFromTemplate(editor.template);
      void navigate(`/d/${document.id}`);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : t("templates.saveError"));
      setWorking(false);
    }
  }

  async function personalize() {
    if (!editor.template || working) return;
    setWorking(true);
    setError("");
    try {
      const copy = await copyTemplate(editor.template);
      void navigate(`/m/${copy.id}`);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : t("templates.saveError"));
      setWorking(false);
    }
  }

  if (!editor.ready) return <Splash label={t("app.loading")} />;

  if (editor.missing || !editor.template) {
    return (
      <main className="mx-auto flex min-h-svh max-w-lg flex-col justify-center px-6">
        <h1 className="font-reading text-3xl">{t("templates.missing")}</h1>
        {editor.error ? (
          <div className="mt-4">
            <Banner>{editor.error}</Banner>
          </div>
        ) : null}
        <Link to="/" className="mt-6 text-sm text-accent no-underline">
          {t("documents.backHome")}
        </Link>
      </main>
    );
  }

  return (
    <DocumentShell
      bar={
        <div className="flex items-center gap-3 border-b border-line/80 px-3 py-2">
          <Logo compact />
          <div className="group/title min-w-0 flex-1">
            <input
              value={editor.title}
              readOnly={!editor.editable}
              aria-label={t("documents.untitled")}
              placeholder={t("documents.untitled")}
              onChange={(event) => editor.setTitle(event.target.value)}
              className="w-full bg-transparent font-reading text-xl text-ink outline-none placeholder:text-muted/70 read-only:cursor-default"
            />
            <input
              value={editor.description}
              readOnly={!editor.editable}
              aria-label={t("templates.description")}
              placeholder={t("templates.description")}
              onChange={(event) => editor.setDescription(event.target.value)}
              className="mt-0.5 w-full bg-transparent text-sm text-muted outline-none placeholder:text-muted/50 read-only:cursor-default"
            />
          </div>
          {editor.editable ? (
            <TemplateSave status={editor.status} onRetry={editor.retry} />
          ) : (
            <span className="text-xs text-muted">{t("templates.builtIn")}</span>
          )}
          <div className="flex items-center gap-2">
            {editor.template.builtIn ? (
              <Button variant="quiet" onClick={() => void personalize()} disabled={working}>
                {t("templates.personalize")}
              </Button>
            ) : null}
            <Button onClick={() => void useTemplate()} disabled={working}>
              {t("templates.use")}
            </Button>
          </div>
        </div>
      }
      plan={
        <Outline
          items={editor.items}
          editable={editor.editable}
          onOpen={(id) => {
            if (editor.editable) opened.open(id);
            else document.getElementById(`compartment-${id}`)?.scrollIntoView({ behavior: "smooth", block: "start" });
          }}
          onPlace={(id, parentId, index) => editor.place(id, parentId, index)}
          onToggle={(id, collapsed) => editor.setCollapsed(id, collapsed)}
        />
      }
    >
      {error || editor.error ? (
        <div className="mb-6">
          <Banner>{error || editor.error}</Banner>
        </div>
      ) : null}
      <p className="mb-2 text-xs tracking-[0.14em] text-muted uppercase">{t("templates.kind." + editor.template.kind)}</p>
      <CompartmentList
        items={editor.items}
        editable={editor.editable}
        openId={opened.openId}
        onOpen={opened.setOpenId}
        onClose={opened.close}
        focusId={editor.focusId}
        onFocusHandled={editor.clearFocus}
        templates={[]}
        onPatch={editor.patch}
        onAdd={editor.add}
        onPlace={editor.place}
        onRemove={editor.remove}
        onDuplicate={editor.duplicate}
        onTransform={editor.transform}
        onToggle={editor.setCollapsed}
      />
    </DocumentShell>
  );
}

function TemplateSave({ status, onRetry }: { status: SaveStatus; onRetry: () => void }) {
  const { t } = useTranslation();
  return (
    <span className={`flex items-center gap-2 text-xs ${status === "error" ? "text-danger" : "text-muted"}`} role="status">
      {t(`save.${status}`)}
      {status === "error" ? (
        <Button variant="quiet" className="px-2 py-1" onClick={onRetry}>
          {t("save.retry")}
        </Button>
      ) : null}
    </span>
  );
}
