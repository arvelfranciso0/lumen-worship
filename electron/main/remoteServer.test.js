const { test } = require("node:test");
const assert = require("node:assert/strict");
const net = require("node:net");
const { createRemoteServer } = require("./remoteServer.js");

const SCREEN = { id: "abc123", key: "0123456789abcdef0123456789abcdef", name: "Band", background: "#000000", elements: [] };

function makeServer() {
  const sent = [];
  const operatorWindow = { isDestroyed: () => false, webContents: { send: (channel, payload) => sent.push({ channel, payload }) } };
  return { server: createRemoteServer({ getOperatorWindow: () => operatorWindow }), sent };
}

// Sends a raw request line and resolves with the response's status line.
function rawRequest(port, requestLine) {
  return new Promise((resolve, reject) => {
    const socket = net.connect(port, "127.0.0.1", () => socket.write(requestLine + "\r\nHost: x\r\nConnection: close\r\n\r\n"));
    socket.once("data", (chunk) => { resolve(String(chunk).split("\r\n")[0]); socket.destroy(); });
    socket.once("error", reject);
  });
}

test("a malformed request URL is refused instead of throwing", async () => {
  const { server } = makeServer();
  server.setStageScreens([SCREEN]);
  const { port } = new URL(await server.stageLocalUrl(SCREEN.id));
  try {
    assert.match(await rawRequest(Number(port), "GET // HTTP/1.1"), /400/);
    assert.match(await rawRequest(Number(port), "GET /stage HTTP/1.1"), /200/);
  } finally {
    await server.shutdown();
  }
});

test("status changes made together reach the operator as one up-to-date message", async () => {
  const { server, sent } = makeServer();
  server.setStageScreens([SCREEN]);
  server.setStageScreens([SCREEN, { ...SCREEN, id: "def456" }]);
  await server.setAddress(null);
  const statuses = sent.filter((entry) => entry.channel === "remote:status");
  assert.equal(statuses.length, 1);
  assert.deepEqual(statuses[0].payload.stageScreens.map((entry) => entry.id), ["abc123", "def456"]);
});
