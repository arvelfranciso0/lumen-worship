import type { SlideTextBox } from "../data";

type Rect = { x: number; y: number; w: number; h: number };

let groupCounter = 0;

function withoutGroup(box: SlideTextBox): SlideTextBox {
  const copy = { ...box };
  delete copy.groupId;
  return copy;
}

export function createGroupId(): string {
  groupCounter += 1;
  return "group-" + Date.now().toString(36) + groupCounter.toString(36);
}

// The rectangle around every given box.
export function boundsOf(boxes: Rect[]): Rect {
  const left = Math.min(...boxes.map((box) => box.x));
  const top = Math.min(...boxes.map((box) => box.y));
  const right = Math.max(...boxes.map((box) => box.x + box.w));
  const bottom = Math.max(...boxes.map((box) => box.y + box.h));
  return { x: left, y: top, w: right - left, h: bottom - top };
}

// Group ids shared by two or more boxes; a group left with one box counts as no group.
function liveGroupIds(boxes: SlideTextBox[]): Set<string> {
  const counts = new Map<string, number>();
  for (const box of boxes) if (box.groupId) counts.set(box.groupId, (counts.get(box.groupId) ?? 0) + 1);
  return new Set([...counts].filter(([, count]) => count > 1).map(([groupId]) => groupId));
}

// The box's group, or null when it isn't in one.
export function groupIdOf(boxes: SlideTextBox[], boxId: string): string | null {
  const groupId = boxes.find((box) => box.id === boxId)?.groupId;
  return groupId && liveGroupIds(boxes).has(groupId) ? groupId : null;
}

// Every box in the given box's group, or just that box.
export function groupMemberIds(boxes: SlideTextBox[], boxId: string): string[] {
  const groupId = groupIdOf(boxes, boxId);
  return groupId ? boxes.filter((box) => box.groupId === groupId).map((box) => box.id) : [boxId];
}

// The given boxes with the rest of each group they belong to, in slide order.
export function withWholeGroups(boxes: SlideTextBox[], boxIds: string[]): string[] {
  const groups = new Set(boxIds.map((boxId) => groupIdOf(boxes, boxId)).filter(Boolean));
  return boxes.filter((box) => boxIds.includes(box.id) || (box.groupId && groups.has(box.groupId))).map((box) => box.id);
}

// The one group that is selected whole, or null.
export function selectedGroupId(boxes: SlideTextBox[], boxIds: string[]): string | null {
  if (boxIds.length < 2) return null;
  const groupId = groupIdOf(boxes, boxIds[0]);
  if (!groupId) return null;
  const members = groupMemberIds(boxes, boxIds[0]);
  return members.length === boxIds.length && members.every((memberId) => boxIds.includes(memberId)) ? groupId : null;
}

// Group needs two or more objects that aren't already one group.
export function canGroup(boxes: SlideTextBox[], boxIds: string[]): boolean {
  const whole = withWholeGroups(boxes, boxIds);
  return whole.length > 1 && !selectedGroupId(boxes, whole);
}

export function canUngroup(boxes: SlideTextBox[], boxIds: string[]): boolean {
  return boxIds.some((boxId) => groupIdOf(boxes, boxId));
}

// Puts the boxes (and the rest of their groups) in one new group, stacked together where the topmost of them was.
export function groupBoxes(boxes: SlideTextBox[], boxIds: string[]): { boxes: SlideTextBox[]; memberIds: string[] } {
  const memberIds = withWholeGroups(boxes, boxIds);
  if (memberIds.length < 2) return { boxes, memberIds };
  const groupId = createGroupId();
  const members = boxes.filter((box) => memberIds.includes(box.id)).map((box) => ({ ...box, groupId }));
  const topIndex = Math.max(...memberIds.map((memberId) => boxes.findIndex((box) => box.id === memberId)));
  const before = boxes.slice(0, topIndex + 1).filter((box) => !memberIds.includes(box.id));
  const after = boxes.slice(topIndex + 1);
  return { boxes: [...before, ...members, ...after], memberIds };
}

// Takes the given boxes' groups apart, returning the boxes that were in them.
export function ungroupBoxes(boxes: SlideTextBox[], boxIds: string[]): { boxes: SlideTextBox[]; memberIds: string[] } {
  const groups = new Set(boxIds.map((boxId) => groupIdOf(boxes, boxId)).filter(Boolean));
  const memberIds = boxes.filter((box) => box.groupId && groups.has(box.groupId)).map((box) => box.id);
  return {
    boxes: boxes.map((box) => (memberIds.includes(box.id) ? withoutGroup(box) : box)),
    memberIds,
  };
}

// Drops group ids no other box shares, as after deleting the rest of a group.
export function withoutLoneGroups(boxes: SlideTextBox[]): SlideTextBox[] {
  const live = liveGroupIds(boxes);
  if (boxes.every((box) => !box.groupId || live.has(box.groupId))) return boxes;
  return boxes.map((box) => (!box.groupId || live.has(box.groupId) ? box : withoutGroup(box)));
}

// Copies get groups of their own, so a pasted group never joins the one it was copied from.
export function withNewGroupIds(copies: SlideTextBox[]): SlideTextBox[] {
  const renamed = new Map<string, string>();
  return withoutLoneGroups(copies.map((box) => {
    if (!box.groupId) return box;
    if (!renamed.has(box.groupId)) renamed.set(box.groupId, createGroupId());
    return { ...box, groupId: renamed.get(box.groupId) };
  }));
}

const round2 = (value: number) => Math.round(value * 100) / 100;

// Stretches a group's boxes from the rectangle they filled to a new one, keeping where each sits inside it.
export function scaleIntoBounds<TBox extends Rect>(box: TBox, from: Rect, to: Rect): TBox {
  const scaleX = from.w > 0 ? to.w / from.w : 1;
  const scaleY = from.h > 0 ? to.h / from.h : 1;
  return {
    ...box,
    x: round2(to.x + (box.x - from.x) * scaleX), y: round2(to.y + (box.y - from.y) * scaleY),
    w: round2(box.w * scaleX), h: round2(box.h * scaleY),
  };
}
