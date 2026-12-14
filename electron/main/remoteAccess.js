// Pure access rules for the phone remote: permissions, commands, addresses and key checks.

const crypto = require("node:crypto");

const REMOTE_PERMISSIONS = ["slides", "screen", "songs", "sermons", "lineups", "bible", "bibleVersion", "addSongs"];

// The permission each phone command needs.
const COMMAND_PERMISSIONS = {
  next: "slides",
  previous: "slides",
  goToSlide: "slides",
  clearScreen: "slides",
  showScreen: "slides",
  toggleBlank: "screen",
  toggleBlack: "screen",
  playSong: "songs",
  playSermon: "sermons",
  playLineupEntry: "lineups",
  playVerse: "bible",
  setTranslation: "bibleVersion",
};

// The permission each read-only browse query needs.
const QUERY_PERMISSIONS = {
  songs: "songs",
  sermons: "sermons",
  lineups: "lineups",
  bibleBooks: "bible",
  bibleChapter: "bible",
  bibleTranslations: "bibleVersion",
};

const ID_PATTERN = /^[\w:.-]{1,120}$/;

// Next/Previous, Play/Stop and Blank/Black are part of every phone remote.
const ALWAYS_ON_PERMISSIONS = ["slides", "screen"];

// Keeps only known permission names, without duplicates, always including the always-on ones.
function sanitizePermissions(permissions) {
  const requested = Array.isArray(permissions) ? permissions : [];
  return REMOTE_PERMISSIONS.filter((permission) => ALWAYS_ON_PERMISSIONS.includes(permission) || requested.includes(permission));
}

function isNonNegativeInteger(value) {
  return Number.isInteger(value) && value >= 0 && value < 100000;
}

function isTranslationCode(value) {
  return typeof value === "string" && value.length > 0 && value.length <= 80 && !/[\u0000-\u001f]/.test(value);
}

// Adds an optional Bible translation code to cleaned arguments; null when it is given but invalid.
function withOptionalTranslation(cleaned, input) {
  if (!cleaned || input.translation === undefined) return cleaned;
  return isTranslationCode(input.translation) ? { ...cleaned, translation: input.translation } : null;
}

// Validates a command's arguments; returns the cleaned arguments or null.
function cleanCommandArgs(command, args) {
  const input = args && typeof args === "object" ? args : {};
  switch (command) {
    case "next": case "previous": case "toggleBlank": case "toggleBlack": case "clearScreen": case "showScreen":
      return {};
    case "goToSlide":
      return isNonNegativeInteger(input.index) ? { index: input.index } : null;
    case "playSong":
      return typeof input.songId === "string" && ID_PATTERN.test(input.songId) ? { songId: input.songId } : null;
    case "playSermon":
      return typeof input.sermonId === "string" && ID_PATTERN.test(input.sermonId) && input.sermonId.startsWith("sermon-")
        ? { sermonId: input.sermonId } : null;
    case "playLineupEntry":
      return typeof input.lineupId === "string" && ID_PATTERN.test(input.lineupId)
        && typeof input.entryId === "string" && ID_PATTERN.test(input.entryId)
        ? { lineupId: input.lineupId, entryId: input.entryId } : null;
    case "setTranslation":
      return isTranslationCode(input.code) ? { code: input.code } : null;
    case "playVerse":
      return withOptionalTranslation(typeof input.book === "string" && input.book.length > 0 && input.book.length <= 60
        && isNonNegativeInteger(input.chapter) && isNonNegativeInteger(input.verseIndex)
        ? { book: input.book, chapter: input.chapter, verseIndex: input.verseIndex } : null, input);
    default:
      return null;
  }
}

// Returns the cleaned arguments for a read-only query, or null when invalid.
function cleanQueryParams(kind, params) {
  const input = params && typeof params === "object" ? params : {};
  switch (kind) {
    case "songs": case "sermons": case "lineups": case "bibleTranslations":
      return {};
    case "bibleBooks":
      return withOptionalTranslation({}, input);
    case "bibleChapter":
      return withOptionalTranslation(typeof input.book === "string" && input.book.length > 0 && input.book.length <= 60 && isNonNegativeInteger(input.chapter)
        ? { book: input.book, chapter: input.chapter } : null, input);
    default:
      return null;
  }
}

const MAX_SONG_TITLE_LENGTH = 120;
const MAX_SONG_LYRICS_LENGTH = 20000;

// Removes control characters other than tab and newline.
function stripControlCharacters(text) {
  return text.replace(/\r\n?/g, "\n").replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, "");
}

// Validates a song sent from a phone; returns the cleaned song or null.
function cleanSongSubmission(input) {
  if (!input || typeof input !== "object") return null;
  const { title, artist, lyrics } = input;
  if (typeof title !== "string" || typeof lyrics !== "string") return null;
  if (artist !== undefined && typeof artist !== "string") return null;
  const cleanTitle = stripControlCharacters(title).replace(/\s+/g, " ").trim();
  const cleanArtist = stripControlCharacters(artist || "").replace(/\s+/g, " ").trim();
  const cleanLyrics = stripControlCharacters(lyrics).trim();
  if (!cleanTitle || cleanTitle.length > MAX_SONG_TITLE_LENGTH) return null;
  if (cleanArtist.length > MAX_SONG_TITLE_LENGTH) return null;
  if (!cleanLyrics || cleanLyrics.length > MAX_SONG_LYRICS_LENGTH) return null;
  return { title: cleanTitle, artist: cleanArtist, lyrics: cleanLyrics };
}

// "ok", "unknown" or "forbidden" for a command under the given permissions.
// A verse sent with its translation also switches the Bible version, so it needs that permission too.
function checkCommand(command, permissions, args) {
  if (typeof command !== "string" || !Object.hasOwn(COMMAND_PERMISSIONS, command)) return "unknown";
  const required = COMMAND_PERMISSIONS[command];
  if (!permissions.includes(required)) return "forbidden";
  const switchesTranslation = command === "playVerse" && args && typeof args === "object" && args.translation !== undefined;
  return switchesTranslation && !permissions.includes(COMMAND_PERMISSIONS.setTranslation) ? "forbidden" : "ok";
}

// Reading another Bible version than the one on screen needs the version permission, like switching to it.
function checkQuery(kind, permissions, params) {
  if (typeof kind !== "string" || !Object.hasOwn(QUERY_PERMISSIONS, kind)) return "unknown";
  if (!permissions.includes(QUERY_PERMISSIONS[kind])) return "forbidden";
  const namesTranslation = params && typeof params === "object" && params.translation !== undefined;
  return namesTranslation && !permissions.includes(COMMAND_PERMISSIONS.setTranslation) ? "forbidden" : "ok";
}

// True for loopback and private-network (RFC 1918 / link-local / IPv6 ULA) addresses.
function isPrivateAddress(address) {
  if (typeof address !== "string") return false;
  const ip = address.startsWith("::ffff:") ? address.slice(7) : address;
  if (ip === "::1" || ip.startsWith("127.")) return true;
  if (/^10\./.test(ip) || /^192\.168\./.test(ip) || /^169\.254\./.test(ip)) return true;
  const match = /^172\.(\d+)\./.exec(ip);
  if (match && Number(match[1]) >= 16 && Number(match[1]) <= 31) return true;
  return /^f[cd][0-9a-f]{2}:/i.test(ip) || /^fe80:/i.test(ip);
}

const VIRTUAL_ADAPTER_PATTERN = /vethernet|virtualbox|vmware|vbox|hyper-v|wsl|docker|loopback|tailscale|zerotier|bluetooth/i;
const WIFI_ADAPTER_PATTERN = /wi-?fi|wlan|wireless/i;
const HOTSPOT_ADDRESS = "192.168.137.1";

// Lists the laptop's LAN IPv4 addresses, best first (Wi-Fi, then hotspot, then the rest).
function pickLanAddresses(networkInterfaces) {
  const candidates = [];
  for (const [adapterName, addresses] of Object.entries(networkInterfaces || {})) {
    if (VIRTUAL_ADAPTER_PATTERN.test(adapterName) && !(addresses || []).some((entry) => entry.address === HOTSPOT_ADDRESS)) continue;
    for (const entry of addresses || []) {
      const isIpv4 = entry.family === "IPv4" || entry.family === 4;
      if (!isIpv4 || entry.internal || !isPrivateAddress(entry.address) || entry.address.startsWith("169.254.")) continue;
      const rank = WIFI_ADAPTER_PATTERN.test(adapterName) ? 0 : entry.address === HOTSPOT_ADDRESS ? 1 : 2;
      candidates.push({ address: entry.address, adapterName, rank });
    }
  }
  return candidates
    .sort((first, second) => first.rank - second.rank)
    .map(({ address, adapterName }) => ({ address, adapterName }));
}

// Constant-time comparison of two secret strings.
function secretsMatch(provided, expected) {
  if (typeof provided !== "string" || typeof expected !== "string") return false;
  const providedBuffer = Buffer.from(provided);
  const expectedBuffer = Buffer.from(expected);
  if (providedBuffer.length !== expectedBuffer.length) return false;
  return crypto.timingSafeEqual(providedBuffer, expectedBuffer);
}

function createSecret() {
  return crypto.randomBytes(16).toString("hex");
}

module.exports = {
  REMOTE_PERMISSIONS, COMMAND_PERMISSIONS, QUERY_PERMISSIONS,
  sanitizePermissions, cleanCommandArgs, cleanQueryParams, checkCommand, checkQuery, cleanSongSubmission,
  isPrivateAddress, pickLanAddresses, secretsMatch, createSecret,
};
