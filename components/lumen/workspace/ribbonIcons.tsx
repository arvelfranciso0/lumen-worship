import type { ReactNode } from "react";

function RibbonIcon({ children }: { children: ReactNode }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" className="w-full h-full" aria-hidden="true">
      {children}
    </svg>
  );
}

export const SaveTemplateIcon = () => (
  <RibbonIcon><rect x="3" y="4" width="14" height="10" rx="1.5" /><path d="M7 18h6M19 13v8M15 17h8" /></RibbonIcon>
);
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
export const AddToLineupIcon = () => (
  <RibbonIcon><path d="M4 6h11M4 11h11M4 16h7M18 13v8M14 17h8" /></RibbonIcon>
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
export const ThemeIcon = () => (
  <RibbonIcon><rect x="3" y="4" width="18" height="16" rx="1.5" /><path d="M7 15.5 9.5 9l2.5 6.5M8 13.5h3M14 15.5h3" /></RibbonIcon>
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
export const TableIcon = () => (
  <RibbonIcon><rect x="3" y="4" width="18" height="16" rx="1.5" /><path d="M3 9h18M3 14.5h18M9 4v16M15 4v16" /></RibbonIcon>
);
export const ArrangeIcon = () => (
  <RibbonIcon><rect x="3" y="3" width="11" height="11" rx="1" /><rect x="10" y="10" width="11" height="11" rx="1" fill="currentColor" fillOpacity={0.25} /></RibbonIcon>
);
export const QuickStylesIcon = () => (
  <RibbonIcon><rect x="3" y="5" width="18" height="14" rx="2" fill="currentColor" fillOpacity={0.2} /><path d="M7 15l2.5-6 2.5 6M8 13h3M14 10.5h3M14 13.5h3" /></RibbonIcon>
);
export const ShapeFillIcon = () => (
  <RibbonIcon><path d="m5 12 7-7 7 7-7 7z" /><path d="M19 14s2 2.2 2 3.5a2 2 0 0 1-4 0c0-1.3 2-3.5 2-3.5z" /></RibbonIcon>
);
export const ShapeOutlineIcon = () => (
  <RibbonIcon><path d="M4 20 15 9l3 3L7 23" /><path d="m15 9 2-2a2.1 2.1 0 0 1 3 3l-2 2" /></RibbonIcon>
);
export const ShapeEffectsIcon = () => (
  <RibbonIcon><rect x="4" y="4" width="12" height="12" rx="1.5" /><path d="M18 8v10a2 2 0 0 1-2 2H8" strokeOpacity={0.5} /></RibbonIcon>
);
export const InsertAboveIcon = () => (
  <RibbonIcon><rect x="3" y="11" width="18" height="10" rx="1" /><path d="M3 16h18M9 11v10M15 11v10M12 3v6M9 6h6" /></RibbonIcon>
);
export const InsertBelowIcon = () => (
  <RibbonIcon><rect x="3" y="3" width="18" height="10" rx="1" /><path d="M3 8h18M9 3v10M15 3v10M12 15v6M9 18h6" /></RibbonIcon>
);
export const InsertLeftIcon = () => (
  <RibbonIcon><rect x="11" y="3" width="10" height="18" rx="1" /><path d="M16 3v18M11 9h10M11 15h10M3 12h6M6 9v6" /></RibbonIcon>
);
export const InsertRightIcon = () => (
  <RibbonIcon><rect x="3" y="3" width="10" height="18" rx="1" /><path d="M8 3v18M3 9h10M3 15h10M15 12h6M18 9v6" /></RibbonIcon>
);
export const DistributeRowsIcon = () => (
  <RibbonIcon><rect x="4" y="3" width="16" height="18" rx="1" /><path d="M4 9h16M4 15h16" /></RibbonIcon>
);
export const DistributeColumnsIcon = () => (
  <RibbonIcon><rect x="3" y="4" width="18" height="16" rx="1" /><path d="M9 4v16M15 4v16" /></RibbonIcon>
);
export const EraserIcon = () => (
  <RibbonIcon><path d="m4 15 9-9 6 6-7 7H7z" /><path d="m8.5 10.5 6 6M10 19h10" /></RibbonIcon>
);
export const MergeCellsIcon = () => (
  <RibbonIcon><rect x="3" y="5" width="18" height="14" rx="1" /><path d="M7 12h10M9 10l-2 2 2 2M15 10l2 2-2 2" /></RibbonIcon>
);
export const SplitCellsIcon = () => (
  <RibbonIcon><rect x="3" y="5" width="18" height="14" rx="1" /><path d="M12 5v14M5 12h4M19 12h-4M7 10l-2 2 2 2M17 10l2 2-2 2" /></RibbonIcon>
);
export const DrawTableIcon = () => (
  <RibbonIcon><rect x="3" y="3" width="13" height="13" rx="1" /><path d="M3 9.5h13M9.5 3v13" /><path d="m14 21 7-7-2-2-7 7-1 3z" /></RibbonIcon>
);
export const GrowFontIcon = () => (
  <RibbonIcon><path d="M3 19l5-13 5 13M5 14h6" /><path d="M16 9l3-3 3 3M19 6v8" /></RibbonIcon>
);
export const ShrinkFontIcon = () => (
  <RibbonIcon><path d="M3 19l4.5-11L12 19M4.8 15h5.4" /><path d="M16 11l3 3 3-3M19 14V6" /></RibbonIcon>
);
export const ClearFormattingIcon = () => (
  <RibbonIcon><path d="M4 19l5-13 3.2 8.3M6 14h5" /><path d="M14 20l6-6M15 15l4 4" /></RibbonIcon>
);
export const BulletsIcon = () => (
  <RibbonIcon><circle cx="4.5" cy="7" r="1.2" fill="currentColor" /><circle cx="4.5" cy="12" r="1.2" fill="currentColor" /><circle cx="4.5" cy="17" r="1.2" fill="currentColor" /><path d="M9 7h11M9 12h11M9 17h11" /></RibbonIcon>
);
export const NumberingIcon = () => (
  <RibbonIcon><path d="M3.5 5.5L5 4.5v4.5M3 14.2c.4-.9 2.6-.9 2.6.5 0 1.2-2.6 1.7-2.6 3.3h2.8" strokeWidth={1.3} /><path d="M9 7h11M9 12h11M9 17h11" /></RibbonIcon>
);
export const DecreaseIndentIcon = () => (
  <RibbonIcon><path d="M10 6h10M10 10h10M10 14h10M4 18h16M7 8l-3 2 3 2" /></RibbonIcon>
);
export const IncreaseIndentIcon = () => (
  <RibbonIcon><path d="M10 6h10M10 10h10M10 14h10M4 18h16M4 8l3 2-3 2" /></RibbonIcon>
);
export const LineSpacingIcon = () => (
  <RibbonIcon><path d="M11 6h10M11 12h10M11 18h10M5 4v16M3 6.5L5 4l2 2.5M3 17.5L5 20l2-2.5" /></RibbonIcon>
);
export const ColumnsIcon = () => (
  <RibbonIcon><path d="M3 6h7M3 10h7M3 14h7M3 18h7M14 6h7M14 10h7M14 14h7M14 18h7" /></RibbonIcon>
);
export const TextDirectionIcon = () => (
  <RibbonIcon><path d="M5 4h8M9 4v10M17 6v13M15 17l2 2 2-2" /></RibbonIcon>
);
export const AlignTextIcon = () => (
  <RibbonIcon><rect x="3" y="3" width="18" height="18" rx="1.5" /><path d="M7 10h10M7 14h10" /></RibbonIcon>
);
export const ChangeCaseIcon = () => (
  <RibbonIcon><path d="M2.5 18l4.5-12 4.5 12M4.3 14h5.4" /><path d="M19.5 12.5c-.5-1.2-1.6-1.8-2.8-1.6-1.6.3-2.5 1.8-2.3 3.5.2 1.8 1.5 3 3.2 2.6 1-.2 1.7-.9 2-1.8M19.8 11v7" /></RibbonIcon>
);
export const CharacterSpacingIcon = () => (
  <RibbonIcon><path d="M3 14l3.5-9L10 14M4.2 11h4.6M12 5l3.5 9L19 5" /><path d="M3 19h18M5 17.5L3 19l2 1.5M19 17.5l2 1.5-2 1.5" /></RibbonIcon>
);
export const ThemeColorsIcon = () => (
  <RibbonIcon><rect x="3" y="3" width="8" height="8" rx="1" fill="#4472c4" stroke="none" /><rect x="13" y="3" width="8" height="8" rx="1" fill="#ed7d31" stroke="none" /><rect x="3" y="13" width="8" height="8" rx="1" fill="#70ad47" stroke="none" /><rect x="13" y="13" width="8" height="8" rx="1" fill="#ffc000" stroke="none" /></RibbonIcon>
);
export const ThemeFontsIcon = () => (
  <RibbonIcon><path d="M3 19 8 5l5 14M5 14h6M15 19v-6.5a2.5 2.5 0 0 1 5 0V19M15 15.5h5" /></RibbonIcon>
);
export const BackgroundStylesIcon = () => (
  <RibbonIcon><rect x="3" y="4" width="18" height="16" rx="1.5" /><path d="M3 15 8 10l4 4 3-3 6 6" /><circle cx="16" cy="8.5" r="1.5" /></RibbonIcon>
);
export const BackArrowIcon = () => (
  <RibbonIcon><path d="M19 12H5M11 6l-6 6 6 6" /></RibbonIcon>
);
export const BackstageHomeIcon = () => (
  <RibbonIcon><path d="m3 11 9-7 9 7M5 9.5V20h5v-6h4v6h5V9.5" /></RibbonIcon>
);
export const NewFileIcon = () => (
  <RibbonIcon><path d="M14 3H6.5A1.5 1.5 0 0 0 5 4.5v15A1.5 1.5 0 0 0 6.5 21h11a1.5 1.5 0 0 0 1.5-1.5V8z" /><path d="M14 3v5h5M12 11v6M9 14h6" /></RibbonIcon>
);
export const OpenFolderIcon = () => (
  <RibbonIcon><path d="M3 7.5A1.5 1.5 0 0 1 4.5 6H9l2 2h8.5A1.5 1.5 0 0 1 21 9.5V18a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 18z" /></RibbonIcon>
);
export const InfoIcon = () => (
  <RibbonIcon><circle cx="12" cy="12" r="9" /><path d="M12 11v6M12 7.5v.5" /></RibbonIcon>
);
export const ExportFileIcon = () => (
  <RibbonIcon><path d="M12 15V3M7 8l5-5 5 5" /><path d="M5 13v6.5A1.5 1.5 0 0 0 6.5 21h11a1.5 1.5 0 0 0 1.5-1.5V13" /></RibbonIcon>
);
export const ImportFileIcon = () => (
  <RibbonIcon><path d="M12 3v12M7 10l5 5 5-5" /><path d="M5 13v6.5A1.5 1.5 0 0 0 6.5 21h11a1.5 1.5 0 0 0 1.5-1.5V13" /></RibbonIcon>
);
export const CloseFileIcon = () => (
  <RibbonIcon><path d="M14 3H6.5A1.5 1.5 0 0 0 5 4.5v15A1.5 1.5 0 0 0 6.5 21h11a1.5 1.5 0 0 0 1.5-1.5V8z" /><path d="M14 3v5h5M9.5 12.5l5 5M14.5 12.5l-5 5" /></RibbonIcon>
);
