import { test } from "node:test";
import assert from "node:assert/strict";
import type { Lineup, Sermon, Song } from "@/components/lumen/data";
import { saveReplayedContent } from "./saveReplayedContent.ts";

const song = (id: string) => ({ id, title: id, sections: [] }) as unknown as Song;
const lineup = (id: string, name: string): Lineup => ({ id, name, entries: [] });
const sermon = (id: string) => ({ id, title: id, sections: [] }) as unknown as Sermon;
const EMPTY = { customSongs: [], lineups: [], sermons: [], songOverrides: {}, songMetaOverrides: {} };

// Records every write as "method:id".
function recordingRepository() {
  const writes: string[] = [];
  const record = (method: string) => async (target: string | { id: string }) => {
    writes.push(method + ":" + (typeof target === "string" ? target : target.id));
  };
  return {
    writes,
    repository: {
      upsertSong: record("upsertSong"), deleteSong: record("deleteSong"),
      upsertLineup: record("upsertLineup"), deleteLineup: record("deleteLineup"),
      upsertSermon: record("upsertSermon"), deleteSermon: record("deleteSermon"),
      setSongOverride: record("setSongOverride"), deleteSongOverride: record("deleteSongOverride"),
      setSongMetaOverride: record("setSongMetaOverride"), deleteSongMetaOverride: record("deleteSongMetaOverride"),
    },
  };
}

test("undoing a delete saves the song again, leaving the others alone", async () => {
  const { writes, repository } = recordingRepository();
  const kept = song("kept");
  await saveReplayedContent(repository, { ...EMPTY, customSongs: [kept] }, { customSongs: [song("deleted"), kept] });
  assert.deepEqual(writes, ["upsertSong:deleted"]);
});

test("undoing an added song and lineup removes them from storage", async () => {
  const { writes, repository } = recordingRepository();
  await saveReplayedContent(
    repository, { ...EMPTY, customSongs: [song("new")], lineups: [lineup("l1", "New")] }, { customSongs: [], lineups: [] }
  );
  assert.deepEqual(writes, ["deleteSong:new", "deleteLineup:l1"]);
});

test("undoing a song's first edit removes its saved edits", async () => {
  const { writes, repository } = recordingRepository();
  await saveReplayedContent(
    repository, { ...EMPTY, songOverrides: { s1: [] }, songMetaOverrides: { s1: { title: "x" } } },
    { songOverrides: {}, songMetaOverrides: {} }
  );
  assert.deepEqual(writes, ["deleteSongOverride:s1", "deleteSongMetaOverride:s1"]);
});

test("restores an earlier lineup and writes nothing for style changes", async () => {
  const { writes, repository } = recordingRepository();
  const before = { ...EMPTY, lineups: [lineup("l1", "After")] };
  await saveReplayedContent(repository, before, { lineups: [lineup("l1", "Before")] });
  await saveReplayedContent(repository, before, {});
  assert.deepEqual(writes, ["upsertLineup:l1"]);
});

test("undoing a deleted sermon saves it again", async () => {
  const { writes, repository } = recordingRepository();
  await saveReplayedContent(repository, EMPTY, { sermons: [sermon("sermon-1")] });
  assert.deepEqual(writes, ["upsertSermon:sermon-1"]);
});
