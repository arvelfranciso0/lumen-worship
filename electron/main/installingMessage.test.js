const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { markInstalling, findRunningInstall } = require("./installingMessage.js");

const UPDATE = { version: "2.0.0", installerName: "Lumen Setup 2.0.0.exe", reopens: false };

function tempDir(testContext) {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "lumen-installing-"));
  testContext.after(() => fs.rmSync(directory, { recursive: true, force: true }));
  return directory;
}

test("an older copy opened while the installer runs finds the update", (testContext) => {
  const directory = tempDir(testContext);
  markInstalling(directory, UPDATE);
  assert.deepEqual(findRunningInstall(directory, "1.0.0", () => true), UPDATE);
});

test("the updated copy opens normally and forgets the update", (testContext) => {
  const directory = tempDir(testContext);
  markInstalling(directory, UPDATE);
  assert.equal(findRunningInstall(directory, "2.0.0", () => true), null);
  assert.deepEqual(fs.readdirSync(directory), []);
});

test("an install that stopped doesn't keep the older copy from opening", (testContext) => {
  const directory = tempDir(testContext);
  markInstalling(directory, UPDATE);
  assert.equal(findRunningInstall(directory, "1.0.0", () => false), null);
});

test("no update, a damaged file or an odd installer name opens normally", (testContext) => {
  const directory = tempDir(testContext);
  assert.equal(findRunningInstall(directory, "1.0.0", () => true), null);
  fs.writeFileSync(path.join(directory, "update-installing.json"), "{oops");
  assert.equal(findRunningInstall(directory, "1.0.0", () => true), null);
  markInstalling(directory, { ...UPDATE, installerName: "..\\other.exe" });
  assert.equal(findRunningInstall(directory, "1.0.0", () => true), null);
});
