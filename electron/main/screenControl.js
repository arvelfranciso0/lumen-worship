// Which phone controls the screen, the Up next queue, and take-over requests.

const crypto = require("node:crypto");

const DEFAULT_IDLE_RELEASE_MS = 5 * 60 * 1000;
// How long an unanswered take-over request keeps other phones from asking.
const REQUEST_HOLD_MS = 30 * 1000;
const MAX_UP_NEXT = 20;
// One phone's share of Up next, so it can't fill the list for the others.
const MAX_UP_NEXT_PER_PHONE = 5;

// Commands a phone may queue in Up next instead of sending them live.
const QUEUEABLE_COMMANDS = new Set(["playSong", "playSermon", "playLineupEntry", "playVerse"]);

function createScreenControl({ idleReleaseMs = DEFAULT_IDLE_RELEASE_MS, now = Date.now } = {}) {
  // null, or { kind: "phone", pairingId }.
  let owner = null;
  let lastActiveAt = 0;
  let upNext = [];
  // { pairingId, requestedAt } when a phone has asked the controlling phone for the screen.
  let request = null;

  const isPhoneOwner = (pairingId) => owner?.kind === "phone" && owner.pairingId === pairingId;

  // Frees the screen when the controlling phone has been idle too long; returns true if it did.
  function expireIfIdle() {
    if (owner?.kind !== "phone" || now() - lastActiveAt < idleReleaseMs) return false;
    owner = null;
    request = null;
    return true;
  }

  function giveTo(pairingId) {
    owner = { kind: "phone", pairingId };
    lastActiveAt = now();
    if (request?.pairingId === pairingId) request = null;
  }

  // True when this phone may change the screen now; an uncontrolled screen goes to the first phone that acts.
  function claimFor(pairingId) {
    expireIfIdle();
    if (owner === null) {
      giveTo(pairingId);
      return true;
    }
    if (isPhoneOwner(pairingId)) {
      lastActiveAt = now();
      return true;
    }
    return false;
  }

  function releaseBy(pairingId) {
    if (!isPhoneOwner(pairingId)) return false;
    owner = null;
    request = null;
    return true;
  }

  // Forgets a phone that logged out, was disconnected, paused or deleted.
  function forgetPhone(pairingId, { dropQueued = false } = {}) {
    let changed = releaseBy(pairingId);
    if (request?.pairingId === pairingId) {
      request = null;
      changed = true;
    }
    if (dropQueued) {
      const before = upNext.length;
      upNext = upNext.filter((item) => item.pairingId !== pairingId);
      changed = changed || upNext.length !== before;
    }
    return changed;
  }

  function releaseScreen() {
    owner = null;
    request = null;
  }

  // Asks for the screen: "granted" when nobody controls it, "busy" while another phone's request waits, otherwise "requested".
  function requestControl(pairingId) {
    expireIfIdle();
    if (owner === null) {
      giveTo(pairingId);
      return "granted";
    }
    if (isPhoneOwner(pairingId)) return "granted";
    // A request still waiting for its answer isn't pushed aside by another phone.
    if (request && request.pairingId !== pairingId && now() - request.requestedAt < REQUEST_HOLD_MS) return "busy";
    request = { pairingId, requestedAt: now() };
    return "requested";
  }

  // The controlling phone (or the laptop) allows or denies the pending request.
  function answerRequest(allow) {
    if (!request) return false;
    if (allow) giveTo(request.pairingId);
    request = null;
    return true;
  }

  function enqueue(pairingId, command, args, description) {
    if (!QUEUEABLE_COMMANDS.has(command)) return null;
    if (upNext.length >= MAX_UP_NEXT) return null;
    if (upNext.filter((entry) => entry.pairingId === pairingId).length >= MAX_UP_NEXT_PER_PHONE) return null;
    const item = { id: crypto.randomBytes(6).toString("hex"), pairingId, command, args, description, queuedAt: now() };
    upNext.push(item);
    return item;
  }

  function removeQueued(itemId) {
    const item = upNext.find((entry) => entry.id === itemId) ?? null;
    if (item) upNext = upNext.filter((entry) => entry.id !== itemId);
    return item;
  }

  const canQueue = (command) => QUEUEABLE_COMMANDS.has(command);

  function reset() {
    owner = null;
    upNext = [];
    request = null;
  }

  return {
    claimFor, releaseBy, forgetPhone, giveTo, releaseScreen, requestControl, answerRequest,
    enqueue, removeQueued, expireIfIdle, reset, isPhoneOwner, canQueue,
    getOwner: () => owner,
    getUpNext: () => upNext,
    getRequest: () => request,
    idleReleaseMinutes: Math.round(idleReleaseMs / 60000),
  };
}

module.exports = { createScreenControl, QUEUEABLE_COMMANDS };
