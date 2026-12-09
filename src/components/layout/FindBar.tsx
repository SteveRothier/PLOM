import type { Ref } from "react";
import { ChevronDown, ChevronUp, X } from "lucide-react";
import { useTranslation } from "react-i18next";

type Props = {
  query: string;
  replacement: string;
  countLabel: string;
  canReplace: boolean;
  queryRef?: Ref<HTMLInputElement>;
  replaceRef?: Ref<HTMLInputElement>;
  onQuery: (value: string) => void;
  onReplacement: (value: string) => void;
  onPrevious: () => void;
  onNext: () => void;
  onReplace: () => void;
  onReplaceAll: () => void;
  onClose: () => void;
};

export function FindBar({
  query,
  replacement,
  countLabel,
  canReplace,
  queryRef,
  replaceRef,
  onQuery,
  onReplacement,
  onPrevious,
  onNext,
  onReplace,
  onReplaceAll,
  onClose,
}: Props) {
  const { t } = useTranslation();

  return (
    <div className="flex flex-wrap items-center gap-2 border-b border-line/80 px-3 py-2">
      <input
        ref={queryRef}
        value={query}
        aria-label={t("chrome.find")}
        placeholder={t("chrome.findPlaceholder")}
        onChange={(event) => onQuery(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            event.preventDefault();
            if (event.shiftKey) onPrevious();
            else onNext();
          }
          if (event.key === "Escape") onClose();
        }}
        className="w-40 rounded-lg border border-line bg-transparent px-3 py-1.5 text-sm text-ink outline-none"
      />
      <input
        ref={replaceRef}
        value={replacement}
        aria-label={t("chrome.replacePlaceholder")}
        placeholder={t("chrome.replacePlaceholder")}
        onChange={(event) => onReplacement(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            event.preventDefault();
            onReplace();
          }
          if (event.key === "Escape") onClose();
        }}
        className="w-40 rounded-lg border border-line bg-transparent px-3 py-1.5 text-sm text-ink outline-none"
      />
      <p className="min-w-16 text-xs text-muted" role="status" aria-live="polite">
        {countLabel}
      </p>
      <button type="button" className="rounded-full p-1.5 text-muted hover:bg-ink/5 hover:text-ink" aria-label={t("chrome.findPrevious")} onClick={onPrevious}>
        <ChevronUp size={16} aria-hidden />
      </button>
      <button type="button" className="rounded-full p-1.5 text-muted hover:bg-ink/5 hover:text-ink" aria-label={t("chrome.findNext")} onClick={onNext}>
        <ChevronDown size={16} aria-hidden />
      </button>
      <button
        type="button"
        className="rounded-md px-2 py-1 text-sm text-ink hover:bg-ink/5 disabled:opacity-40"
        disabled={!canReplace}
        onClick={onReplace}
      >
        {t("chrome.replaceOne")}
      </button>
      <button
        type="button"
        className="rounded-md px-2 py-1 text-sm text-ink hover:bg-ink/5 disabled:opacity-40"
        disabled={!canReplace}
        onClick={onReplaceAll}
      >
        {t("chrome.replaceAll")}
      </button>
      <button type="button" className="rounded-full p-1.5 text-muted hover:bg-ink/5 hover:text-ink" aria-label={t("chrome.closeFind")} onClick={onClose}>
        <X size={16} aria-hidden />
      </button>
    </div>
  );
}
