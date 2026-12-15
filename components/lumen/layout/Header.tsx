"use client";

import { InteractiveButton } from "../ui/Interactive";
import type { UseLumen } from "../useLumen";
import type { Breakpoint } from "../hooks/useViewportBreakpoint";
import { HeaderBrand } from "./header/HeaderBrand";
import { HeaderUpdatePanel } from "./header/HeaderUpdatePanel";
import { HeaderInboxPanel } from "./header/HeaderInboxPanel";
import { SettingsIcon } from "../ui/icons";
import { getElectronRemote } from "../electron-bridges/electronRemote";
import { useUndoTarget } from "../workspace/undoTarget";

export function Header({ lumen, breakpoint }: { lumen: UseLumen; breakpoint: Breakpoint }) {
  const isTablet = breakpoint === "tablet";
  const isDesktop = breakpoint === "desktop";
  const {
    state,
    patch,
    updateStatus,
    installUpdate,
    downloadUpdate,
  } = lumen;
  // An open editor's own edits take the header's Undo and Redo.
  const { undo, redo, canUndo, canRedo } = useUndoTarget() ?? lumen;
  const remoteAvailable = !!getElectronRemote();


  return (
    <header className="h-14 short:h-12 flex-none flex items-center gap-5 p-[0_16px_0_18px] border-b border-border bg-panel">
      {isTablet && (
        <InteractiveButton
          onClick={() => patch((previousState) => ({ sidebarDrawerOpen: !previousState.sidebarDrawerOpen }))}
          title="Library"
          className="w-8 h-8 flex-none flex items-center justify-center border-none bg-transparent p-0 cursor-pointer transition-colors text-muted text-[18px] hover:text-text"
        >
          ☰
        </InteractiveButton>
      )}

      <HeaderBrand isDesktop={isDesktop} />

      <div className="flex-1" />

      <div className="relative flex items-center gap-2 pl-3.5 border-l border-border">
        {isDesktop && (
          <>
            <InteractiveButton
              onClick={() => patch((previousState) => ({ globalSearchOpen: !previousState.globalSearchOpen }))}
              title="Search everything (Ctrl+K)"
              className="w-8 h-8 flex-none flex items-center justify-center border-none bg-transparent p-0 cursor-pointer transition-colors text-muted text-[17px] hover:text-text"
            >
              ⌕
            </InteractiveButton>

            <InteractiveButton
              onClick={undo}
              disabled={!canUndo}
              title="Undo (Ctrl+Z)"
              className="w-8 h-8 flex-none flex items-center justify-center border-none bg-transparent p-0 cursor-pointer transition-colors text-muted text-[16px] hover:text-text disabled:opacity-40 disabled:cursor-default disabled:hover:text-muted"
            >
              ↶
            </InteractiveButton>
            <InteractiveButton
              onClick={redo}
              disabled={!canRedo}
              title="Redo (Ctrl+Shift+Z)"
              className="w-8 h-8 flex-none flex items-center justify-center border-none bg-transparent p-0 cursor-pointer transition-colors text-muted text-[16px] hover:text-text disabled:opacity-40 disabled:cursor-default disabled:hover:text-muted"
            >
              ↷
            </InteractiveButton>

            {state.performanceMode && (
              <span className="h-8.5 flex items-center px-2.5 rounded-2.25 bg-accent-soft text-accent text-[11px] font-semibold">
                Performance
              </span>
            )}

            <InteractiveButton
              onClick={() => patch({ hotkeysOpen: true })}
              title="Keyboard shortcuts"
              className="w-8 h-8 flex-none flex items-center justify-center border-none bg-transparent p-0 cursor-pointer transition-colors text-muted text-[15px] font-semibold hover:text-text"
            >
              ?
            </InteractiveButton>
          </>
        )}

        {/* Updates control hidden below desktop width. */}
        {isDesktop && (
          <HeaderUpdatePanel updateStatus={updateStatus} installUpdate={installUpdate} downloadUpdate={downloadUpdate} />
        )}

        {remoteAvailable && <HeaderInboxPanel lumen={lumen} />}

        <InteractiveButton
          onClick={() => patch({ settingsOpen: true })}
          title="Settings"
          aria-label="Settings"
          className="w-8 h-8 flex-none flex items-center justify-center border-none bg-transparent p-0 text-muted cursor-pointer transition-colors hover:text-text"
        >
          <SettingsIcon className="w-5 h-5" />
        </InteractiveButton>
      </div>
    </header>
  );
}
