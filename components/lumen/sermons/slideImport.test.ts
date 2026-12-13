import { test } from "node:test";
import assert from "node:assert/strict";
import { zipSync } from "fflate";
import { comparePageNames, mimeTypeOfName, pageLabelOf, pagesInZip, readImportedPages } from "./slideImport.ts";

const bytes = (text: string) => new TextEncoder().encode(text);

test("pages sort the way people number them", () => {
  const names = ["10.png", "2.png", "1.png"].sort(comparePageNames);
  assert.deepEqual(names, ["1.png", "2.png", "10.png"]);
});

test("only supported images and videos are recognized", () => {
  assert.equal(mimeTypeOfName("Page 1.PNG"), "image/png");
  assert.equal(mimeTypeOfName("intro.mp4"), "video/mp4");
  assert.equal(mimeTypeOfName("notes.txt"), null);
  assert.equal(mimeTypeOfName("clip.mov"), null);
});

test("a Canva zip yields its pages, skipping folders and macOS metadata", () => {
  const zip = zipSync({
    "Sermon/2.png": bytes("two"), "Sermon/1.png": bytes("one"), "Sermon/readme.txt": bytes("x"),
    "__MACOSX/Sermon/._1.png": bytes("junk"), "Sermon/.DS_Store": bytes("junk"), "Sermon/3.mp4": bytes("video"),
  });
  const pages = pagesInZip(zip);
  assert.deepEqual(pages.map((page) => page.name).sort(comparePageNames), ["1.png", "2.png", "3.mp4"]);
  assert.equal(pages.find((page) => page.name === "3.mp4")?.mediaType, "video");
});

test("picked files and zips are read together in page order", async () => {
  const zipFile = new File([zipSync({ "3.png": bytes("three"), "1.png": bytes("one") })], "design.zip", { type: "application/zip" });
  const looseFile = new File([bytes("two")], "2.png", { type: "image/png" });
  const pages = await readImportedPages([zipFile, looseFile]);
  assert.deepEqual(pages.map((page) => page.name), ["1.png", "2.png", "3.png"]);
});

test("nothing usable gives a message the user can act on", async () => {
  await assert.rejects(readImportedPages([new File([bytes("x")], "notes.txt")]), /No images or videos found/);
  await assert.rejects(readImportedPages([new File([bytes("not a zip")], "broken.zip")]), /couldn't be opened/);
});

test("numbered pages are labelled by page; named ones keep their name", () => {
  assert.equal(pageLabelOf("3.png", 3), "Page 3");
  assert.equal(pageLabelOf("Welcome slide.jpg", 1), "Welcome slide");
});
