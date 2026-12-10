export type ProposalKind = "spaces" | "list" | "sentence";

export function cleanSpaces(text: string) {
  return text
    .replace(/[^\S\n]+/g, " ")
    .replace(/ *\n */g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export function firstSentence(text: string) {
  const trimmed = text.trim();
  const match = trimmed.match(/^[\s\S]*?[.!?…](?=\s|$)/);
  return (match?.[0] ?? trimmed).trim();
}

export function listItems(text: string) {
  const lines = text
    .split(/\n+/)
    .map((line) => line.trim().replace(/^[-*•]\s+/, "").replace(/^\d+[.)]\s+/, ""))
    .filter(Boolean);
  if (lines.length > 1) return lines;
  const sentences = (lines[0] ?? "")
    .split(/(?<=[.!?…])\s+/)
    .map((part) => part.trim())
    .filter(Boolean);
  return sentences.length > 1 ? sentences : lines;
}
