"use client";

import { useMemo, useState, type KeyboardEvent, type MouseEvent, type ReactNode } from "react";
import { cx } from "../cx";
import type { Lineup, LineupEntry, LineupItem } from "../data";
import { normalizeSearchText } from "../search/songSearch";
import { sermonSubtitle, sortSermons } from "../sermons/sermons";
import { buildScriptureItem, pickedScripture } from "../song/lineupItems";
import { BibleTabIcon, ScreenBlankIcon, SermonsTabIcon, SongsTabIcon } from "../ui/icons";
import type { UseLumen } from "../useLumen";
import type { BuilderReturn } from "./builderReturn";
import { itemEntry, songEntry } from "./lineupEdits";
import { daysSince, lastUsedDates, RECENT_USE_DAYS, usedAgoLabel } from "./lineupNames";
import { PickedBar } from "./PickedBar";
import { useEntrySelection } from "./useEntrySelection";

// Adds something to the lineup at a place (the builder's insert point when not given) and returns the new entry's id.
export type LineupAdder = (atIndex?: number) => string | undefined;

export type LibraryTab = "songs" | "sermons" | "bible" | "items";

const TABS: { id: LibraryTab; label: string; Icon: (props: { className?: string }) => ReactNode }[] = [
  { id: "songs", label: "Songs", Icon: SongsTabIcon },
  { id: "sermons", label: "Sermons", Icon: SermonsTabIcon },
  { id: "bible", label: "Bible", Icon: BibleTabIcon },
  { id: "items", label: "Items", Icon: ScreenBlankIcon },
];

const INPUT_CLASS = "w-full h-8.5 px-2.5 border border-border bg-panel2 text-text text-[13px] outline-none focus:border-accent focus:shadow-[0_0_0_3px_var(--accent-soft)]";

const NEW_BUTTON_CLASS = "px-3 border border-accent bg-accent-soft text-[12.5px] font-semibold text-text cursor-pointer whitespace-nowrap hover:bg-accent hover:text-white";

// The builder's left side: what can go into a lineup. A click adds at the insert point; dragging places it;
// Shift or Ctrl+click picks several songs or sermons to add together.
export function LineupLibraryPane({
  lumen, lineup, firstTab, onInsert, onAdd, onDragAdder, onAddHeading, onMakeNew,
}: {
  lumen: UseLumen;
  lineup: Lineup;
  // The tab shown to begin with.
  firstTab: LibraryTab;
  // Puts entries into the lineup being built at a place (the end when not given) and returns the last one's id.
  onInsert: (entries: LineupEntry[], atIndex?: number) => string | undefined;
  onAdd: (adder: LineupAdder) => void;
  onDragAdder: (adder: LineupAdder | null) => void;
  onAddHeading: LineupAdder;
  // Leaves for the editor to make a song or sermon for this lineup, named title when given.
  onMakeNew: (kind: BuilderReturn["kind"], title: string) => void;
}) {
  const { state, allSongs, songSearchText } = lumen;
  const [tab, setTab] = useState<LibraryTab>(firstTab);
  const [query, setQuery] = useState("");

  // How many times each song or sermon is already in this lineup.
  const timesInLineup = useMemo(() => {
    const counts = new Map<string, number>();
    for (const entry of lineup.entries) counts.set(entry.songId, (counts.get(entry.songId) ?? 0) + 1);
    return counts;
  }, [lineup.entries]);
  // When each song or sermon was last in a past service, from the other lineups' dates.
  const lastUsed = useMemo(() => lastUsedDates(state.lineups, lineup.id), [state.lineups, lineup.id]);

  const normalizedQuery = query.trim().toLowerCase();
  const songs = useMemo(() => {
    const songQuery = normalizeSearchText(query);
    return songQuery ? allSongs.filter((song) => (songSearchText.get(song.id) ?? "").includes(songQuery)) : allSongs;
  }, [allSongs, songSearchText, query]);
  const sortedSermons = useMemo(() => sortSermons(state.sermons), [state.sermons]);
  const sermons = useMemo(() => sortedSermons.filter((sermon) => (
    !normalizedQuery || (sermon.title + " " + sermon.preacher + " " + sermon.series).toLowerCase().includes(normalizedQuery)
  )), [sortedSermons, normalizedQuery]);
  const addSongs = (songIds: string[]): LineupAdder => (atIndex) => onInsert(songIds.map(songEntry), atIndex);
  const addItem = (item: LineupItem): LineupAdder => (atIndex) => onInsert([itemEntry(item)], atIndex);

  const shownIds = tab === "songs" ? songs.map((song) => song.id) : tab === "sermons" ? sermons.map((sermon) => sermon.id) : [];
  const selection = useEntrySelection(shownIds);
  const pickedIds = selection.pickedIds;
  // A picked row carries every picked row with it.
  const adderFor = (songId: string) => addSongs(selection.isPicked(songId) && pickedIds.length > 1 ? pickedIds : [songId]);
  const clickRow = (songId: string, clickEvent: MouseEvent) => {
    if (clickEvent.shiftKey || clickEvent.ctrlKey || clickEvent.metaKey) {
      selection.click(songId, clickEvent);
      return;
    }
    onAdd(adderFor(songId));
    selection.clear();
  };
  const addPicked = () => {
    onAdd(addSongs(pickedIds));
    selection.clear();
  };
  const onListKey = (keyEvent: KeyboardEvent<HTMLDivElement>) => {
    const { key, ctrlKey, metaKey } = keyEvent;
    if (key.toLowerCase() === "a" && (ctrlKey || metaKey)) selection.selectAll();
    else if (key === "Escape" && pickedIds.length > 0) selection.clear();
    else if (key === "Enter" && pickedIds.length > 1) addPicked();
    else return;
    keyEvent.preventDefault();
    keyEvent.stopPropagation();
  };
  const rowProps = (songId: string) => ({
    picked: selection.isPicked(songId),
    onClick: (clickEvent: MouseEvent) => clickRow(songId, clickEvent),
    onDragStart: () => onDragAdder(adderFor(songId)),
    onDragEnd: () => onDragAdder(null),
  });

  // A search that finds nothing can start a new song or sermon with that name.
  const newKind = tab === "sermons" ? "sermon" as const : "song" as const;
  const searchedName = query.trim().slice(0, 80);
  const newFromSearch = searchedName && (
    <button onClick={() => onMakeNew(newKind, searchedName)} className={cx(NEW_BUTTON_CLASS, "max-w-full h-8 truncate")}>
      + New {newKind} “{searchedName}”
    </button>
  );

  return (
    <div className="w-[42%] min-w-75 max-w-115 flex-none flex flex-col min-h-0 border-r border-border bg-panel">
      <div role="tablist" aria-label="Add from" className="flex-none flex border-b border-border">
        {TABS.map(({ id, label, Icon }) => (
          <button
            key={id}
            role="tab"
            aria-selected={tab === id}
            onClick={() => { setTab(id); selection.clear(); }}
            className={cx(
              "flex-1 flex items-center justify-center gap-1.5 h-10 border-none bg-transparent cursor-pointer text-[12.5px]",
              tab === id ? "text-text font-semibold shadow-[inset_0_-2px_0_var(--accent)]" : "text-muted hover:text-text"
            )}
          >
            <Icon className="w-3.5 h-3.5" />
            {label}
          </button>
        ))}
      </div>

      {(tab === "songs" || tab === "sermons") && (
        <div className="flex-none p-[12px_12px_8px]">
          <div className="flex gap-2">
            <input
              autoFocus
              data-tour="lineup-search"
              value={query}
              onChange={(changeEvent) => { setQuery(changeEvent.target.value); selection.clear(); }}
              placeholder={tab === "songs" ? "Search songs, lyrics, tags" : "Search sermons"}
              aria-label={tab === "songs" ? "Search songs" : "Search sermons"}
              className={cx(INPUT_CLASS, "flex-1 min-w-0")}
            />
            <button
              onClick={() => onMakeNew(newKind, "")}
              title={"Make a new " + newKind + " for this lineup, then come back here"}
              className={cx(NEW_BUTTON_CLASS, "flex-none h-8.5")}
            >
              + New {newKind}
            </button>
          </div>
          {pickedIds.length > 1 && (
            <PickedBar
              className="mt-2"
              count={pickedIds.length}
              hint="click or drag one to add them all"
              actionLabel={"Add " + pickedIds.length}
              onAction={addPicked}
              onClear={selection.clear}
            />
          )}
        </div>
      )}

      <div onKeyDown={onListKey} className="flex-1 min-h-0 overflow-y-auto p-[0_12px_14px]">
        {tab === "songs" && (
          <LibraryList
            empty={allSongs.length === 0 ? "No songs in your library yet." : "No songs match “" + query.trim() + "”."}
            action={newFromSearch}
          >
            {songs.map((song) => (
              <LibraryRow
                key={song.id}
                title={song.title}
                subtitle={song.artist}
                lastUsedDate={lastUsed.get(song.id)}
                badge={song.key}
                times={timesInLineup.get(song.id) ?? 0}
                {...rowProps(song.id)}
              />
            ))}
          </LibraryList>
        )}

        {tab === "sermons" && (
          <LibraryList
            empty={state.sermons.length === 0 ? "No sermons yet." : "No sermons match “" + query.trim() + "”."}
            action={newFromSearch}
          >
            {sermons.map((sermon) => (
              <LibraryRow
                key={sermon.id}
                title={sermon.title || "Untitled sermon"}
                subtitle={sermonSubtitle(sermon)}
                lastUsedDate={lastUsed.get(sermon.id)}
                times={timesInLineup.get(sermon.id) ?? 0}
                {...rowProps(sermon.id)}
              />
            ))}
          </LibraryList>
        )}

        {tab === "bible" && <ScripturePicker lumen={lumen} onAdd={(item) => onAdd(addItem(item))} />}

        {tab === "items" && (
          <div className="flex flex-col gap-1.5 pt-3">
            <ItemCard
              title="Section heading"
              description="A label in the running order, like Worship or Word. Nothing shows on screen."
              adder={onAddHeading}
              onAdd={onAdd}
              onDragAdder={onDragAdder}
            />
            <ItemCard
              title="Standby"
              description="The background with no words, for welcome, prayer or a break."
              adder={addItem({ type: "standby" })}
              onAdd={onAdd}
              onDragAdder={onDragAdder}
            />
          </div>
        )}
      </div>
    </div>
  );
}

function LibraryList({ children, empty, action }: { children: ReactNode[]; empty: string; action?: ReactNode }) {
  if (children.length === 0) return <div className="flex flex-col items-start gap-2.5 p-[20px_4px] text-[12.5px] text-muted">{empty}{action}</div>;
  return <div className="flex flex-col gap-1">{children}</div>;
}

// One song or sermon: a click adds it, dragging places it, and a count shows when it's already in.
function LibraryRow({
  title, subtitle, lastUsedDate, badge, times, picked, onClick, onDragStart, onDragEnd,
}: {
  title: string;
  subtitle: string;
  // Its latest past service date; a recent one is marked so the same songs aren't sung every week.
  lastUsedDate?: string;
  badge?: string;
  times: number;
  picked: boolean;
  onClick: (clickEvent: MouseEvent) => void;
  onDragStart: () => void;
  onDragEnd: () => void;
}) {
  const usedAgo = lastUsedDate ? usedAgoLabel(lastUsedDate) : null;
  const recentlyUsed = !!lastUsedDate && (daysSince(lastUsedDate) ?? Infinity) <= RECENT_USE_DAYS;
  return (
    <button
      draggable
      onDragStart={(dragEvent) => { dragEvent.dataTransfer.effectAllowed = "copy"; onDragStart(); }}
      onDragEnd={onDragEnd}
      onMouseDown={(mouseEvent) => { if (mouseEvent.shiftKey) mouseEvent.preventDefault(); }}
      onClick={onClick}
      aria-pressed={picked}
      title={times > 0 ? "Already in this lineup; adds it again" : "Add to the lineup"}
      className={cx(
        "group flex items-center gap-2.5 w-full p-[8px_9px] border text-left text-text cursor-pointer hover:border-accent select-none",
        picked ? "border-accent bg-accent-soft" : "border-border bg-panel2"
      )}
    >
      <span className="flex-1 min-w-0">
        <span className="block truncate text-[13px] font-medium">{title}</span>
        {(subtitle || usedAgo) && (
          <span className="block truncate text-[11.5px] text-muted mt-0.5">
            {subtitle}
            {subtitle && usedAgo && " · "}
            {usedAgo && <span className={recentlyUsed ? "text-warn" : "text-faint"}>{usedAgo}</span>}
          </span>
        )}
      </span>
      {times > 0 && (
        <span className="flex-none px-1.5 text-[10.5px] font-semibold text-accent border border-accent leading-4">
          {times > 1 ? "In ×" + times : "In lineup"}
        </span>
      )}
      {badge && <span className="flex-none w-7 text-center font-mono text-[10.5px] text-faint">{badge}</span>}
      <span className="flex-none w-5 text-center text-[18px] leading-none text-accent opacity-60 group-hover:opacity-100">+</span>
    </button>
  );
}

function ItemCard({
  title, description, adder, onAdd, onDragAdder,
}: {
  title: string;
  description: string;
  adder: LineupAdder;
  onAdd: (adder: LineupAdder) => void;
  onDragAdder: (adder: LineupAdder | null) => void;
}) {
  return (
    <button
      draggable
      onDragStart={(dragEvent) => { dragEvent.dataTransfer.effectAllowed = "copy"; onDragAdder(adder); }}
      onDragEnd={() => onDragAdder(null)}
      onClick={() => onAdd(adder)}
      className="group flex items-start gap-2.5 w-full p-[10px_11px] border border-border bg-panel2 text-left text-text cursor-pointer hover:border-accent"
    >
      <span className="flex-1 min-w-0">
        <span className="block text-[13px] font-medium">{title}</span>
        <span className="block text-[11.5px] text-muted mt-0.5 leading-normal">{description}</span>
      </span>
      <span className="flex-none w-5 text-center text-[18px] leading-none text-accent opacity-60 group-hover:opacity-100">+</span>
    </button>
  );
}

// Type a reference, pick verses from what it finds (all when none are picked), and add them; they're saved with the lineup.
function ScripturePicker({ lumen, onAdd }: { lumen: UseLumen; onAdd: (item: LineupItem) => void }) {
  const { state, patch, bibleBooks, shortTransLabel } = lumen;
  const [reference, setReference] = useState("");
  const hasTranslation = state.downloadedTranslations.length > 0 && bibleBooks.length > 0;
  const result = useMemo(
    () => (hasTranslation && reference.trim() ? buildScriptureItem(bibleBooks, reference, shortTransLabel(state.trans)) : null),
    [hasTranslation, reference, bibleBooks, shortTransLabel, state.trans]
  );
  const item = result && "item" in result && result.item.type === "scripture" ? result.item : null;
  const selection = useEntrySelection(item ? item.verses.map((verse) => verse.label) : []);
  const pickedCount = selection.pickedIds.length;
  const add = () => {
    if (!item) return;
    onAdd(pickedScripture(item, selection.pickedIds));
    setReference("");
    selection.clear();
  };
  const onListKey = (keyEvent: KeyboardEvent<HTMLDivElement>) => {
    const { key, shiftKey, ctrlKey, metaKey } = keyEvent;
    if (key === "ArrowDown" || key === "ArrowUp") selection.step(key === "ArrowDown" ? 1 : -1, shiftKey);
    else if (key.toLowerCase() === "a" && (ctrlKey || metaKey)) selection.selectAll();
    else if (key === "Enter") add();
    else if (key === "Escape" && pickedCount > 0) selection.clear();
    else return;
    keyEvent.preventDefault();
    keyEvent.stopPropagation();
  };

  if (!hasTranslation) {
    return (
      <div className="flex flex-col items-start gap-2.5 p-[20px_4px] text-[12.5px] text-muted">
        Import a Bible translation to add readings.
        <button
          onClick={() => patch({ bibleTranslationsPanelOpen: true })}
          className="h-8 px-3 border border-border bg-panel2 text-[12.5px] text-text cursor-pointer hover:border-accent"
        >
          Get translations
        </button>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-2.5 pt-3">
      <div className="flex gap-2">
        <input
          autoFocus
          value={reference}
          onChange={(changeEvent) => { setReference(changeEvent.target.value); selection.clear(); }}
          onKeyDown={(keyEvent) => { if (keyEvent.key === "Enter") add(); }}
          placeholder="e.g. John 3:16-18"
          aria-label="Bible reference"
          className={INPUT_CLASS}
        />
        <button
          onClick={add}
          disabled={!item}
          className="flex-none h-8.5 px-3.5 border-none bg-accent text-white text-[12.5px] font-semibold cursor-pointer disabled:bg-panel2 disabled:text-muted disabled:cursor-default"
        >
          {pickedCount > 0 ? "Add " + pickedCount : "Add"}
        </button>
      </div>
      <div className="text-[11.5px] text-faint">Verses are saved with the lineup in {shortTransLabel(state.trans)}.</div>
      {result && "error" in result && <div className="text-[12px] text-muted">{result.error}</div>}
      {item && (
        <div className="p-[10px_11px] border border-border bg-panel2">
          <div className="text-[13px] font-semibold">
            {item.reference} <span className="font-normal text-muted">{item.translation}</span>
          </div>
          <div className="text-[11.5px] text-faint mt-0.5">
            {pickedCount > 0
              ? pickedCount + " of " + item.verses.length + " picked · Esc clears"
              : (item.verses.length === 1 ? "1 verse" : item.verses.length + " verses") + " · one slide each · Shift, Ctrl+click or Ctrl+A picks"}
          </div>
          <div
            role="listbox"
            aria-label="Verses"
            aria-multiselectable
            tabIndex={0}
            onKeyDown={onListKey}
            className="mt-2 flex flex-col max-h-80 overflow-y-auto outline-none focus-visible:shadow-[0_0_0_2px_var(--accent-soft)]"
          >
            {item.verses.map((verse) => {
              const picked = selection.isPicked(verse.label);
              return (
                <div
                  key={verse.label}
                  role="option"
                  aria-selected={picked}
                  onMouseDown={(mouseEvent) => { if (mouseEvent.shiftKey) mouseEvent.preventDefault(); }}
                  onClick={(clickEvent) => selection.click(verse.label, clickEvent)}
                  className={cx(
                    "p-[4px_6px] border-l-2 text-[12px] leading-normal cursor-pointer select-none",
                    picked ? "border-accent bg-accent-soft text-text" : "border-transparent text-muted hover:bg-panel"
                  )}
                >
                  <span className="font-semibold text-text mr-1">{verse.label}</span>{verse.text}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
