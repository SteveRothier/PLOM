import type { ReactNode, Ref } from "react";
import { ArrowLeft, History, MessageSquare, PanelLeft, Share2, Sparkles } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { useUiStore } from "../../stores/uiStore";
import { Button } from "../ui/Button";
import { Logo } from "./Chrome";

type Props = {
  title: string;
  onTitleChange: (value: string) => void;
  titleRef?: Ref<HTMLInputElement>;
  readOnly: boolean;
  status: ReactNode;
  presence?: ReactNode;
  menu: ReactNode;
  canShare: boolean;
  onShare: () => void;
};

export function DocumentBar({
  title,
  onTitleChange,
  titleRef,
  readOnly,
  status,
  presence,
  menu,
  canShare,
  onShare,
}: Props) {
  const { t } = useTranslation();
  const reading = useUiStore((state) => state.reading);
  const setReading = useUiStore((state) => state.setReading);
  const togglePlan = useUiStore((state) => state.togglePlan);
  const openSide = useUiStore((state) => state.openSide);

  return (
    <header className="flex items-center gap-1 overflow-x-auto border-b border-line/80 px-2 py-1.5 md:px-3">
      <button
        type="button"
        className="rounded-full p-2 text-muted hover:bg-ink/5 hover:text-ink"
        aria-label={t("nav.toggle")}
        onClick={togglePlan}
      >
        <PanelLeft size={18} aria-hidden />
      </button>
      <Logo compact />
      <Link
        to="/"
        className="rounded-full p-2 text-muted hover:bg-ink/5 hover:text-ink"
        aria-label={t("chrome.back")}
      >
        <ArrowLeft size={18} aria-hidden />
      </Link>
      <input
        ref={titleRef}
        value={title}
        readOnly={readOnly}
        aria-label={t("documents.untitled")}
        placeholder={t("documents.untitled")}
        onChange={(event) => onTitleChange(event.target.value)}
        className="min-w-32 flex-1 bg-transparent font-reading text-lg text-ink outline-none placeholder:text-muted/70 read-only:cursor-default"
      />
      {reading ? (
        <Button variant="quiet" className="shrink-0 px-3 py-1" onClick={() => setReading(false)}>
          {t("chrome.readingExit")}
        </Button>
      ) : null}
      <div className="ml-auto flex shrink-0 items-center gap-1">
        <div className="flex items-center gap-2">{status}</div>
        {presence}
        <div className="flex items-center">
          <button
            type="button"
            className="rounded-full p-2 text-muted hover:bg-ink/5 hover:text-ink"
            aria-label={t("chrome.comments")}
            onClick={() => openSide("comments")}
          >
            <MessageSquare size={18} aria-hidden />
          </button>
          <button
            type="button"
            className="rounded-full p-2 text-muted hover:bg-ink/5 hover:text-ink"
            aria-label={t("chrome.history")}
            onClick={() => openSide("history")}
          >
            <History size={18} aria-hidden />
          </button>
          <button
            type="button"
            className="rounded-full p-2 text-muted hover:bg-ink/5 hover:text-ink"
            aria-label={t("chrome.assistant")}
            onClick={() => openSide("assistant")}
          >
            <Sparkles size={18} aria-hidden />
          </button>
        </div>
        <Button className="px-3 py-1" disabled={!canShare} onClick={onShare}>
          <Share2 size={16} aria-hidden />
          <span className="hidden sm:inline">{t("chrome.share")}</span>
        </Button>
        {menu}
      </div>
    </header>
  );
}
