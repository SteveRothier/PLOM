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

export const fonts = [
  { id: "source-serif", label: "Source Serif 4", value: '"Source Serif 4 Variable", Georgia, serif' },
  { id: "instrument", label: "Instrument Sans", value: '"Instrument Sans Variable", "Segoe UI", sans-serif' },
  { id: "arial", label: "Arial", value: "Arial, sans-serif" },
  { id: "calibri", label: "Calibri", value: "Calibri, sans-serif" },
  { id: "cambria", label: "Cambria", value: "Cambria, serif" },
  { id: "georgia", label: "Georgia", value: "Georgia, serif" },
  { id: "times", label: "Times New Roman", value: '"Times New Roman", Times, serif' },
  { id: "garamond", label: "Garamond", value: "Garamond, serif" },
  { id: "palatino", label: "Palatino Linotype", value: '"Palatino Linotype", Palatino, serif' },
  { id: "verdana", label: "Verdana", value: "Verdana, sans-serif" },
  { id: "trebuchet", label: "Trebuchet MS", value: '"Trebuchet MS", sans-serif' },
  { id: "segoe", label: "Segoe UI", value: '"Segoe UI", sans-serif' },
  { id: "tahoma", label: "Tahoma", value: "Tahoma, sans-serif" },
  { id: "courier", label: "Courier New", value: '"Courier New", monospace' },
  { id: "consolas", label: "Consolas", value: "Consolas, monospace" },
  { id: "comic", label: "Comic Sans MS", value: '"Comic Sans MS", cursive' },
  { id: "impact", label: "Impact", value: "Impact, sans-serif" },
] as const;

export const defaultFontId = "source-serif";

export const lineHeights = ["1", "1.15", "1.5", "2", "2.5", "3"] as const;

export const paragraphSpace = "0.75rem";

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
  if (typeof value !== "string") return null;
  const match = /^(\d{1,2})px$/i.exec(value.trim());
  if (!match) return null;
  const size = Number(match[1]);
  if (size < 8 || size > 96) return null;
  return `${size}px`;
}

export function allowedFontFamily(value: unknown) {
  if (typeof value !== "string") return null;
  return fonts.find((font) => font.value === value)?.value ?? null;
}

export function allowedLineHeight(value: unknown) {
  if (typeof value === "number" && Number.isFinite(value)) value = String(value);
  if (typeof value !== "string") return null;
  const text = value.trim().replace(",", ".");
  if (!/^\d(\.\d{1,2})?$/.test(text)) return null;
  const size = Number(text);
  if (size < 1 || size > 3) return null;
  return String(size);
}

export function allowedParagraphSpace(value: unknown) {
  return value === paragraphSpace ? paragraphSpace : null;
}

export function allowedImageWidth(value: unknown) {
  return matchValue(value, imageWidths);
}

function matchValue<T extends string>(value: unknown, allowed: readonly T[]): T | null {
  if (typeof value !== "string") return null;
  return allowed.find((item) => item.toLowerCase() === value.toLowerCase()) ?? null;
}
