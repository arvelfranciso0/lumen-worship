"use client";

import { cx } from "../../cx";
import { BibleTabIcon, LineupsTabIcon, MediaTabIcon, PhoneRemoteIcon, SermonsTabIcon, SongsTabIcon, StageScreenIcon } from "../../ui/icons";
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
  // Full-width bar above the sidebar and slides: every tab shows its name and opens a hidden sidebar.
  wide?: boolean;
};

const BROWSE_TABS = [
  { tab: "songs", label: "Songs", Icon: SongsTabIcon },
  { tab: "bible", label: "Bible", Icon: BibleTabIcon },
  { tab: "sermons", label: "Sermons", Icon: SermonsTabIcon },
  { tab: "lineups", label: "Lineups", Icon: LineupsTabIcon },
] as const;


const CLOSED_PANELS = { mediaTabOpen: false, screensTabOpen: false, phonesTabOpen: false };

// Icon tabs share the width equally and the active tab takes what its label needs; wide tabs size to their labels.
const tabClassName = (isActive: boolean, wide: boolean) => cx(
  "h-7.5 flex items-center justify-center gap-1.5 rounded-1.5 border-none cursor-pointer text-[12px] transition-colors",
  wide ? "flex-none px-3" : isActive ? "flex-[0_1_auto] min-w-0 px-2.5" : "flex-[1_1_0] min-w-7 px-1",
  isActive ? "bg-accent text-white font-semibold" : "bg-transparent text-muted font-medium hover:text-text hover:bg-raise"
);

// Songs / Bible / Sermons / Lineups / Media / Screens / Phones tabs; switching tabs never changes what's live.
export function SidebarTabSwitcher({
  sidebarTab, mediaTabOpen, screensTabOpen, showScreensTab, phonesTabOpen, showPhonesTab, patch, wide = false,
}: SidebarTabSwitcherProps) {
  const open = (change: Partial<UseLumen["state"]>) => patch((previousState) => ({
    ...change,
    ...(wide && !previousState.layoutVisibility.sidebar ? { layoutVisibility: { ...previousState.layoutVisibility, sidebar: true } } : {}),
  }));
  const panelOpen = mediaTabOpen || screensTabOpen || phonesTabOpen;
  const panelTabs = [
    { key: "media", label: "Media", Icon: MediaTabIcon, active: mediaTabOpen && !screensTabOpen && !phonesTabOpen, shown: true, open: { mediaTabOpen: true } },
    { key: "screens", label: "Screens", Icon: StageScreenIcon, active: screensTabOpen, shown: showScreensTab, open: { screensTabOpen: true } },
    { key: "phones", label: "Phones", Icon: PhoneRemoteIcon, active: phonesTabOpen, shown: showPhonesTab, open: { phonesTabOpen: true } },
  ];
  return (
    <div className={cx("flex gap-1", wide && "overflow-x-auto")}>
      {BROWSE_TABS.map(({ tab, label, Icon }) => (
        <button
          key={tab}
          title={label}
          aria-label={label}
          onClick={() => open({ sidebarTab: tab, ...CLOSED_PANELS, ...(tab !== sidebarTab ? { query: "" } : {}) })}
          className={tabClassName(!panelOpen && sidebarTab === tab, wide)}
        >
          <Icon className="w-3.5 h-3.5 flex-none" />
          {/* In the narrow sidebar the labels don't all fit, so only the active tab shows its name. */}
          {(wide || (!panelOpen && sidebarTab === tab)) && <span className="truncate">{label}</span>}
        </button>
      ))}
      {panelTabs.filter((panelTab) => panelTab.shown).map(({ key, label, Icon, active, open: opens }) => (
        <button
          key={key}
          onClick={() => open({ ...CLOSED_PANELS, ...opens })}
          title={label}
          aria-label={label}
          className={tabClassName(active, wide)}
        >
          <Icon className="w-3.5 h-3.5 flex-none" />
          {(wide || active) && <span className="truncate">{label}</span>}
        </button>
      ))}
    </div>
  );
}
