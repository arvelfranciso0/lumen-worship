import type { LookOption } from "../data";

// The same darkened copy for the same background and amount, so memoized slide pictures keep their props.
const dimmedLooks = new WeakMap<LookOption, Map<number, LookOption>>();

// A background with a slide's own darkening; a slide without one keeps the background's.
export function withSlideDim(look: LookOption, dim: number | undefined): LookOption {
  if (dim === undefined || dim === (look.dim ?? 0)) return look;
  let copies = dimmedLooks.get(look);
  if (!copies) dimmedLooks.set(look, (copies = new Map()));
  let copy = copies.get(dim);
  if (!copy) copies.set(dim, (copy = { ...look, dim }));
  return copy;
}

// What a slide shows behind it: its own background or the fallback, darkened as the slide says.
export function slideBackgroundOf(
  slide: { lookId?: string; backgroundDim?: number } | null | undefined, allLooks: LookOption[], fallback: LookOption,
): LookOption {
  const own = slide?.lookId ? allLooks.find((lookOption) => lookOption.id === slide.lookId) : undefined;
  return withSlideDim(own ?? fallback, slide?.backgroundDim);
}
