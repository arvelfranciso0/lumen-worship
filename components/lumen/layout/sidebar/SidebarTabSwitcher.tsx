"use client";

import { cx } from "../../cx";
import { BibleTabIcon, LineupsTabIcon, MediaTabIcon, SongsTabIcon } from "../../ui/icons";
import type { UseLumen } from "../../useLumen";

type SidebarTabSwitcherProps = {
  sidebarTab: UseLumen["state"]["sidebarTab"];
  mediaTabOpen: boolean;
  patch: UseLumen["patch"];
};

const BROWSE_TABS = [
  { tab: "songs", label: "Songs", Icon: SongsTabIcon },
  { tab: "bible", label: "Bible", Icon: BibleTabIcon },
  { tab: "lineups", label: "Lineups", Icon: LineupsTabIcon },
] as const;

const tabClassName = (isActive: boolean) => cx(
  "flex-auto min-w-0 h-7.5 flex items-center justify-center gap-1 px-1.5 rounded-1.5 border-none cursor-pointer text-[12px] transition-colors",
  isActive ? "bg-ok text-black font-semibold" : "bg-transparent text-muted font-medium hover:text-text"
);

// Songs / Bible / Lineups / Media browse tabs; switching tabs never changes what's live.
export function SidebarTabSwitcher({ sidebarTab, mediaTabOpen, patch }: SidebarTabSwitcherProps) {
  return (
    <div className="flex gap-0.5 p-1 rounded-2.5 bg-panel2 border border-border">
      {BROWSE_TABS.map(({ tab, label, Icon }) => (
        <button
          key={tab}
          onClick={() => patch({ sidebarTab: tab, mediaTabOpen: false })}
          className={tabClassName(!mediaTabOpen && sidebarTab === tab)}
        >
          <Icon className="w-3.5 h-3.5 flex-none" />
          <span className="truncate">{label}</span>
        </button>
      ))}
      <button onClick={() => patch({ mediaTabOpen: true })} className={tabClassName(mediaTabOpen)}>
        <MediaTabIcon className="w-3.5 h-3.5 flex-none" />
        <span className="truncate">Media</span>
      </button>
    </div>
  );
}
