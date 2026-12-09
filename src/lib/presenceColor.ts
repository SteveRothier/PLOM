const palette = ["#234237", "#8d3b32", "#6d5a3a", "#3d5270", "#5c3d55", "#3f5c4a"];

export function presenceColor(id: string) {
  let hash = 0;
  for (const char of id) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return palette[hash % palette.length] ?? palette[0];
}
