import type { ReactNode } from "react";

function RibbonIcon({ children }: { children: ReactNode }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" className="w-full h-full" aria-hidden="true">
      {children}
    </svg>
  );
}

export const NewSlideIcon = () => (
  <RibbonIcon><rect x="3" y="5" width="15" height="11" rx="1.5" /><path d="M19 15v6M16 18h6" /></RibbonIcon>
);
export const DuplicateSlideIcon = () => (
  <RibbonIcon><rect x="7" y="7" width="13" height="10" rx="1.5" /><path d="M4 14V6a2 2 0 0 1 2-2h10" /></RibbonIcon>
);
export const DeleteIcon = () => (
  <RibbonIcon><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v6M14 11v6" /></RibbonIcon>
);
export const TextBoxIcon = () => (
  <RibbonIcon><rect x="3" y="4" width="18" height="16" rx="1.5" strokeDasharray="3 2" /><path d="M8 9h8M12 9v7" /></RibbonIcon>
);
export const BlankWordIcon = () => (
  <RibbonIcon><path d="M3 17h7M14 17h7M5 13h3M16 13h3" /><path d="M8 7h8" strokeDasharray="2 2" /></RibbonIcon>
);
export const PictureIcon = () => (
  <RibbonIcon><rect x="3" y="5" width="18" height="14" rx="1.5" /><circle cx="9" cy="10" r="1.6" /><path d="m4 18 5-5 4 4 3-3 4 4" /></RibbonIcon>
);
export const VideoIcon = () => (
  <RibbonIcon><rect x="3" y="6" width="13" height="12" rx="1.5" /><path d="m16 10 5-3v10l-5-3" /></RibbonIcon>
);
export const BibleIcon = () => (
  <RibbonIcon><path d="M5 4h11a2 2 0 0 1 2 2v14H7a2 2 0 0 1-2-2z" /><path d="M5 18a2 2 0 0 1 2-2h11M11 7v6M9 9h4" /></RibbonIcon>
);
export const PreviewIcon = () => (
  <RibbonIcon><circle cx="12" cy="12" r="9" /><path d="m10 8 6 4-6 4z" fill="currentColor" /></RibbonIcon>
);
export const PaneIcon = () => (
  <RibbonIcon><rect x="3" y="4" width="18" height="16" rx="1.5" /><path d="M15 4v16M17 8h2M17 11h2M17 14h2" /></RibbonIcon>
);
export const PainterIcon = () => (
  <RibbonIcon><rect x="4" y="3" width="14" height="6" rx="1" /><path d="M18 6h2v5h-8v3M11 14h2v7h-2z" /></RibbonIcon>
);
export const StarAddIcon = () => (
  <RibbonIcon><path d="m10 3 2 4.5 5 .5-3.8 3.3 1.1 4.9L10 13.8l-4.3 2.4 1.1-4.9L3 8l5-.5z" /><path d="M19 15v6M16 18h6" /></RibbonIcon>
);
export const PresentIcon = () => (
  <RibbonIcon><rect x="3" y="4" width="18" height="12" rx="1.5" /><path d="M12 16v4M8 20h8M10 8l4 2-4 2z" /></RibbonIcon>
);
export const PresentHereIcon = () => (
  <RibbonIcon><rect x="3" y="4" width="18" height="12" rx="1.5" /><path d="M12 16v4M8 20h8" /><circle cx="12" cy="10" r="2.5" /></RibbonIcon>
);
export const ScreenIcon = () => (
  <RibbonIcon><rect x="2" y="4" width="20" height="13" rx="1.5" /><path d="M8 21h8M12 17v4" /></RibbonIcon>
);
export const StageIcon = () => (
  <RibbonIcon><rect x="3" y="5" width="18" height="11" rx="1.5" /><path d="M6 9h7M6 12h4M5 20h14" /></RibbonIcon>
);
export const BackgroundIcon = () => (
  <RibbonIcon><rect x="3" y="4" width="18" height="16" rx="1.5" /><path d="m3 15 6-6 12 9" /></RibbonIcon>
);
export const ApplyAllIcon = () => (
  <RibbonIcon><rect x="3" y="3" width="8" height="6" rx="1" /><rect x="13" y="3" width="8" height="6" rx="1" /><rect x="3" y="15" width="8" height="6" rx="1" /><rect x="13" y="15" width="8" height="6" rx="1" /></RibbonIcon>
);
export const LoopIcon = () => (
  <RibbonIcon><path d="M4 12a7 7 0 0 1 12-5l2 2M20 12a7 7 0 0 1-12 5l-2-2M18 4v5h-5M6 20v-5h5" /></RibbonIcon>
);
export const SoundIcon = () => (
  <RibbonIcon><path d="M4 10v4h4l5 4V6L8 10z" /><path d="M16 9a4 4 0 0 1 0 6M18.5 6.5a8 8 0 0 1 0 11" /></RibbonIcon>
);
export const ScreenOffIcon = () => (
  <RibbonIcon><rect x="2" y="4" width="20" height="13" rx="1.5" fill="currentColor" fillOpacity={0.25} /><path d="M8 21h8M12 17v4" /></RibbonIcon>
);
