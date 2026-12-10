import Image from "@tiptap/extension-image";
import { NodeViewWrapper, ReactNodeViewRenderer, type NodeViewProps } from "@tiptap/react";
import { useTranslation } from "react-i18next";
import { safeHttpUrl } from "../lib/httpUrl";
import { allowedAlignment, allowedImageWidth } from "./palette";

function ImageView({ node, updateAttributes, selected, editor }: NodeViewProps) {
  const { t } = useTranslation();
  const src = safeHttpUrl(typeof node.attrs.src === "string" ? node.attrs.src : undefined);
  const width = allowedImageWidth(node.attrs.width) ?? "100%";
  const align = allowedAlignment(node.attrs.align);
  const caption = typeof node.attrs.caption === "string" ? node.attrs.caption : "";
  if (!src) return null;
  return (
    <NodeViewWrapper style={{ textAlign: align && align !== "justify" ? align : undefined }} data-figure="">
      <img src={src} alt={typeof node.attrs.alt === "string" ? node.attrs.alt : ""} className="inline-block h-auto max-w-full" style={{ width }} />
      {editor.isEditable && selected ? (
        <input
          value={caption}
          placeholder={t("chrome.caption")}
          className="mt-1 w-full bg-transparent text-center text-sm text-muted outline-none"
          onMouseDown={(event) => event.stopPropagation()}
          onChange={(event) => updateAttributes({ caption: event.target.value })}
        />
      ) : caption ? (
        <p className="mt-1 text-center text-sm text-muted">{caption}</p>
      ) : null}
    </NodeViewWrapper>
  );
}

export const FigureImage = Image.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      width: {
        default: null,
        parseHTML: (element) => element.getAttribute("data-width"),
        renderHTML: (attributes) => (attributes.width ? { "data-width": attributes.width } : {}),
      },
      align: {
        default: null,
        parseHTML: (element) => element.getAttribute("data-align"),
        renderHTML: (attributes) => (attributes.align ? { "data-align": attributes.align } : {}),
      },
      caption: {
        default: "",
        parseHTML: (element) => element.getAttribute("data-caption") ?? "",
        renderHTML: (attributes) => (attributes.caption ? { "data-caption": attributes.caption } : {}),
      },
    };
  },
  addNodeView() {
    return ReactNodeViewRenderer(ImageView);
  },
}).configure({ allowBase64: false });
