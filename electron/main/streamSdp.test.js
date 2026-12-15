const test = require("node:test");
const assert = require("node:assert/strict");
const { cleanSdp, withLanAddress } = require("./streamSdp.js");

const OFFER = "v=0\r\no=- 1 2 IN IP4 127.0.0.1\r\ns=-\r\nm=video 9 UDP/TLS/RTP/SAVPF 96\r\na=recvonly\r\n";

test("a video offer is accepted", () => {
  assert.equal(cleanSdp(OFFER), OFFER);
});

test("anything that isn't a video offer is refused", () => {
  assert.equal(cleanSdp(null), null);
  assert.equal(cleanSdp({ sdp: OFFER }), null);
  assert.equal(cleanSdp("hello"), null);
  assert.equal(cleanSdp("v=0\r\nm=audio 9 UDP/TLS/RTP/SAVPF 111\r\n"), null);
  assert.equal(cleanSdp(OFFER + "a=x\r\n".repeat(5000)), null);
});

test("hidden .local names become the address the phone used", () => {
  const answer = "a=candidate:1 1 udp 2113937151 6f1c2d3e-aaaa-bbbb-cccc-1234567890ab.local 53124 typ host generation 0\r\n"
    + "a=candidate:2 1 udp 2113937151 192.168.1.20 53125 typ host generation 0\r\n";
  const fixed = withLanAddress(answer, "::ffff:192.168.1.7");
  assert.match(fixed, /a=candidate:1 1 udp 2113937151 192\.168\.1\.7 53124 typ host/);
  assert.match(fixed, /a=candidate:2 1 udp 2113937151 192\.168\.1\.20 53125 typ host/);
});

test("an unknown address leaves the description alone", () => {
  const answer = "a=candidate:1 1 udp 1 6f1c2d3e-aaaa-bbbb-cccc-1234567890ab.local 53124 typ host\r\n";
  assert.equal(withLanAddress(answer, undefined), answer);
  assert.equal(withLanAddress(answer, "fe80::1"), answer);
});
