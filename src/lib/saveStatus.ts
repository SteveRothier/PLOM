import type { SaveStatus } from "../types/documents";

const rank: Record<SaveStatus, number> = {
  saved: 0,
  saving: 1,
  offline: 2,
  error: 3,
};

export function combineStatus(left: SaveStatus, right: SaveStatus): SaveStatus {
  return rank[left] >= rank[right] ? left : right;
}
