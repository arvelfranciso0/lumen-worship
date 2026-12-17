// Stage screen page: shows the live slide for the worship team, laid out by the operator.
(function () {
  "use strict";

  const canvas = document.getElementById("canvas");
  const statusBox = document.getElementById("status");
  const hint = document.getElementById("hint");
  const [screenId, screenKey] = decodeURIComponent(location.hash.slice(1)).split(".");
  // A livestream overlay for OBS: transparent, and never shows status text on the stream.
  const overlayPage = new URLSearchParams(location.search).has("overlay");
  if (overlayPage) document.documentElement.classList.add("overlay");
  // On this computer an overlay moves to Lumen's own page, which also shows the full slide.
  if (overlayPage && /^(127\.0\.0\.1|localhost)$/.test(location.hostname) && screenId && screenKey) {
    location.replace("/slide?id=" + encodeURIComponent(screenId) + "&key=" + encodeURIComponent(screenKey));
    return;
  }

  // Font stacks for overlays; keep in step with OVERLAY_FONTS in components/lumen/stage/stageLayout.ts.
  const OVERLAY_FONTS = {
    sans: 'system-ui, "Segoe UI", Roboto, Arial, sans-serif',
    serif: 'Georgia, "Times New Roman", serif',
    condensed: '"Bahnschrift SemiCondensed", "Arial Narrow", "Roboto Condensed", sans-serif',
    rounded: '"Arial Rounded MT Bold", "Nunito", "Segoe UI", sans-serif',
  };

  let layout = null;
  let state = null;
  let source = null;
  let reconnectTimer = null;
  let stopped = false;
  // How long the stream may be gone before the page stops claiming to follow the service.
  const STALE_AFTER_MS = 5000;
  let staleTimer = null;

  function markLive() {
    clearTimeout(staleTimer);
    staleTimer = null;
    document.body.classList.remove("stale");
  }

  function markLostSoon() {
    if (staleTimer || document.body.classList.contains("stale")) return;
    staleTimer = setTimeout(() => {
      staleTimer = null;
      document.body.classList.add("stale");
    }, STALE_AFTER_MS);
  }
  // Lumen's clock minus this device's, so the countdown is right even if this device's clock is off.
  let clockOffset = 0;

  function showStatus(text) {
    statusBox.textContent = text;
    statusBox.hidden = !text || overlayPage;
  }

  // Splits a lyric line into words with chords on top; keep in step with components/lumen/stage/chordPieces.ts.
  function chordPieces(text, chords) {
    const sorted = chords.slice().sort((first, second) => first.at - second.at);
    const spans = [];
    if (sorted.length === 0 || sorted[0].at > 0) spans.push({ chord: "", text: text.slice(0, sorted.length ? sorted[0].at : text.length) });
    sorted.forEach((mark, markIndex) => {
      const end = markIndex + 1 < sorted.length ? sorted[markIndex + 1].at : text.length;
      spans.push({ chord: mark.chord, text: text.slice(mark.at, Math.max(mark.at, end)) });
    });
    const pieces = [];
    for (const span of spans) {
      let chord = span.chord;
      const parts = span.text.split(/(\s+)/);
      parts.forEach((part, partIndex) => {
        if (/^\s+$/.test(part)) {
          if (chord) {
            pieces.push({ kind: "word", chord, text: "" });
            chord = "";
          }
          pieces.push({ kind: "space" });
          return;
        }
        if (part === "" && !(chord && partIndex === parts.length - 1)) return;
        pieces.push({ kind: "word", chord, text: part });
        chord = "";
      });
    }
    return pieces;
  }

  function makeElement(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  // One lyric line; with chords, words are grouped so a line only wraps at spaces.
  function renderLine(line, withChords) {
    const chords = withChords ? line.chords : [];
    if (chords.length === 0) return makeElement("div", "line", line.text || " ");
    const lineNode = makeElement("div", "line with-chords");
    let group = null;
    for (const piece of chordPieces(line.text, chords)) {
      if (piece.kind === "space") {
        group = null;
        lineNode.appendChild(document.createTextNode(" "));
        continue;
      }
      if (!group) {
        group = makeElement("span");
        group.style.whiteSpace = "nowrap";
        lineNode.appendChild(group);
      }
      const pieceNode = makeElement("span", "piece");
      pieceNode.appendChild(makeElement("span", "chord", piece.chord || " "));
      pieceNode.appendChild(makeElement("span", "word", piece.text));
      group.appendChild(pieceNode);
    }
    return lineNode;
  }

  function renderLyrics(node, slide, withChords) {
    if (!slide) return;
    for (const line of slide.lines) node.appendChild(renderLine(line, withChords));
  }

  function clockText() {
    return new Date().toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  }

  // Countdown text and colour; keep in step with components/lumen/stage/stageTimer.ts.
  function timerRemaining() {
    const timer = state && state.timer;
    if (!timer) return null;
    return timer.endsAt === null ? timer.remainingMs : timer.endsAt - (Date.now() + clockOffset);
  }

  function formatTimer(remainingMs) {
    const over = remainingMs < 0;
    const totalSeconds = over ? Math.floor(-remainingMs / 1000) : Math.ceil(remainingMs / 1000);
    const hours = Math.floor(totalSeconds / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    const seconds = String(totalSeconds % 60).padStart(2, "0");
    const text = hours > 0 ? hours + ":" + String(minutes).padStart(2, "0") + ":" + seconds : minutes + ":" + seconds;
    return over && totalSeconds > 0 ? "-" + text : text;
  }

  function timerColor(remainingMs, element) {
    if (remainingMs <= 0) return "#f87171";
    return remainingMs <= 60000 ? "#facc15" : element.color;
  }

  function fillTimer(node, element) {
    const remaining = timerRemaining();
    node.textContent = remaining === null ? "" : formatTimer(remaining);
    node.style.color = remaining === null ? element.color : timerColor(remaining, element);
  }

  function fillElement(node, element) {
    const current = state && state.current;
    const next = state && state.next;
    switch (element.kind) {
      case "currentLyrics": renderLyrics(node, current, element.chords); break;
      case "nextLyrics": renderLyrics(node, next, element.chords); break;
      case "section": node.textContent = current ? current.label : ""; break;
      case "nextSection": node.textContent = next ? "Next: " + next.label : ""; break;
      case "songInfo": node.textContent = state ? [state.songTitle, state.songKey].filter(Boolean).join(" · ") : ""; break;
      case "nextSong": node.textContent = state && state.nextSong ? "Up next: " + state.nextSong : ""; break;
      case "clock": node.textContent = clockText(); break;
      case "timer": fillTimer(node, element); break;
      case "message": node.textContent = state ? state.message : ""; break;
      case "notes": node.textContent = state ? state.notes : ""; break;
      case "verse": renderLyrics(node, current, false); break;
      case "reference": node.textContent = state ? state.songTitle : ""; break;
    }
  }

  // Shrinks an element's text until it fits its box, starting from its chosen size.
  function fitText(node, element) {
    const maxSize = (canvas.clientHeight * element.fontSize) / 100;
    let size = maxSize;
    node.style.fontSize = size + "px";
    while ((node.scrollHeight > node.clientHeight + 1 || node.scrollWidth > node.clientWidth + 1) && size > maxSize * 0.3) {
      size *= 0.92;
      node.style.fontSize = size + "px";
    }
  }

  // Text shadow for an overlay's words; keep in step with overlayTextShadow in components/lumen/stage/stageLayout.ts.
  function overlayTextShadow(overlay) {
    const shadows = [];
    if (overlay.outline) {
      for (const [offsetX, offsetY] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]]) {
        shadows.push(offsetX * 0.045 + "em " + offsetY * 0.045 + "em 0 #000");
      }
    }
    if (overlay.shadow) shadows.push("0 0.06em 0.28em rgba(0, 0, 0, 0.85)");
    return shadows.join(", ") || "none";
  }

  function hexToRgba(hex, opacity) {
    const value = parseInt(hex.slice(1), 16);
    return "rgba(" + (value >> 16) + ", " + ((value >> 8) & 255) + ", " + (value & 255) + ", " + opacity + ")";
  }

  // Which content each overlay piece is for; keep in step with OVERLAY_PIECE_GROUPS in components/lumen/stage/stageLayout.ts.
  const PIECE_CONTENT = {
    currentLyrics: "song", songInfo: "song", verse: "bible", reference: "bible",
  };
  const WORD_PIECES = new Set(["currentLyrics", "verse"]);

  // An overlay piece with nothing to say, or for another kind of content, is left out so its bar doesn't show on the stream.
  function overlayPieceEmpty(element) {
    const current = state && state.current;
    const content = PIECE_CONTENT[element.kind];
    // A Lumen that doesn't say what is live is showing a song.
    if (content && content !== ((state && state.contentKind) || "song")) return true;
    if (WORD_PIECES.has(element.kind)) return !current || current.lines.every((line) => !line.text.trim());
    if (element.kind === "section") return !current || !current.label;
    return !(state && state.songTitle);
  }

  function drawElements(layer) {
    const overlay = layout.kind === "overlay" ? layout.overlay : null;
    for (const element of layout.elements) {
      if (overlay && overlayPieceEmpty(element)) continue;
      const node = makeElement("div", "element " + element.kind);
      node.dataset.kind = element.kind;
      Object.assign(node.style, {
        left: element.x + "%", top: element.y + "%", width: element.w + "%", height: element.h + "%",
        color: element.color, textAlign: element.align,
      });
      if (element.kind === "message") node.style.justifyContent = { left: "flex-start", center: "center", right: "flex-end" }[element.align];
      if (overlay) {
        node.style.fontFamily = OVERLAY_FONTS[overlay.font] || OVERLAY_FONTS.sans;
        node.style.textShadow = overlayTextShadow(overlay);
        if (element.box) {
          node.classList.add("has-box");
          node.style.background = hexToRgba(element.box.color, element.box.opacity);
        }
      }
      fillElement(node, element);
      layer.appendChild(node);
      fitText(node, element);
    }
  }

  // What an overlay shows; a change fades, a redraw of the same words doesn't.
  let overlaySignature = null;

  function renderOverlay() {
    const signature = JSON.stringify([layout, state && state.current, state && state.songTitle, state && state.hidden]);
    const changed = signature !== overlaySignature;
    overlaySignature = signature;
    const fadeMs = layout.overlay.fadeMs;
    const previousLayers = [...canvas.children];
    const layer = makeElement("div", "layer");
    canvas.appendChild(layer);
    if (!(state && state.hidden)) drawElements(layer);
    if (!changed || fadeMs === 0) {
      for (const previous of previousLayers) previous.remove();
      return;
    }
    const transition = "opacity " + fadeMs + "ms ease";
    layer.style.opacity = "0";
    layer.style.transition = transition;
    for (const previous of previousLayers) {
      previous.style.transition = transition;
      previous.style.opacity = "0";
      setTimeout(() => previous.remove(), fadeMs + 50);
    }
    void layer.offsetWidth;
    layer.style.opacity = "1";
  }

  function render() {
    if (layout && layout.kind === "overlay") {
      document.body.style.background = "transparent";
      renderOverlay();
      return;
    }
    canvas.replaceChildren();
    if (!layout) return;
    // Blanked by the operator: plain black until it is shown again.
    if (layout.blanked) {
      document.body.style.background = "#000";
      return;
    }
    document.body.style.background = layout.background;
    const layer = makeElement("div", "layer");
    canvas.appendChild(layer);
    drawElements(layer);
  }

  // Draws once per frame, however many updates arrive.
  let renderQueued = false;
  function scheduleRender() {
    if (renderQueued) return;
    renderQueued = true;
    requestAnimationFrame(() => {
      renderQueued = false;
      render();
    });
  }

  function updateClock() {
    if (!layout) return;
    const clockElement = layout.elements.find((element) => element.kind === "clock");
    const node = canvas.querySelector('[data-kind="clock"]');
    const text = clockText();
    if (!clockElement || !node || node.textContent === text) return;
    node.textContent = text;
    fitText(node, clockElement);
  }

  // Redraws the countdown several times a second while it runs; refits only when its length changes.
  function updateTimer() {
    if (!layout || !state || !state.timer || state.timer.endsAt === null || document.body.classList.contains("stale")) return;
    const timerElement = layout.elements.find((element) => element.kind === "timer");
    const node = canvas.querySelector('[data-kind="timer"]');
    if (!timerElement || !node) return;
    const previousLength = node.textContent.length;
    fillTimer(node, timerElement);
    if (node.textContent.length !== previousLength) fitText(node, timerElement);
  }

  function scheduleReconnect() {
    if (stopped || reconnectTimer) return;
    reconnectTimer = setTimeout(() => {
      reconnectTimer = null;
      connect();
    }, 3000);
  }

  // A refused stream gives no reason, so asks once: a link Lumen no longer accepts stops here instead of retrying forever.
  function checkLinkThenReconnect() {
    const probe = new AbortController();
    const query = "id=" + encodeURIComponent(screenId || "") + "&key=" + encodeURIComponent(screenKey || "");
    fetch("/stage/events?" + query, { signal: probe.signal }).then((response) => {
      probe.abort();
      // OBS keeps an overlay open across Lumen restarts, so it never gives up.
      if (response.status !== 401 || overlayPage) return scheduleReconnect();
      stopped = true;
      showStatus("This link no longer works. Copy it again from Lumen.");
    }).catch(scheduleReconnect);
  }

  function connect() {
    if (source) source.close();
    const query = "id=" + encodeURIComponent(screenId || "") + "&key=" + encodeURIComponent(screenKey || "");
    source = new EventSource("/stage/events?" + query);
    source.addEventListener("open", () => { showStatus(""); markLive(); });
    source.addEventListener("layout", (event) => {
      layout = JSON.parse(event.data);
      document.title = layout.name + " · Lumen";
      scheduleRender();
    });
    source.addEventListener("state", (event) => {
      state = JSON.parse(event.data);
      markLive();
      if (typeof state.serverNow === "number") clockOffset = state.serverNow - Date.now();
      scheduleRender();
    });
    source.addEventListener("ended", (event) => {
      const { reason } = JSON.parse(event.data);
      if (reason === "removed") {
        stopped = true;
        source.close();
        layout = null;
        render();
        showStatus("This stage screen was deleted in Lumen.");
        return;
      }
      if (reason === "replaced") {
        stopped = true;
        source.close();
        showStatus("Too many devices are showing this stage screen. Reload this page to show it here.");
        return;
      }
      showStatus("Lumen stopped sharing. Waiting for it to come back…");
      markLostSoon();
    });
    source.addEventListener("error", () => {
      if (stopped) return;
      // Words from a show that has stopped must not stay on the stream.
      if (overlayPage && state) {
        state = null;
        scheduleRender();
      }
      showStatus("Can't reach Lumen. Retrying…");
      markLostSoon();
      if (source.readyState === EventSource.CLOSED) checkLinkThenReconnect();
    });
  }

  if (!screenId || !screenKey) {
    showStatus("This link is incomplete. Copy it again from Lumen.");
  } else {
    connect();
  }

  setInterval(updateClock, 10000);
  setInterval(updateTimer, 250);
  window.addEventListener("resize", scheduleRender);
  document.addEventListener("dblclick", () => {
    if (document.fullscreenElement) document.exitFullscreen();
    else document.documentElement.requestFullscreen().catch(() => {});
  });

  // Hides the mouse pointer and the full-screen hint when idle.
  let idleTimer = null;
  function markActive() {
    document.body.classList.remove("idle");
    hint.hidden = false;
    clearTimeout(idleTimer);
    idleTimer = setTimeout(() => {
      document.body.classList.add("idle");
      hint.hidden = true;
    }, 3000);
  }
  document.addEventListener("mousemove", markActive);
  markActive();
})();
