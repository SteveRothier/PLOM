export const textColors = [
  { id: "ink", value: "#1c1915" },
  { id: "accent", value: "#234237" },
  { id: "muted", value: "#6d665e" },
  { id: "danger", value: "#8d3b32" },
] as const;

export const highlightColors = [
  { id: "accent", value: "#e4efe8" },
  { id: "danger", value: "#f8ebe8" },
] as const;

export const fontSizes = ["14px", "16px", "18px", "21px", "28px"] as const;

export const lineHeights = ["1.4", "1.7", "2"] as const;

export const imageWidths = ["25%", "50%", "75%", "100%"] as const;

export const textAlignments = ["left", "center", "right", "justify"] as const;

export type TextAlignment = (typeof textAlignments)[number];

export function allowedTextColor(value: unknown) {
  return matchValue(value, textColors.map((color) => color.value));
}

export function allowedHighlight(value: unknown) {
  return matchValue(value, highlightColors.map((color) => color.value));
}

export function allowedAlignment(value: unknown): TextAlignment | null {
  return matchValue(value, textAlignments);
}

export function allowedFontSize(value: unknown) {
  return matchValue(value, fontSizes);
}

export function allowedLineHeight(value: unknown) {
  return matchValue(value, lineHeights);
}

export function allowedImageWidth(value: unknown) {
  return matchValue(value, imageWidths);
}

function matchValue<T extends string>(value: unknown, allowed: readonly T[]): T | null {
  if (typeof value !== "string") return null;
  return allowed.find((item) => item.toLowerCase() === value.toLowerCase()) ?? null;
}
