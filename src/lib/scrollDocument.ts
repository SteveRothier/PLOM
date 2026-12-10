export function scrollDocumentTo(node: HTMLElement) {
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const behavior: ScrollBehavior = reduce ? "auto" : "smooth";
  const pane = node.closest(".document-scroll");
  if (!(pane instanceof HTMLElement)) {
    node.scrollIntoView({ behavior, block: "start" });
    return;
  }
  const top = node.getBoundingClientRect().top - pane.getBoundingClientRect().top + pane.scrollTop - 24;
  pane.scrollTo({ top: Math.max(0, top), behavior });
}
