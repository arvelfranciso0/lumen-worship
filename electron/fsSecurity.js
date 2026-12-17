// Shared filesystem safety helpers for the Electron main process.

const path = require("node:path");
const crypto = require("node:crypto");

// Strips a value down to safe filename characters.
function sanitizeFileNameSegment(value) {
  const sanitized = String(value).replace(/[^a-zA-Z0-9_-]/g, "_");
  return sanitized || "translation";
}

// A file name for a translation code; codes that only differ in unsafe characters still get different files.
function translationFileStem(code) {
  const sanitized = sanitizeFileNameSegment(code);
  if (sanitized === String(code)) return sanitized;
  return sanitized + "-" + crypto.createHash("sha256").update(String(code)).digest("hex").slice(0, 8);
}

// Returns null if the resolved path escapes dir.
function resolveWithinDir(dir, fileName) {
  const resolvedDir = path.resolve(dir);
  const resolved = path.resolve(dir, fileName);
  if (resolved !== resolvedDir && !resolved.startsWith(resolvedDir + path.sep)) return null;
  return resolved;
}

module.exports = { resolveWithinDir, sanitizeFileNameSegment, translationFileStem };
