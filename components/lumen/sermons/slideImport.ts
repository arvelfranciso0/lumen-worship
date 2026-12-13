import { unzipSync } from "fflate";

// One page of an imported design, ready to be stored as a slide background.
export type ImportedPage = { name: string; mediaType: "image" | "video"; mimeType: string; data: Blob };

const MIME_TYPES: Record<string, string> = {
  png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", webp: "image/webp", gif: "image/gif",
  mp4: "video/mp4", m4v: "video/mp4", webm: "video/webm",
};

export const SLIDE_IMPORT_ACCEPT = ".zip,image/png,image/jpeg,image/webp,image/gif,video/mp4,video/webm";

function extensionOf(fileName: string): string {
  return fileName.split(".").pop()?.toLowerCase() ?? "";
}

export function mimeTypeOfName(fileName: string): string | null {
  return MIME_TYPES[extensionOf(fileName)] ?? null;
}

function baseNameOf(path: string): string {
  return path.split(/[\\/]/).pop() ?? path;
}

// Orders pages the way people number them: "2.png" before "10.png".
export function comparePageNames(nameA: string, nameB: string): number {
  return nameA.localeCompare(nameB, undefined, { numeric: true, sensitivity: "base" });
}

function pageOf(name: string, data: Blob | Uint8Array, typeHint = ""): ImportedPage | null {
  const mimeType = Object.values(MIME_TYPES).includes(typeHint) ? typeHint : mimeTypeOfName(name);
  if (!mimeType) return null;
  const blob = data instanceof Blob ? data : new Blob([new Uint8Array(data)], { type: mimeType });
  return { name: baseNameOf(name), mediaType: mimeType.startsWith("video/") ? "video" : "image", mimeType, data: blob };
}

// Reads the images and videos inside a zip, skipping folders and macOS metadata.
export function pagesInZip(zipBytes: Uint8Array): ImportedPage[] {
  const entries = unzipSync(zipBytes, {
    filter: (entry) => !entry.name.endsWith("/") && !entry.name.startsWith("__MACOSX/") && !baseNameOf(entry.name).startsWith("."),
  });
  return Object.entries(entries).flatMap(([name, bytes]) => {
    const page = pageOf(name, bytes);
    return page ? [page] : [];
  });
}

// Every page in the picked files and zips, in page order; throws an Error fit to show the user.
export async function readImportedPages(files: File[]): Promise<ImportedPage[]> {
  const pages: ImportedPage[] = [];
  for (const file of files) {
    if (extensionOf(file.name) === "zip" || file.type === "application/zip" || file.type === "application/x-zip-compressed") {
      try {
        pages.push(...pagesInZip(new Uint8Array(await file.arrayBuffer())));
      } catch {
        throw new Error("“" + file.name + "” couldn't be opened. Download it again from Canva and try once more.");
      }
      continue;
    }
    const page = pageOf(file.name, file, file.type);
    if (page) pages.push(page);
  }
  if (pages.length === 0) throw new Error("No images or videos found. Pick PNG, JPG, MP4 files, or the ZIP Canva downloads.");
  return pages.sort((pageA, pageB) => comparePageNames(pageA.name, pageB.name));
}

// "Page 3" for a numbered export like "3.png"; otherwise the file's name without its extension.
export function pageLabelOf(fileName: string, pageNumber: number): string {
  const stem = fileName.replace(/\.[^.]+$/, "").trim();
  return !stem || /^\d+$/.test(stem) ? "Page " + pageNumber : stem.slice(0, 60);
}
