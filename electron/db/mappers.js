// Row-to-domain-object mappers for SQLite query results.

function rowToSong(row) {
  return {
    id: row.id, title: row.title, artist: row.artist, key: row.song_key, bpm: row.bpm,
    cat: row.cat, tags: JSON.parse(row.tags || "[]"), fav: !!row.fav, when: row.when_used,
    sections: JSON.parse(row.sections || "[]"), ccli: row.ccli || "",
  };
}

// Rows written before entries existed come back in the legacy songIds shape for loadAll() to migrate.
function rowToLineup(row) {
  if (row.entries) return { id: row.id, name: row.name, entries: JSON.parse(row.entries), ...(row.service_date ? { date: row.service_date } : {}) };
  return { id: row.id, name: row.name, songIds: JSON.parse(row.song_ids || "[]") };
}

function rowToBackground(row) {
  // Builds the lumen-media URL with the filename in the path, not the host.
  return {
    id: row.id, name: row.name, mediaType: row.media_type, url: "lumen-media://local/" + encodeURIComponent(row.file_name),
    ...(row.for_slide ? { forSlide: true } : {}),
  };
}

function rowToDownloadedBibleTranslation(row) {
  return {
    code: row.code, language: row.language, name: row.name, license: row.license, link: row.link,
    downloadedAt: row.downloaded_at, sizeBytes: row.size_bytes,
  };
}

const SLIDE_FITS = ["fit", "fill", "stretch"];

function rowToSermon(row) {
  return {
    id: row.id, title: row.title || "", preacher: row.preacher || "", date: row.sermon_date || "", series: row.series || "",
    sections: JSON.parse(row.sections || "[]"), updatedAt: row.updated_at || 0,
    ...(SLIDE_FITS.includes(row.slide_fit) ? { slideFit: row.slide_fit } : {}),
    ...(row.template_id ? { templateId: row.template_id } : {}),
    ...(row.untouched_key ? { untouchedKey: row.untouched_key } : {}),
  };
}

module.exports = { rowToSong, rowToLineup, rowToBackground, rowToDownloadedBibleTranslation, rowToSermon };
