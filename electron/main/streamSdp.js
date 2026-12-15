// Checks and adjusts the WebRTC session descriptions that carry the audience screen to phones as live video.

const MAX_SDP_LENGTH = 20000;

// A phone's offer, or null when it isn't a session description.
function cleanSdp(value) {
  if (typeof value !== "string" || value.length > MAX_SDP_LENGTH || !value.startsWith("v=0")) return null;
  return /\r?\nm=video /.test(value) ? value : null;
}

// Swaps hidden ".local" names for the address the phone reached this computer on.
function withLanAddress(sdp, address) {
  const lanAddress = typeof address === "string" ? address.replace(/^::ffff:/, "") : "";
  if (!/^\d{1,3}(\.\d{1,3}){3}$/.test(lanAddress)) return sdp;
  return sdp.replace(/^(a=candidate:\S+ \d+ \S+ \d+) [0-9a-f-]+\.local /gim, "$1 " + lanAddress + " ");
}

module.exports = { cleanSdp, withLanAddress };
