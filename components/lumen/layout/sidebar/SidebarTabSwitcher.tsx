"use client";

import { cx } from "../../cx";
import { BibleTabIcon, LineupsTabIcon, MediaTabIcon, PhoneRemoteIcon, SongsTabIcon, StageScreenIcon } from "../../ui/icons";
import type { UseLumen } from "../../useLumen";

type SidebarTabSwitcherProps = {
  sidebarTab: UseLumen["state"]["sidebarTab"];
  mediaTabOpen: boolean;
  screensTabOpen: boolean;
  // The Screens tab only exists in the desktop app, where there are displays to control.
  showScreensTab: boolean;
  phonesTabOpen: boolean;
  // The Phones tab only exists in the desktop app, which runs the phone remote.
  showPhonesTab: boolean;
  patch: UseLumen["patch"];
};

const BROWSE_TABS = [
  { tab: "songs", label: "Songs", Icon: SongsTabIcon },
  { tab: "bible", label: "Bible", Icon: BibleTabIcon },
  { tab: "lineups", label: "Lineups", Icon: LineupsTabIcon },
] as const;

const CLOSED_PANELS = { mediaTabOpen: false, screensTabOpen: false, phonesTabOpen: false };

const tabClassName = (isActive: boolean) => cx(
  "flex-auto min-w-0 h-7.5 flex items-center justify-center gap-1 px-1.5 rounded-1.5 border-none cursor-pointer text-[12px] transition-colors",
  isActive ? "bg-accent text-white font-semibold" : "bg-transparent text-muted font-medium hover:text-text"
);

// Songs / Bible / Lineups / Media / Screens / Phones tabs; switching tabs never changes what's live.
export function SidebarTabSwitcher({
  sidebarTab, mediaTabOpen, screensTabOpen, showScreensTab, phonesTabOpen, showPhonesTab, patch,
}: SidebarTabSwitcherProps) {
  // With the desktop-only tabs, labels don't fit, so only the active tab shows its name.
  const showLabel = (isActive: boolean) => !(showScreensTab || showPhonesTab) || isActive;
  const panelOpen = mediaTabOpen || screensTabOpen || phonesTabOpen;
  const panelTabs = [
    { key: "media", label: "Media", Icon: MediaTabIcon, active: mediaTabOpen && !screensTabOpen && !phonesTabOpen, shown: true, open: { mediaTabOpen: true } },
    { key: "screens", label: "Screens", Icon: StageScreenIcon, active: screensTabOpen, shown: showScreensTab, open: { screensTabOpen: true } },
    { key: "phones", label: "Phones", Icon: PhoneRemoteIcon, active: phonesTabOpen, shown: showPhonesTab, open: { phonesTabOpen: true } },
  ];
  return (
    <div className="flex gap-0.5 p-1 rounded-2.5 bg-panel2 border border-border">
      {BROWSE_TABS.map(({ tab, label, Icon }) => (
        <button
          key={tab}
          title={label}
          aria-label={label}
          onClick={() => patch({ sidebarTab: tab, ...CLOSED_PANELS })}
          className={tabClassName(!panelOpen && sidebarTab === tab)}
        >
          <Icon className="w-3.5 h-3.5 flex-none" />
          {showLabel(!panelOpen && sidebarTab === tab) && <span className="truncate">{label}</span>}
        </button>
      ))}
      {panelTabs.filter((panelTab) => panelTab.shown).map(({ key, label, Icon, active, open }) => (
        <button
          key={key}
          onClick={() => patch({ ...CLOSED_PANELS, ...open })}
          title={label}
          aria-label={label}
          className={tabClassName(active)}
        >
          <Icon className="w-3.5 h-3.5 flex-none" />
          {showLabel(active) && <span className="truncate">{label}</span>}
        </button>
      ))}
    </div>
  );
}
