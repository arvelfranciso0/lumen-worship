import { cx } from "../cx";

// The red Live tag on whatever is on screen while presenting.
export function LiveBadge({ className }: { className?: string }) {
  return (
    <span className={cx("flex-none px-1.5 rounded-1 bg-danger text-white text-[9.5px] font-bold uppercase tracking-[.06em] leading-4", className)}>
      Live
    </span>
  );
}
