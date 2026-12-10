export const textStyles = [
  { id: "p", level: null, labelKey: "chrome.paragraph", size: "16px", weight: 400 },
  { id: "h2", level: 2, labelKey: "compartments.heading", size: "1.35rem", weight: 400 },
  { id: "h3", level: 3, labelKey: "compartments.subheading", size: "1.15rem", weight: 400 },
  { id: "h1", level: 1, labelKey: "chrome.heading1", size: "1.6rem", weight: 400 },
  { id: "h4", level: 4, labelKey: "chrome.heading2", size: "1.1rem", weight: 400 },
  { id: "h5", level: 5, labelKey: "chrome.heading3", size: "1rem", weight: 600 },
] as const;

export type TextStyleChoice = (typeof textStyles)[number];
