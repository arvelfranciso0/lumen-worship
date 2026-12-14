// Phone remote page: claims a QR pairing, mirrors Lumen's live state, and sends commands.
(function () {
  "use strict";

  const TAB_DEFINITIONS = [
    { id: "live", label: "Live", permissions: ["slides", "screen"] },
    { id: "songs", label: "Songs", permissions: ["songs"] },
    { id: "sermons", label: "Sermons", permissions: ["sermons"] },
    { id: "lineups", label: "Lineups", permissions: ["lineups"] },
    { id: "bible", label: "Bible", permissions: ["bible", "bibleVersion"] },
    { id: "add", label: "Add song", permissions: ["addSongs"] },
  ];

  const pairingKey = decodeURIComponent(window.location.hash.slice(1));
  const tokenStorageKey = "lumen-remote-token:" + pairingKey;

  const session = {
    token: readStoredToken(),
    permissions: [],
    label: "",
    liveState: null,
    eventSource: null,
    // The tab shown, kept across reloads so a half-typed song isn't hidden.
    activeTab: readStoredTab(),
    songs: null,
    songQuery: "",
    sermons: null,
    sermonQuery: "",
    lineups: null,
    openLineupId: null,
    bibleBooks: null,
    bibleBook: null,
    bibleChapter: null,
    bibleVerses: null,
    // Translation code the loaded book list belongs to.
    booksTranslation: null,
    translations: null,
    versionListOpen: false,
    paused: false,
    control: null,
    pendingQueue: null,
    // Paused (hold mode): taps only get an item ready; Resume puts it on screen. Phones start live, with Pause showing.
    holdMode: false,
    ready: null,
    // Bible version picked while paused; switched to on Resume.
    pendingTranslation: null,
    wakeLock: null,
    homeTab: "live",
    historyDepth: 0,
  };

  const elements = {};
  for (const element of document.querySelectorAll("[id]")) {
    elements[element.id.replace(/-(\w)/g, (match, letter) => letter.toUpperCase())] = element;
  }

  // ---- Storage ----

  function readStoredTab() {
    try { return window.sessionStorage.getItem("lumen-remote-tab") || "live"; } catch { return "live"; }
  }

  function readStoredToken() {
    try { return window.localStorage.getItem(tokenStorageKey); } catch { return null; }
  }

  function storeToken(token) {
    try {
      if (token) window.localStorage.setItem(tokenStorageKey, token);
      else window.localStorage.removeItem(tokenStorageKey);
    } catch { /* storage unavailable; the session lasts until the tab closes */ }
  }

  // ---- Small DOM helpers ----

  function createElement(tagName, className, text) {
    const element = document.createElement(tagName);
    if (className) element.className = className;
    if (text !== undefined) element.textContent = text;
    return element;
  }

  // ready marks the item waiting for Resume; markLive adds a "Live" label to what's on screen.
  function createRow({ title, subtitle, tag, live, ready, markLive, wrap, onSelect }) {
    const row = createElement("button", "row" + (live ? " live" : "") + (ready ? " ready" : ""));
    const main = createElement("div", "row-main");
    main.append(createElement("div", "row-title" + (wrap ? " wrap" : ""), title));
    if (subtitle) main.append(createElement("div", "row-sub", subtitle));
    row.append(main);
    if (ready) row.append(createElement("span", "row-badge ready", "Ready"));
    else if (live && markLive) row.append(createElement("span", "row-badge live", "Live"));
    if (tag) row.append(createElement("span", "row-tag", tag));
    row.addEventListener("click", onSelect);
    return row;
  }

  let toastTimer = null;
  function showToast(text) {
    elements.toast.textContent = text;
    elements.toast.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { elements.toast.hidden = true; }, 2200);
  }

  function showMessage(title, body, action) {
    elements.messageView.hidden = false;
    elements.controlView.hidden = true;
    elements.controls.hidden = true;
    elements.backButton.hidden = true;
    elements.messageTitle.textContent = title;
    elements.messageBody.textContent = body;
    elements.messageAction.hidden = !action;
    if (action) {
      elements.messageAction.textContent = action.label;
      elements.messageAction.onclick = action.run;
    }
  }

  function setConnection(status) {
    elements.connectionDot.className = "dot" + (status === "online" ? " online" : status === "connecting" ? " connecting" : "");
  }

  const can = (permission) => session.permissions.includes(permission);

  // ---- Server calls ----

  async function postJson(path, body) {
    const response = await fetch(path, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ key: pairingKey, token: session.token, ...body }),
    });
    let payload = null;
    try { payload = await response.json(); } catch { payload = null; }
    return { status: response.status, payload };
  }

  function handleSessionLost(error) {
    closeEvents();
    if (error === "invalid") {
      storeToken(null);
      session.token = null;
      showMessage("QR code no longer valid", "Ask the operator for a new QR code and scan it again.");
    } else {
      storeToken(null);
      session.token = null;
      showMessage("Disconnected", "This phone was disconnected from Lumen.", { label: "Connect again", run: claim });
    }
  }

  // Sends a command; resolves true when it went live. Description names it if it has to wait in Up next.
  async function sendCommand(command, args, description) {
    try {
      const { status, payload } = await postJson("/remote/command", { command, args: args || {} });
      if (status === 200) return true;
      if (status === 401) handleSessionLost(payload && payload.error);
      else if (status === 423) showToast("Paused by the operator");
      else if (status === 403) showToast("Not allowed on this phone");
      else if (status === 409 && payload && payload.queueable && description) {
        openQueueSheet(payload.ownerLabel, command, args || {}, description);
      } else if (status === 409) showToast(capitalize((payload && payload.ownerLabel) || "Someone") + " is presenting — tap Ask to take over");
      else showToast("Couldn't send that");
    } catch {
      showToast("Not connected — retrying…");
    }
    return false;
  }

  const capitalize = (text) => text.charAt(0).toUpperCase() + text.slice(1);

  // ---- Stop / Pause / Resume ----

  // A tap on a slide, song, lineup item or verse: gets it ready while paused, or puts it on screen otherwise.
  function present(command, args, description, preview) {
    if (session.holdMode) {
      session.ready = { command, args, description, preview: preview || "" };
      renderTransport();
      showToast("Ready — tap Resume to put it on screen");
      return;
    }
    sendCommand(command, args, description).then((sent) => { if (sent && command !== "goToSlide") goLiveTab(); });
  }

  const RESUME_ICON = '<path d="M8 5.5v13l10.5-6.5z"/>';
  const PAUSE_ICON = '<rect x="6.5" y="5.5" width="4" height="13" rx="1"/><rect x="13.5" y="5.5" width="4" height="13" rx="1"/>';

  // Resume: switches to the Bible version and shows the item picked while paused, then taps go straight on screen.
  async function goLive() {
    const pendingTranslation = session.pendingTranslation;
    const ready = session.ready;
    // A verse picked while paused carries its version, so the laptop switches both together.
    const readySwitchesVersion = !!ready && ready.command === "playVerse" && ready.args.translation === pendingTranslation;
    if (pendingTranslation && !readySwitchesVersion) {
      const liveTranslation = session.liveState && session.liveState.translation;
      if (pendingTranslation !== liveTranslation && !(await sendCommand("setTranslation", { code: pendingTranslation }))) return;
      session.pendingTranslation = null;
    }
    if (ready) {
      const sent = await sendCommand(ready.command, ready.args, ready.description);
      if (!sent) return;
      session.ready = null;
    }
    session.pendingTranslation = null;
    session.holdMode = false;
    renderTransport();
    if (ready && ready.command !== "goToSlide") goLiveTab();
  }

  // Pause: the screen stays as it is and taps only get an item ready.
  function prepare() {
    session.holdMode = true;
    renderTransport();
  }

  // Stop disconnects this phone from Lumen, after asking; the slides on screen stay as they are.
  function stop() {
    if (session.paused) return showToast("Paused by the operator");
    if (!window.confirm("Disconnect this phone from Lumen? The slides on screen stay as they are.")) return;
    logout();
  }

  // True when this item is the one waiting in the Ready card.
  function isReady(command, args) {
    const ready = session.ready;
    return !!ready && ready.command === command && JSON.stringify(ready.args) === JSON.stringify(args);
  }

  function renderTransport() {
    const ready = session.ready;
    const pendingTranslation = session.pendingTranslation;
    elements.readyCard.hidden = !ready && !pendingTranslation;
    if (ready || pendingTranslation) {
      const versionNote = pendingTranslation ? "Bible version: " + translationLabel(pendingTranslation) : "";
      elements.readyTitle.textContent = ready ? ready.description : versionNote;
      const preview = [ready ? versionNote : "", ready ? ready.preview : ""].filter(Boolean).join(" — ");
      elements.readyPreview.textContent = preview;
      elements.readyPreview.hidden = !preview;
    }
    const live = !session.holdMode;
    elements.playButton.dataset.mode = live ? "live" : "prepare";
    elements.playButton.classList.toggle("has-ready", !!ready || !!pendingTranslation);
    elements.playButton.setAttribute("aria-label", live
      ? "Live: tap Pause to hold the screen" : ready ? "Resume and show the ready item" : "Paused: tap Resume to show your taps");
    elements.playIcon.innerHTML = live ? PAUSE_ICON : RESUME_ICON;
    elements.playLabel.textContent = live ? "Pause" : "Resume";
    // While paused, the screen can't be moved, blanked or blacked from this phone.
    for (const button of [elements.previousButton, elements.nextButton, elements.blankButton, elements.blackButton]) {
      button.disabled = !live;
    }
    renderLive();
    renderListsLiveMarkers();
    elements.modeHint.textContent = session.holdMode
      ? "Paused — Prev, Next, Blank and Black are off, and taps only get a slide, song or verse ready. Tap Resume to show it."
      : "Live — taps go straight on screen. Tap Pause to hold the screen.";
  }

  // ---- Screen control and Up next ----

  function openQueueSheet(ownerLabel, command, args, description) {
    session.pendingQueue = { command, args, description };
    elements.queueSheetTitle.textContent = capitalize(ownerLabel) + " is presenting";
    elements.queueSheetBody.textContent = "Add “" + description + "” to Up next? It goes on screen when they (or the operator) tap Take.";
    elements.queueSheet.hidden = false;
  }

  function closeQueueSheet() {
    session.pendingQueue = null;
    elements.queueSheet.hidden = true;
  }

  async function confirmQueue() {
    const pending = session.pendingQueue;
    closeQueueSheet();
    if (!pending) return;
    try {
      const { status, payload } = await postJson("/remote/queue", pending);
      if (status === 200) {
        if (session.ready && session.ready.command === pending.command && JSON.stringify(session.ready.args) === JSON.stringify(pending.args)) {
          session.ready = null;
          renderTransport();
        }
        showToast("Added to Up next");
      }
      else if (status === 401) handleSessionLost(payload && payload.error);
      else if (status === 423) showToast("Paused by the operator");
      else showToast("Couldn't add that to Up next");
    } catch {
      showToast("Not connected — retrying…");
    }
  }

  async function controlAction(action, extra) {
    try {
      const { status, payload } = await postJson("/remote/control", { action, ...(extra || {}) });
      if (status === 401) { handleSessionLost(payload && payload.error); return null; }
      if (status === 423) { showToast("Paused by the operator"); return null; }
      if (status === 404) { showToast("That's no longer in Up next"); return null; }
      if (status !== 200) { showToast("Couldn't do that"); return null; }
      return payload.result;
    } catch {
      showToast("Not connected — retrying…");
      return null;
    }
  }

  const canPresent = () => ["slides", "screen", "songs", "sermons", "lineups", "bible", "bibleVersion"].some(can);

  function renderControl() {
    const control = session.control;
    const visible = !!control && canPresent() && !elements.controlView.hidden;
    elements.controlStrip.hidden = !visible;
    elements.controlRequest.hidden = !visible || !control.incomingRequest;
    elements.upNext.hidden = !visible || control.upNext.length === 0;
    if (!visible) return;

    const owner = control.owner;
    const onScreen = session.liveState && session.liveState.title ? session.liveState.title + " · " : "";
    elements.controlDot.className = "control-dot" + (owner ? (owner.isYou ? " you" : " other") : "");
    elements.controlLabel.textContent = owner === null
      ? "Screen is free — tap anything to present"
      : owner.isYou ? onScreen + "You control the screen" : onScreen + "Controlled by " + owner.label;

    const action = elements.controlAction;
    action.hidden = owner === null || owner.isYou;
    action.disabled = false;
    action.classList.toggle("primary", false);
    if (owner && !owner.isYou) {
      action.textContent = control.requestPending ? "Request sent" : "Ask to take over";
      action.disabled = control.requestPending;
      action.dataset.action = "request";
    }

    const waiting = control.upNext.length;
    elements.upNextJump.hidden = waiting === 0 || session.activeTab === "live";
    elements.upNextJump.textContent = "Up next (" + waiting + ")";

    if (control.incomingRequest) {
      elements.controlRequestText.textContent = control.incomingRequest.fromLabel + " wants the screen";
    }

    const youControl = !!(owner && owner.isYou);
    elements.upNextList.replaceChildren(...control.upNext.map((item) => {
      const row = createElement("div", "row");
      const main = createElement("div", "row-main");
      main.append(createElement("div", "row-title", item.description));
      main.append(createElement("div", "row-sub", item.mine ? "From you" : "From " + item.fromLabel));
      const actions = createElement("div", "row-actions");
      if (youControl) {
        const take = createElement("button", "row-action primary", "Take");
        take.addEventListener("click", () => controlAction("take", { itemId: item.id }));
        actions.append(take);
      }
      if (youControl || item.mine) {
        const remove = createElement("button", "row-action", item.mine && !youControl ? "Cancel" : "Remove");
        remove.addEventListener("click", () => controlAction("dismiss", { itemId: item.id }));
        actions.append(remove);
      }
      row.append(main, actions);
      return row;
    }));
  }

  async function runQuery(kind, params) {
    try {
      const { status, payload } = await postJson("/remote/query", { kind, params: params || {} });
      if (status === 401) { handleSessionLost(payload && payload.error); return null; }
      if (status === 423) { showToast("Paused by the operator"); return null; }
      if (status !== 200) { showToast("Couldn't load that"); return null; }
      return payload.result;
    } catch {
      showToast("Not connected — retrying…");
      return null;
    }
  }

  async function claim() {
    if (!pairingKey) {
      showMessage("Scan the QR code", "Open Lumen on the computer, click the phone icon, and scan a QR code.");
      return;
    }
    showMessage("Connecting…", "");
    setConnection("connecting");
    try {
      const { status, payload } = await postJson("/remote/claim", { token: session.token });
      if (status === 200) {
        session.token = payload.token;
        storeToken(payload.token);
        applyAccess(payload);
        openEvents();
        return;
      }
      setConnection("offline");
      if (status === 409) {
        showMessage("QR code already in use", "Another phone is using this QR code. Ask the operator for a new one, or press Stop on the other phone.", { label: "Try again", run: claim });
      } else if (status === 401) {
        storeToken(null);
        showMessage("QR code no longer valid", "Ask the operator for a new QR code and scan it again.");
      } else {
        showMessage("Couldn't connect", "Something went wrong. Try again.", { label: "Try again", run: claim });
      }
    } catch {
      setConnection("offline");
      showMessage("Can't reach Lumen", "Make sure this phone is on the same Wi-Fi as the computer and the phone remote is on.", { label: "Try again", run: claim });
    }
  }

  async function logout() {
    try {
      const { status } = await postJson("/remote/logout", {});
      // The operator paused this phone; it stays connected until they resume or disconnect it.
      if (status === 423) return showToast("Paused by the operator");
    } catch { /* the server may already be gone */ }
    closeEvents();
    storeToken(null);
    session.token = null;
    showMessage("Disconnected", "This phone is no longer controlling Lumen. The QR code can now be used by another phone.", { label: "Connect again", run: claim });
  }

  // ---- Live updates ----

  function closeEvents() {
    if (session.eventSource) session.eventSource.close();
    session.eventSource = null;
    setConnection("offline");
  }

  function openEvents() {
    closeEvents();
    const query = new URLSearchParams({ key: pairingKey, token: session.token });
    const eventSource = new EventSource("/remote/events?" + query.toString());
    session.eventSource = eventSource;
    setConnection("connecting");

    eventSource.addEventListener("open", () => setConnection("online"));
    eventSource.addEventListener("access", (event) => applyAccess(JSON.parse(event.data)));
    eventSource.addEventListener("state", (event) => {
      session.liveState = JSON.parse(event.data);
      handleTranslationChange();
      renderLive();
      renderControl();
      renderListsLiveMarkers();
    });
    eventSource.addEventListener("control", (event) => {
      session.control = JSON.parse(event.data);
      renderControl();
    });
    eventSource.addEventListener("submissions", (event) => renderSubmissions(JSON.parse(event.data)));
    eventSource.addEventListener("ended", (event) => {
      const { reason } = JSON.parse(event.data);
      closeEvents();
      // Another tab took this one's place; the phone is still connected, so the token is kept.
      if (reason === "replaced") {
        showMessage("Open in another tab", "This phone has Lumen open in too many tabs. Close the others, or use it here.", { label: "Use here", run: openEvents });
        return;
      }
      storeToken(null);
      session.token = null;
      if (reason === "deleted") showMessage("QR code removed", "The operator removed this QR code.");
      else if (reason === "stopped") showMessage("Phone remote turned off", "The operator turned off the phone remote.", { label: "Try again", run: claim });
      else if (reason === "logged-out") showMessage("Logged out", "This QR code can now be used by another phone.", { label: "Connect again", run: claim });
      else showMessage("Disconnected", "The operator disconnected this phone.", { label: "Connect again", run: claim });
    });
    eventSource.addEventListener("error", () => {
      if (session.eventSource !== eventSource) return;
      setConnection("connecting");
      // A refused stream does not retry on its own; re-claim to learn why.
      if (eventSource.readyState === EventSource.CLOSED) {
        session.eventSource = null;
        setTimeout(claim, 1500);
      }
    });
  }

  // ---- Rendering ----

  function applyAccess({ label, permissions, paused }) {
    session.label = label;
    session.permissions = permissions;
    session.paused = paused === true;
    document.body.classList.toggle("paused", session.paused);
    elements.pausedBanner.hidden = !session.paused;
    elements.stopButton.disabled = session.paused;
    if (session.paused) session.versionListOpen = false;
    elements.deviceLabel.textContent = label;
    elements.messageView.hidden = true;
    elements.controlView.hidden = false;

    const visibleTabs = TAB_DEFINITIONS.filter((tab) => tab.permissions.some(can));
    session.homeTab = visibleTabs[0] ? visibleTabs[0].id : "live";
    if (!visibleTabs.some((tab) => tab.id === session.activeTab)) session.activeTab = session.homeTab;
    if (visibleTabs.length === 0) {
      showMessage("No permissions", "The operator hasn't given this phone any controls yet.", { label: "Disconnect", run: logout });
      return;
    }

    elements.tabs.replaceChildren(...visibleTabs.map((tab) => {
      const button = createElement("button", "tab", tab.label);
      button.dataset.tab = tab.id;
      button.setAttribute("role", "tab");
      button.setAttribute("aria-selected", String(tab.id === session.activeTab));
      button.addEventListener("click", () => {
        if (tab.id === session.activeTab) return;
        selectTab(tab.id);
        rememberStep();
      });
      return button;
    }));
    elements.tabs.hidden = visibleTabs.length < 2;

    elements.stepButtons.hidden = !can("slides");
    elements.screenButtons.hidden = !can("screen");
    elements.controls.hidden = !can("slides") && !can("screen");
    selectTab(session.activeTab);
    renderLive();
    renderControl();
  }

  function selectTab(tabId) {
    session.activeTab = tabId;
    try { window.sessionStorage.setItem("lumen-remote-tab", tabId); } catch { /* storage unavailable */ }
    for (const button of elements.tabs.children) {
      button.setAttribute("aria-selected", String(button.dataset.tab === tabId));
    }
    elements.livePanel.hidden = tabId !== "live";
    elements.songsPanel.hidden = tabId !== "songs";
    elements.sermonsPanel.hidden = tabId !== "sermons";
    elements.lineupsPanel.hidden = tabId !== "lineups";
    elements.biblePanel.hidden = tabId !== "bible";
    elements.addPanel.hidden = tabId !== "add";
    if (session.control) renderControl();
    elements.controls.classList.toggle("compact", tabId !== "live");
    // The song form needs the room (and the on-screen keyboard) more than Next/Previous does.
    elements.controls.hidden = (!can("slides") && !can("screen")) || tabId === "add";
    if (tabId === "live") renderLive();
    if (tabId === "songs") loadSongs();
    if (tabId === "sermons") loadSermons();
    if (tabId === "lineups") loadLineups();
    if (tabId === "bible") loadBible();
    renderBackButton();
  }

  function renderSlideText(element, slide, emptyText) {
    const text = slide ? slide.lines.filter((line) => line.trim().length > 0).join("\n") : "";
    element.textContent = text || emptyText;
    element.classList.toggle("empty", !text);
  }

  function renderLive() {
    const liveState = session.liveState;
    if (!liveState) return;
    elements.liveTitle.textContent = liveState.title;
    elements.liveSubtitle.textContent = liveState.subtitle || "";
    elements.currentLabel.textContent = liveState.current ? liveState.current.label : "Off screen";
    renderSlideText(elements.currentText, liveState.current, "Nothing on screen");
    elements.nextLabel.textContent = liveState.next ? "· " + liveState.next.label : "";
    renderSlideText(elements.nextText, liveState.next, "End");

    const hiddenReason = liveState.black ? "Screen is black" : liveState.blank ? "Lyrics are hidden (blank)" : "";
    elements.screenState.hidden = !hiddenReason;
    elements.screenState.textContent = hiddenReason;
    elements.blankButton.setAttribute("aria-pressed", String(liveState.blank));
    elements.blackButton.setAttribute("aria-pressed", String(liveState.black));

    elements.slideList.hidden = !can("slides");
    // The slide list is only drawn while the Live tab shows it.
    if (can("slides") && session.activeTab === "live") {
      elements.slideList.replaceChildren(...liveState.slides.map((slide, slideIndex) => createRow({
        title: slide.preview || slide.label,
        subtitle: slide.preview ? slide.label : "",
        tag: String(slideIndex + 1),
        live: slideIndex === liveState.slideIndex,
        ready: isReady("goToSlide", { index: slideIndex }),
        markLive: true,
        onSelect: () => present("goToSlide", { index: slideIndex }, liveState.title + " · " + slide.label, slide.preview),
      })));
    }
  }

  function renderListsLiveMarkers() {
    if (session.activeTab === "songs") renderSongs();
    if (session.activeTab === "sermons") renderSermons();
    if (session.activeTab === "lineups") renderLineups();
    if (session.activeTab === "bible" && session.bibleVerses) renderBible();
  }

  // ---- Songs ----

  async function loadSongs() {
    if (!session.songs) {
      elements.songList.replaceChildren(createElement("div", "row-sub", "Loading…"));
      session.songs = await runQuery("songs");
    }
    renderSongs();
  }

  function renderSongs() {
    if (!session.songs) return;
    const query = session.songQuery.trim().toLowerCase();
    const matches = session.songs.filter((song) => !query || (song.title + " " + song.artist).toLowerCase().includes(query));
    const liveSongId = session.liveState && session.liveState.mode === "songs" ? session.liveState.liveSongId : null;
    elements.songList.replaceChildren(...(matches.length ? matches.map((song) => createRow({
      title: song.title,
      subtitle: song.artist,
      live: song.id === liveSongId,
      ready: isReady("playSong", { songId: song.id }),
      markLive: true,
      onSelect: () => present("playSong", { songId: song.id }, song.title, song.artist),
    })) : [createElement("div", "row-sub", "No songs found")]));
  }

  // ---- Sermons ----

  // Reloads each time the tab opens, since sermons are often written during the week.
  async function loadSermons() {
    if (!session.sermons) elements.sermonList.replaceChildren(createElement("div", "row-sub", "Loading…"));
    session.sermons = await runQuery("sermons");
    renderSermons();
  }

  function renderSermons() {
    if (!session.sermons) return;
    const query = session.sermonQuery.trim().toLowerCase();
    const matches = session.sermons.filter((sermon) => !query || (sermon.title + " " + sermon.subtitle).toLowerCase().includes(query));
    const liveSongId = session.liveState && session.liveState.mode === "songs" ? session.liveState.liveSongId : null;
    elements.sermonList.replaceChildren(...(matches.length ? matches.map((sermon) => createRow({
      title: sermon.title,
      subtitle: sermon.subtitle,
      live: sermon.id === liveSongId,
      ready: isReady("playSermon", { sermonId: sermon.id }),
      markLive: true,
      onSelect: () => present("playSermon", { sermonId: sermon.id }, sermon.title, sermon.subtitle),
    })) : [createElement("div", "row-sub", session.sermons.length ? "No sermons found" : "No sermons yet")]));
  }

  // ---- Lineups ----

  async function loadLineups() {
    elements.lineupList.replaceChildren(createElement("div", "row-sub", "Loading…"));
    session.lineups = await runQuery("lineups");
    renderLineups();
  }

  function renderLineups() {
    if (!session.lineups) return;
    const openLineup = session.lineups.find((lineup) => lineup.id === session.openLineupId);
    elements.lineupHeader.hidden = !openLineup;
    renderBackButton();
    if (!openLineup) {
      elements.lineupList.replaceChildren(...(session.lineups.length ? session.lineups.map((lineup) => createRow({
        title: lineup.name,
        subtitle: lineup.entries.length + (lineup.entries.length === 1 ? " item" : " items"),
        live: session.liveState && session.liveState.liveLineupId === lineup.id,
        onSelect: () => { session.openLineupId = lineup.id; renderLineups(); rememberStep(); },
      })) : [createElement("div", "row-sub", "No lineups yet")]));
      return;
    }
    elements.lineupName.textContent = openLineup.name;
    elements.lineupList.replaceChildren(...openLineup.entries.map((entry, entryIndex) => createRow({
      title: entry.title,
      subtitle: entry.kind === "song" ? "" : entry.kind === "standby" ? "Standby" : "Scripture",
      tag: String(entryIndex + 1),
      live: session.liveState && session.liveState.liveEntryId === entry.id,
      ready: isReady("playLineupEntry", { lineupId: openLineup.id, entryId: entry.id }),
      markLive: true,
      onSelect: () => present("playLineupEntry", { lineupId: openLineup.id, entryId: entry.id }, entry.title + " (" + openLineup.name + ")", openLineup.name),
    })));
  }

  // ---- Bible ----

  async function loadBible() {
    if (can("bibleVersion") && !session.translations) {
      const result = await runQuery("bibleTranslations");
      if (result) session.translations = result.translations;
    }
    renderVersionBar();
    if (!can("bible")) {
      elements.bibleHeader.hidden = true;
      elements.bibleContent.replaceChildren(createElement("div", "row-sub", "Choosing verses isn't allowed on this phone."));
      return;
    }
    if (!session.bibleBooks) {
      elements.bibleContent.replaceChildren(createElement("div", "row-sub", "Loading…"));
      const result = await runQuery("bibleBooks", translationParams({}));
      if (!result) return;
      // Lumen is still loading a translation it just switched to; ask again shortly.
      if (result.loading) {
        setTimeout(() => { if (session.activeTab === "bible" && !session.bibleBooks) loadBible(); }, 700);
        return;
      }
      session.bibleBooks = result.books;
      session.booksTranslation = result.translation;
      // Book names differ between languages; keep the open book only if it still exists.
      if (session.bibleBook && !result.books.some((entry) => entry.name === session.bibleBook)) {
        session.bibleBook = null;
        session.bibleChapter = null;
        session.bibleVerses = null;
      } else if (session.bibleBook && session.bibleChapter !== null && !session.bibleVerses) {
        await openChapter(session.bibleBook, session.bibleChapter);
        return;
      }
    }
    renderBible();
  }

  // Reloads Bible data when the translation changes, from this phone or the laptop.
  // The version the phone's Bible list shows: the one picked while paused, otherwise the one on screen.
  function browsedTranslation() {
    return session.pendingTranslation || (session.liveState && session.liveState.translation);
  }

  // Asks for Bible data in the version picked while paused, if any.
  function translationParams(params) {
    return session.pendingTranslation ? { ...params, translation: session.pendingTranslation } : params;
  }

  function verseArgs(bookName, verseIndex) {
    return translationParams({ book: bookName, chapter: session.bibleChapter, verseIndex });
  }

  function handleTranslationChange() {
    const translation = browsedTranslation();
    if (translation && translation !== session.booksTranslation) {
      session.booksTranslation = translation;
      if (session.bibleBooks) {
        session.bibleBooks = null;
        session.bibleVerses = null;
        if (session.activeTab === "bible") loadBible();
      }
    }
    renderVersionBar();
  }

  function translationLabel(code) {
    const entry = session.translations && session.translations.find((candidate) => candidate.code === code);
    return entry ? entry.language + " · " + entry.name : code || "";
  }

  function renderVersionBar() {
    const liveTranslation = session.liveState ? session.liveState.translation : session.booksTranslation;
    // While paused, the bar shows the version that Resume will switch to.
    const current = session.pendingTranslation || liveTranslation;
    elements.versionBar.hidden = !current;
    elements.versionLabel.textContent = translationLabel(current) + (session.pendingTranslation ? " (on Resume)" : "");
    elements.versionButton.disabled = !can("bibleVersion");
    elements.versionList.hidden = !session.versionListOpen || !session.translations;
    if (elements.versionList.hidden) return;

    const languages = [...new Set(session.translations.map((entry) => entry.language))];
    const children = [];
    for (const language of languages) {
      children.push(createElement("div", "group-title", language));
      for (const entry of session.translations.filter((candidate) => candidate.language === language)) {
        children.push(createRow({
          title: entry.name,
          subtitle: entry.code,
          live: entry.code === current,
          onSelect: () => {
            session.versionListOpen = false;
            if (session.holdMode) {
              session.pendingTranslation = entry.code === liveTranslation ? null : entry.code;
              // A verse got ready in another version no longer matches the list.
              const ready = session.ready;
              if (ready && ready.command === "playVerse" && (ready.args.translation || null) !== session.pendingTranslation) session.ready = null;
              if (session.pendingTranslation) showToast("Ready — tap Resume to switch to " + entry.name);
              renderTransport();
              handleTranslationChange();
            } else if (entry.code !== current) {
              sendCommand("setTranslation", { code: entry.code });
            }
            renderVersionBar();
          },
        }));
      }
    }
    elements.versionList.replaceChildren(...children);
  }

  async function toggleVersionList() {
    if (!can("bibleVersion")) return;
    if (!session.versionListOpen) {
      const result = await runQuery("bibleTranslations");
      if (!result) return;
      session.translations = result.translations;
    }
    session.versionListOpen = !session.versionListOpen;
    renderVersionBar();
  }

  async function openChapter(bookName, chapterNumber) {
    session.bibleChapter = chapterNumber;
    session.bibleVerses = null;
    elements.bibleContent.replaceChildren(createElement("div", "row-sub", "Loading…"));
    session.bibleVerses = await runQuery("bibleChapter", translationParams({ book: bookName, chapter: chapterNumber }));
    renderBible();
  }

  function renderBible() {
    const books = session.bibleBooks || [];
    const book = books.find((entry) => entry.name === session.bibleBook);
    elements.bibleHeader.hidden = !book;
    renderBackButton();

    if (books.length === 0) {
      elements.bibleContent.replaceChildren(createElement("div", "row-sub", "No Bible translation is installed in Lumen."));
      return;
    }

    if (!book) {
      const testaments = ["Old", "New"].filter((testament) => books.some((entry) => entry.testament === testament));
      const groups = testaments.map((testament) => {
        const group = createElement("div");
        group.append(createElement("div", "group-title", testament + " Testament"));
        const grid = createElement("div", "grid book-grid");
        for (const entry of books.filter((candidate) => candidate.testament === testament)) {
          const cell = createElement("button", "cell", entry.name);
          cell.addEventListener("click", () => {
            session.bibleBook = entry.name;
            session.bibleChapter = null;
            renderBible();
            rememberStep();
          });
          grid.append(cell);
        }
        group.append(grid);
        return group;
      });
      elements.bibleContent.replaceChildren(...groups);
      return;
    }

    if (session.bibleChapter === null) {
      elements.bibleTitle.textContent = book.name;
      const grid = createElement("div", "grid");
      for (const chapterNumber of book.chapters) {
        const cell = createElement("button", "cell", String(chapterNumber));
        cell.addEventListener("click", () => { openChapter(book.name, chapterNumber); rememberStep(); });
        grid.append(cell);
      }
      elements.bibleContent.replaceChildren(grid);
      return;
    }

    elements.bibleTitle.textContent = book.name + " " + session.bibleChapter;
    const liveState = session.liveState;
    const chapterIsLive = liveState && liveState.mode === "bible"
      && liveState.bibleBook === book.name && liveState.bibleChapter === session.bibleChapter;
    const list = createElement("div", "list");
    for (const [verseIndex, verse] of (session.bibleVerses || []).entries()) {
      list.append(createRow({
        title: verse.text,
        tag: verse.label,
        wrap: true,
        live: chapterIsLive && liveState.slideIndex === verseIndex,
        ready: isReady("playVerse", verseArgs(book.name, verseIndex)),
        markLive: true,
        onSelect: () => {
          const reference = book.name + " " + session.bibleChapter + ":" + verse.label;
          present("playVerse", verseArgs(book.name, verseIndex), reference, verse.text);
        },
      }));
    }
    elements.bibleContent.replaceChildren(list);
  }

  // ---- Add song (sent to the operator's Inbox for approval) ----

  const MAX_TEXT_FILE_BYTES = 60 * 1024;
  const draftStorageKey = "lumen-remote-song-draft";

  function saveDraft() {
    try {
      window.localStorage.setItem(draftStorageKey, JSON.stringify({
        title: elements.songTitle.value, artist: elements.songArtist.value, lyrics: elements.songLyrics.value,
      }));
    } catch { /* storage unavailable; the draft just isn't kept */ }
  }

  function restoreDraft() {
    try {
      const draft = JSON.parse(window.localStorage.getItem(draftStorageKey) || "null");
      if (!draft) return;
      elements.songTitle.value = draft.title || "";
      elements.songArtist.value = draft.artist || "";
      elements.songLyrics.value = draft.lyrics || "";
    } catch { /* ignore a broken draft */ }
  }

  function clearForm() {
    elements.songTitle.value = "";
    elements.songArtist.value = "";
    elements.songLyrics.value = "";
    try { window.localStorage.removeItem(draftStorageKey); } catch { /* storage unavailable */ }
  }

  // Splits leading "Title: …" / "Artist: …" lines off a text file, like Lumen's own song import.
  function splitTextFile(text) {
    const lines = text.replace(/\r\n?/g, "\n").split("\n");
    const meta = {};
    let bodyStart = 0;
    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (line === "") { bodyStart += 1; continue; }
      const match = line.match(/^([A-Za-z ]+):\s*(.*)$/);
      if (!match) break;
      meta[match[1].trim().toLowerCase()] = match[2].trim();
      bodyStart += 1;
    }
    return { title: meta.title || "", artist: meta.artist || meta.author || "", lyrics: lines.slice(bodyStart).join("\n").trim() };
  }

  function loadTextFile(file) {
    if (file.size > MAX_TEXT_FILE_BYTES) {
      showToast("That file is too big for one song");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const parsed = splitTextFile(String(reader.result || ""));
      elements.songTitle.value = parsed.title || elements.songTitle.value || file.name.replace(/\.[^.]+$/, "");
      if (parsed.artist) elements.songArtist.value = parsed.artist;
      elements.songLyrics.value = parsed.lyrics;
      saveDraft();
      showToast("Loaded " + file.name);
    };
    reader.onerror = () => showToast("Couldn't read that file");
    reader.readAsText(file);
  }

  async function submitSong() {
    const song = {
      title: elements.songTitle.value.trim(),
      artist: elements.songArtist.value.trim(),
      lyrics: elements.songLyrics.value.trim(),
    };
    if (!song.title) { showToast("Add a title"); elements.songTitle.focus(); return; }
    if (!song.lyrics) { showToast("Add the lyrics"); elements.songLyrics.focus(); return; }
    elements.sendSongButton.disabled = true;
    try {
      const { status, payload } = await postJson("/remote/submitSong", { song });
      if (status === 200) {
        clearForm();
        showToast("Sent to the operator's Inbox");
      } else if (status === 401) handleSessionLost(payload && payload.error);
      else if (status === 423) showToast("Paused by the operator");
      else if (status === 403) showToast("Adding songs isn't allowed on this phone");
      else if (status === 429) showToast("Too many songs — wait a minute");
      else if (status === 507) showToast("The Inbox is full — ask the operator to review it");
      else showToast("Check the title and lyrics, then try again");
    } catch {
      showToast("Not connected — your song is still here");
    } finally {
      elements.sendSongButton.disabled = false;
    }
  }

  const SUBMISSION_STATUS_LABELS = { pending: "Waiting", accepted: "Added", rejected: "Not added" };

  function renderSubmissions(submissions) {
    elements.sentSongs.hidden = !submissions || submissions.length === 0;
    if (elements.sentSongs.hidden) return;
    elements.sentSongList.replaceChildren(...submissions.map((submission) => {
      const row = createElement("div", "row");
      const main = createElement("div", "row-main");
      main.append(createElement("div", "row-title", submission.title));
      row.append(main, createElement("span", "status-chip " + submission.status, SUBMISSION_STATUS_LABELS[submission.status] || submission.status));
      return row;
    }));
  }

  // ---- Back navigation (top-left button and the phone's own back gesture) ----

  // The step Back would undo right now, or null when already at the start.
  function backStep() {
    if (session.activeTab === "bible" && session.bibleChapter !== null) return "chapter";
    if (session.activeTab === "bible" && session.bibleBook) return "book";
    if (session.activeTab === "lineups" && session.openLineupId) return "lineup";
    if (session.activeTab !== session.homeTab) return "tab";
    return null;
  }

  function goBack() {
    const step = backStep();
    if (step === "chapter") {
      session.bibleChapter = null;
      session.bibleVerses = null;
      renderBible();
    } else if (step === "book") {
      session.bibleBook = null;
      renderBible();
    } else if (step === "lineup") {
      session.openLineupId = null;
      renderLineups();
    } else if (step === "tab") {
      selectTab(session.homeTab);
    }
  }

  function renderBackButton() {
    elements.backButton.hidden = elements.controlView.hidden || backStep() === null;
  }

  // Adds a browser history entry so the phone's back gesture steps back inside the page.
  function rememberStep() {
    try {
      window.history.pushState({ lumenRemote: true }, "", window.location.href);
      session.historyDepth += 1;
    } catch { /* history unavailable */ }
  }

  // Switches to the Live tab after sending something live, when this phone can see it.
  function goLiveTab() {
    if (can("slides") || can("screen")) selectTab("live");
  }

  // ---- Screen wake lock ----

  async function keepScreenAwake() {
    if (!("wakeLock" in navigator) || document.visibilityState !== "visible") return;
    try { session.wakeLock = await navigator.wakeLock.request("screen"); } catch { /* not allowed here */ }
  }

  // ---- Wiring ----

  elements.nextButton.addEventListener("click", () => sendCommand("next"));
  elements.stopButton.addEventListener("click", stop);
  elements.playButton.addEventListener("click", () => { if (session.holdMode) goLive(); else prepare(); });
  elements.upNextJump.addEventListener("click", () => { selectTab("live"); rememberStep(); });
  renderTransport();
  elements.previousButton.addEventListener("click", () => sendCommand("previous"));
  elements.blankButton.addEventListener("click", () => sendCommand("toggleBlank"));
  elements.blackButton.addEventListener("click", () => sendCommand("toggleBlack"));
  elements.backButton.addEventListener("click", () => {
    if (session.historyDepth > 0) window.history.back();
    else goBack();
  });
  window.addEventListener("popstate", () => {
    session.historyDepth = Math.max(0, session.historyDepth - 1);
    goBack();
  });
  elements.versionButton.addEventListener("click", toggleVersionList);
  elements.queueCancel.addEventListener("click", closeQueueSheet);
  elements.queueConfirm.addEventListener("click", confirmQueue);
  elements.queueSheet.addEventListener("click", (clickEvent) => { if (clickEvent.target === elements.queueSheet) closeQueueSheet(); });
  elements.controlAction.addEventListener("click", async () => {
    const action = elements.controlAction.dataset.action;
    const result = await controlAction(action);
    if (action === "request" && result === "granted") showToast("You control the screen");
    else if (action === "request" && result === "requested") showToast("Asked — waiting for an answer");
    else if (action === "request" && result === "busy") showToast("Someone else already asked — try again in a moment");
  });
  elements.requestAllow.addEventListener("click", () => controlAction("answer", { allow: true }));
  elements.requestDeny.addEventListener("click", () => controlAction("answer", { allow: false }));
  elements.songForm.addEventListener("submit", (submitEvent) => { submitEvent.preventDefault(); submitSong(); });
  elements.uploadButton.addEventListener("click", () => elements.uploadInput.click());
  elements.uploadInput.addEventListener("change", () => {
    const file = elements.uploadInput.files && elements.uploadInput.files[0];
    elements.uploadInput.value = "";
    if (file) loadTextFile(file);
  });
  for (const field of [elements.songTitle, elements.songArtist, elements.songLyrics]) {
    field.addEventListener("input", saveDraft);
  }
  restoreDraft();
  elements.songSearch.addEventListener("input", () => { session.songQuery = elements.songSearch.value; renderSongs(); });
  elements.sermonSearch.addEventListener("input", () => { session.sermonQuery = elements.sermonSearch.value; renderSermons(); });

  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState !== "visible") return;
    keepScreenAwake();
    // Phones often drop the stream while locked; reconnect straight away.
    if (session.token && (!session.eventSource || session.eventSource.readyState === EventSource.CLOSED)) claim();
  });

  keepScreenAwake();
  claim();
})();
