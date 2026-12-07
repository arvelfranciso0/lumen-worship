// Stage screen page: shows the live slide for the worship team, laid out by the operator.
(function () {
  "use strict";

  const canvas = document.getElementById("canvas");
  const statusBox = document.getElementById("status");
  const hint = document.getElementById("hint");
  const [screenId, screenKey] = decodeURIComponent(location.hash.slice(1)).split(".");

  let layout = null;
  let state = null;
  let source = null;
  let reconnectTimer = null;
  let stopped = false;

  function showStatus(text) {
    statusBox.textContent = text;
    statusBox.hidden = !text;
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
      case "message": node.textContent = state ? state.message : ""; break;
      case "notes": node.textContent = state ? state.notes : ""; break;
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

  function render() {
    canvas.replaceChildren();
    if (!layout) return;
    // Blanked by the operator: plain black until it is shown again.
    if (layout.blanked) {
      document.body.style.background = "#000";
      return;
    }
    document.body.style.background = layout.background;
    for (const element of layout.elements) {
      const node = makeElement("div", "element " + element.kind);
      node.dataset.kind = element.kind;
      Object.assign(node.style, {
        left: element.x + "%", top: element.y + "%", width: element.w + "%", height: element.h + "%",
        color: element.color, textAlign: element.align,
      });
      if (element.kind === "message") node.style.justifyContent = { left: "flex-start", center: "center", right: "flex-end" }[element.align];
      fillElement(node, element);
      canvas.appendChild(node);
      fitText(node, element);
    }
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

  function scheduleReconnect() {
    if (stopped || reconnectTimer) return;
    reconnectTimer = setTimeout(() => {
      reconnectTimer = null;
      connect();
    }, 3000);
  }

  function connect() {
    if (source) source.close();
    const query = "id=" + encodeURIComponent(screenId || "") + "&key=" + encodeURIComponent(screenKey || "");
    source = new EventSource("/stage/events?" + query);
    source.addEventListener("open", () => showStatus(""));
    source.addEventListener("layout", (event) => {
      layout = JSON.parse(event.data);
      document.title = layout.name + " · Lumen";
      scheduleRender();
    });
    source.addEventListener("state", (event) => {
      state = JSON.parse(event.data);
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
      showStatus("Lumen stopped sharing. Waiting for it to come back…");
    });
    source.addEventListener("error", () => {
      if (stopped) return;
      showStatus("Can't reach Lumen. Retrying…");
      if (source.readyState === EventSource.CLOSED) scheduleReconnect();
    });
  }

  if (!screenId || !screenKey) {
    showStatus("This link is incomplete. Copy it again from Lumen.");
  } else {
    connect();
  }

  setInterval(updateClock, 10000);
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
