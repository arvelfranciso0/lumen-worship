// The lumen-media protocol, used to serve uploaded background files to renderers.

const fs = require("node:fs");
const { Readable } = require("node:stream");
const { protocol } = require("electron");
const { resolveWithinDir } = require("../fsSecurity.js");
const { mediaContentType, parseByteRange } = require("./byteRange.js");

// Registers the lumen-media scheme for serving uploaded background files.
function registerMediaProtocolScheme() {
  protocol.registerSchemesAsPrivileged([
    {
      scheme: "lumen-media",
      // Required for crossOrigin="anonymous" video loads to succeed.
      privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true, corsEnabled: true },
    },
  ]);
}

// Serves files with byte-range support, so videos can seek and loop without reloading the whole file.
function registerMediaProtocolHandler(backgroundsDir) {
  protocol.handle("lumen-media", async (request) => {
    // Extracts the filename from the request URL's pathname.
    const fileName = decodeURIComponent(new URL(request.url).pathname.replace(/^\//, ""));
    // Rejects a resolved path that escapes backgroundsDir.
    const resolvedPath = resolveWithinDir(backgroundsDir, fileName);
    if (!resolvedPath) return new Response(null, { status: 403 });
    let size;
    try {
      const stats = await fs.promises.stat(resolvedPath);
      if (!stats.isFile()) return new Response(null, { status: 404 });
      size = stats.size;
    } catch {
      return new Response(null, { status: 404 });
    }
    const headers = {
      "Content-Type": mediaContentType(fileName), "Accept-Ranges": "bytes", "Access-Control-Allow-Origin": "*",
    };
    const range = parseByteRange(request.headers.get("Range"), size);
    if (range === "invalid") {
      return new Response(null, { status: 416, headers: { ...headers, "Content-Range": "bytes */" + size } });
    }
    const { start, end } = range ?? { start: 0, end: size - 1 };
    const body = size === 0 ? null : Readable.toWeb(fs.createReadStream(resolvedPath, { start, end }));
    return new Response(body, {
      status: range ? 206 : 200,
      headers: {
        ...headers, "Content-Length": String(size === 0 ? 0 : end - start + 1),
        ...(range ? { "Content-Range": "bytes " + start + "-" + end + "/" + size } : {}),
      },
    });
  });
}

module.exports = { registerMediaProtocolScheme, registerMediaProtocolHandler };
