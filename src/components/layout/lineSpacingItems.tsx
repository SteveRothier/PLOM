import type { Editor } from "@tiptap/react";
import type { TFunction } from "i18next";
import { applyLineHeight, applyParagraphSpace } from "../../editor/commands";
import { lineHeights, paragraphSpace } from "../../editor/palette";
import type { MenuItem } from "../ui/Menu";

type Marks = {
  lineHeight: string | null;
  spaceBefore: string | null;
  spaceAfter: string | null;
} | null;

export function lineSpacingItems(t: TFunction, editor: Editor | null, marks: Marks): MenuItem[] {
  return [
    ...lineHeights.map((value) => ({
      id: `line-${value}`,
      label: value.replace(".", ","),
      checked: marks?.lineHeight === value,
      onSelect: () => editor && applyLineHeight(editor, value),
    })),
    { id: "sep-space", separator: true },
    {
      id: "space-before",
      label: marks?.spaceBefore ? t("chrome.spaceBeforeRemove") : t("chrome.spaceBeforeAdd"),
      onSelect: () => editor && applyParagraphSpace(editor, "before", marks?.spaceBefore ? null : paragraphSpace),
    },
    {
      id: "space-after",
      label: marks?.spaceAfter ? t("chrome.spaceAfterRemove") : t("chrome.spaceAfterAdd"),
      onSelect: () => editor && applyParagraphSpace(editor, "after", marks?.spaceAfter ? null : paragraphSpace),
    },
  ];
}

export function LineSpacingIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 18 18" fill="none" aria-hidden>
      <path d="M2.5 4.25h8.5M2.5 9h8.5M2.5 13.75h8.5" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
      <path d="M14.2 3.2v11.6" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
      <path d="M12.4 5.1 14.2 3.2l1.8 1.9M12.4 12.9l1.8 1.9 1.8-1.9" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
