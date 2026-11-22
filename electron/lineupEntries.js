// Lineup entry ids and the legacy songIds -> entries migration, shared by both storage backends.

let idCounter = 0;

// Generates an app-unique id for lineups and lineup entries.
function createId(prefix) {
  idCounter += 1;
  return prefix + "-" + Date.now().toString(36) + idCounter.toString(36) + Math.random().toString(36).slice(2, 6);
}

function createEntry(songId) {
  return { id: createId("entry"), songId };
}

// Converts a lineup saved with songIds into one with entries; already-migrated lineups pass through.
function migrateLineup(lineup) {
  if (Array.isArray(lineup.entries)) return { lineup, changed: false };
  const songIds = Array.isArray(lineup.songIds) ? lineup.songIds : [];
  return { lineup: { id: lineup.id, name: lineup.name, entries: songIds.map(createEntry) }, changed: true };
}

// Re-keys each lineup's slide backgrounds from song id to entry id, dropping songs no longer in the lineup.
function migrateLineupSongLooks(lineupSongLooks, lineups) {
  if (!lineupSongLooks || typeof lineupSongLooks !== "object") return { lineupSongLooks, changed: false };
  const lineupsById = new Map(lineups.map((lineup) => [lineup.id, lineup]));
  const migrated = {};
  let changed = false;
  for (const [lineupId, looksByKey] of Object.entries(lineupSongLooks)) {
    const lineup = lineupsById.get(lineupId);
    if (!lineup) { migrated[lineupId] = looksByKey; continue; }
    const entryIds = new Set(lineup.entries.map((entry) => entry.id));
    const nextLooks = {};
    for (const [key, lookIds] of Object.entries(looksByKey)) {
      if (entryIds.has(key)) { nextLooks[key] = lookIds; continue; }
      changed = true;
      const entry = lineup.entries.find((candidate) => candidate.songId === key);
      if (entry && !(entry.id in looksByKey)) nextLooks[entry.id] = lookIds;
    }
    migrated[lineupId] = nextLooks;
  }
  return { lineupSongLooks: changed ? migrated : lineupSongLooks, changed };
}

// Migrates loaded lineups and prefs; returns what each backend must write back so this runs once.
function migratePersistedLineups(rawLineups, rawPrefs) {
  const migratedLineups = rawLineups.map(migrateLineup);
  const lineups = migratedLineups.map((result) => result.lineup);
  const changedLineups = migratedLineups.filter((result) => result.changed).map((result) => result.lineup);
  const { setIds: legacySetIds, ...prefs } = rawPrefs;
  const prefsPatch = {};

  const looksResult = migrateLineupSongLooks(prefs.lineupSongLooks, lineups);
  if (looksResult.changed) {
    prefs.lineupSongLooks = looksResult.lineupSongLooks;
    prefsPatch.lineupSongLooks = looksResult.lineupSongLooks;
  }
  if (!Array.isArray(prefs.setEntries) && Array.isArray(legacySetIds)) {
    prefs.setEntries = legacySetIds.map(createEntry);
    prefsPatch.setEntries = prefs.setEntries;
  }
  return { lineups, prefs, changedLineups, prefsPatch };
}

module.exports = { createId, createEntry, migrateLineup, migrateLineupSongLooks, migratePersistedLineups };
