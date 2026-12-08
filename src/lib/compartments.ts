import type { CompartmentType } from "../types/compartments";

export type TreeNode = {
  id: string;
  parentId: string | null;
  position: number;
};

export type DropPlace = "before" | "after" | "inside";

export function childrenOf<T extends TreeNode>(items: T[], parentId: string | null) {
  return items
    .filter((item) => item.parentId === parentId)
    .sort((left, right) => left.position - right.position || left.id.localeCompare(right.id));
}

export function descendantIds(items: TreeNode[], id: string) {
  const result: string[] = [];
  const stack = childrenOf(items, id).map((item) => item.id);
  while (stack.length > 0) {
    const current = stack.pop();
    if (!current) continue;
    result.push(current);
    stack.push(...childrenOf(items, current).map((item) => item.id));
  }
  return result;
}

export function hasChildren(items: TreeNode[], id: string) {
  return items.some((item) => item.parentId === id);
}

export function wouldCycle(items: TreeNode[], id: string, parentId: string | null) {
  if (parentId === null) return false;
  if (parentId === id) return true;
  return descendantIds(items, id).includes(parentId);
}

export function nextPosition(items: TreeNode[], parentId: string | null) {
  return items
    .filter((item) => item.parentId === parentId)
    .reduce((max, item) => Math.max(max, item.position), -1) + 1;
}

function withPositions<T extends TreeNode>(items: T[], parentId: string | null, orderedIds: string[]) {
  const position = new Map(orderedIds.map((id, index) => [id, index]));
  return items.map((item) => {
    if (item.parentId !== parentId || !position.has(item.id)) return item;
    const next = position.get(item.id) ?? item.position;
    return item.position === next ? item : { ...item, position: next };
  });
}

export function moveCompartment<T extends TreeNode>(
  items: T[],
  id: string,
  parentId: string | null,
  index: number,
) {
  const current = items.find((item) => item.id === id);
  if (!current) return items;
  if (wouldCycle(items, id, parentId)) return items;

  const oldParent = current.parentId;
  let next = items.map((item) => (item.id === id ? { ...item, parentId } : item));
  const ordered = childrenOf(next, parentId).filter((item) => item.id !== id);
  const clamped = Math.max(0, Math.min(index, ordered.length));
  const ids = [
    ...ordered.slice(0, clamped).map((item) => item.id),
    id,
    ...ordered.slice(clamped).map((item) => item.id),
  ];
  next = withPositions(next, parentId, ids);
  if (oldParent !== parentId) {
    next = withPositions(
      next,
      oldParent,
      childrenOf(next, oldParent).map((item) => item.id),
    );
  }
  return next;
}

export function deleteSubtree<T extends TreeNode>(items: T[], id: string) {
  const current = items.find((item) => item.id === id);
  if (!current) return items;
  const drop = new Set([id, ...descendantIds(items, id)]);
  const remaining = items.filter((item) => !drop.has(item.id));
  return withPositions(
    remaining,
    current.parentId,
    childrenOf(remaining, current.parentId).map((item) => item.id),
  );
}

export function promoteChildren<T extends TreeNode>(items: T[], id: string) {
  const current = items.find((item) => item.id === id);
  if (!current) return items;
  const kids = childrenOf(items, id);
  const peers = childrenOf(items, current.parentId);
  const index = peers.findIndex((item) => item.id === id);
  const ordered = [
    ...peers.slice(0, Math.max(index, 0)).map((item) => item.id),
    ...kids.map((item) => item.id),
    ...peers.slice(index + 1).map((item) => item.id),
  ];
  const next = items
    .filter((item) => item.id !== id)
    .map((item) => (item.parentId === id ? { ...item, parentId: current.parentId } : item));
  return withPositions(next, current.parentId, ordered);
}

export function transformIdeaToSection<T extends { id: string; type: CompartmentType }>(items: T[], id: string) {
  return items.map((item) => (item.id === id && item.type === "idea" ? { ...item, type: "section" as const } : item));
}

export function dropDestination(
  items: TreeNode[],
  dragId: string,
  targetId: string,
  place: DropPlace,
): { parentId: string | null; index: number } | null {
  if (dragId === targetId) return null;
  const target = items.find((item) => item.id === targetId);
  if (!target) return null;
  if (place === "inside") {
    if (wouldCycle(items, dragId, targetId)) return null;
    const count = items.filter((item) => item.parentId === targetId && item.id !== dragId).length;
    return { parentId: targetId, index: count };
  }
  if (wouldCycle(items, dragId, target.parentId)) return null;
  const peers = childrenOf(items, target.parentId).filter((item) => item.id !== dragId);
  const targetIndex = peers.findIndex((item) => item.id === targetId);
  if (targetIndex < 0) return null;
  return {
    parentId: target.parentId,
    index: place === "before" ? targetIndex : targetIndex + 1,
  };
}

export function samePlacement(before: TreeNode[], after: TreeNode[]) {
  if (before.length !== after.length) return false;
  const next = new Map(after.map((item) => [item.id, item]));
  return before.every((item) => {
    const updated = next.get(item.id);
    return updated?.parentId === item.parentId && updated.position === item.position;
  });
}
