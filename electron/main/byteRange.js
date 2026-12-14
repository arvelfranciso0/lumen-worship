// Byte ranges and content types for files served over the lumen-media protocol.

const IMAGE_SUBTYPES = new Set(["jpeg", "jpg", "png", "gif", "webp", "avif", "bmp", "svg+xml"]);
const VIDEO_SUBTYPES = new Set(["mp4", "webm", "ogg", "quicktime", "x-matroska", "x-m4v", "x-msvideo", "mpeg"]);

// The MIME type of a stored background, from the subtype its file name ends with.
function mediaContentType(fileName) {
  const subtype = String(fileName).split(".").pop().toLowerCase();
  if (IMAGE_SUBTYPES.has(subtype)) return "image/" + subtype;
  if (VIDEO_SUBTYPES.has(subtype)) return "video/" + subtype;
  return "application/octet-stream";
}

// Reads a "bytes=start-end" Range header: null for the whole file, "invalid" when it can't be served.
function parseByteRange(header, size) {
  if (!header) return null;
  const match = /^bytes=(\d*)-(\d*)$/.exec(String(header).trim());
  if (!match || (match[1] === "" && match[2] === "")) return "invalid";
  let start;
  let end;
  if (match[1] === "") {
    const suffixLength = Number(match[2]);
    if (suffixLength === 0) return "invalid";
    start = Math.max(0, size - suffixLength);
    end = size - 1;
  } else {
    start = Number(match[1]);
    end = match[2] === "" ? size - 1 : Math.min(Number(match[2]), size - 1);
  }
  if (start >= size || start > end) return "invalid";
  return { start, end };
}

module.exports = { mediaContentType, parseByteRange };
