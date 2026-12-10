import { Node, mergeAttributes } from "@tiptap/core";
import { NodeViewWrapper, ReactNodeViewRenderer, type NodeViewProps } from "@tiptap/react";
import { useEffect, useState } from "react";
import { fileUrl } from "../services/files";

function FileView({ node }: NodeViewProps) {
  const path = typeof node.attrs.path === "string" ? node.attrs.path : "";
  const name = typeof node.attrs.name === "string" && node.attrs.name ? node.attrs.name : "Fichier";
  const [href, setHref] = useState("");

  useEffect(() => {
    if (!path) return;
    let cancelled = false;
    void fileUrl(path)
      .then((url) => {
        if (!cancelled) setHref(url);
      })
      .catch(() => {
        if (!cancelled) setHref("");
      });
    return () => {
      cancelled = true;
    };
  }, [path]);

  return (
    <NodeViewWrapper>
      <a
        href={href || undefined}
        data-file={path}
        target="_blank"
        rel="noreferrer"
        contentEditable={false}
        className="inline-flex rounded-md border border-line px-3 py-1 text-sm text-accent"
        onMouseDown={(event) => event.stopPropagation()}
      >
        {name}
      </a>
    </NodeViewWrapper>
  );
}

export const fileBlock = Node.create({
  name: "file",
  group: "block",
  atom: true,
  draggable: true,
  addAttributes() {
    return {
      path: { default: "" },
      name: { default: "" },
    };
  },
  parseHTML() {
    return [{ tag: "a[data-file]" }];
  },
  renderHTML({ HTMLAttributes }) {
    return ["a", mergeAttributes(HTMLAttributes, { "data-file": HTMLAttributes.path }), HTMLAttributes.name || "Fichier"];
  },
  addNodeView() {
    return ReactNodeViewRenderer(FileView);
  },
});
