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
    // The audience screen's last video report and when it came.
    video: null,
    videoReceivedAt: 0,
    videoTicker: null,
    // The song, lineup item or verse being previewed before Show.
    preview: null,
    previewInHistory: false,
    skipNextPop: false,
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
    closePreview(false);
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
    // Once the live screen has been shown, losing the stream locks the controls until it's back.
    const reconnecting = status === "connecting" && !!session.liveState;
    document.body.classList.toggle("reconnecting", reconnecting);
    elements.reconnectingBanner.hidden = !reconnecting;
  }

  const can = (permission) => session.permissions.includes(permission);

  // ---- Server calls ----

  async function postJson(path, body) {
    const response = await fetch(path, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Lumen-Key": pairingKey || "",
        ...(session.token ? { "X-Lumen-Token": session.token } : {}),
      },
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
      syncScreenStream();
      showMessage("QR code no longer valid", "Ask the operator for a new QR code and scan it again.");
    } else {
      storeToken(null);
      session.token = null;
      syncScreenStream();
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
    sendCommand(command, args, description).then((sent) => {
      if (!sent || command === "goToSlide") return;
      if (presentingNow()) goLiveTab();
      else showToast("Ready on the laptop — it shows when the operator presses Present");
    });
  }

  // False before the operator presses Present, when nothing is on screen.
  function presentingNow() {
    return !session.liveState || session.liveState.presenting !== false;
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
    return !!ready && ready.command === command && JSON.stringify(withoutStartSlide(ready.args)) === JSON.stringify(withoutStartSlide(args));
  }

  function withoutStartSlide(args) {
    const { slideIndex, ...rest } = args || {};
    return slideIndex === undefined ? args : rest;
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
    // While paused, or before Present, the screen can't be moved, blanked or blacked from this phone.
    for (const button of [elements.previousButton, elements.nextButton, elements.blankButton, elements.blackButton]) {
      button.disabled = !live || !presentingNow();
    }
    renderLive();
    renderListsLiveMarkers();
    renderPreview();
  }

  // ---- Preview: a tapped song, lineup item or verse shows its slides; Show puts it on screen ----

  // Opens the preview; slides load from Lumen through the query unless given.
  async function openPreview({ command, args, title, subtitle, description, query, slides }) {
    const preview = { command, args, title, subtitle: subtitle || "", description, slides: slides || null, slideIndex: 0 };
    session.preview = preview;
    renderPreview();
    elements.previewSheet.hidden = false;
    if (!session.previewInHistory) {
      rememberStep();
      session.previewInHistory = true;
    }
    if (slides) return;
    const loaded = await runQuery(query.kind, query.params);
    if (session.preview !== preview) return;
    preview.slides = loaded || [];
    renderPreview();
  }

  function renderPreview() {
    const preview = session.preview;
    if (!preview) return;
    elements.previewTitle.textContent = preview.title;
    elements.previewSubtitle.textContent = preview.subtitle;
    elements.previewSubtitle.hidden = !preview.subtitle;
    const slides = preview.slides;
    const pickable = !!slides && slides.length > 1 && preview.command !== "playVerse";
    if (!slides) {
      elements.previewSlides.replaceChildren(createElement("div", "row-sub", "Loading…"));
    } else if (!slides.length) {
      elements.previewSlides.replaceChildren(createElement("div", "row-sub", "No slides to show"));
    } else {
      elements.previewSlides.replaceChildren(...slides.map((slide, slideIndex) => {
        const card = createElement("button", "preview-slide" + (pickable && slideIndex === preview.slideIndex ? " picked" : ""));
        card.dataset.slideIndex = String(slideIndex);
        card.append(createElement("span", "preview-slide-label", slide.label || "Slide " + (slideIndex + 1)));
        if (slide.text) card.append(createElement("span", "preview-slide-text", slide.text));
        if (pickable) {
          card.addEventListener("click", () => {
            preview.slideIndex = slideIndex;
            renderPreview();
          });
        } else {
          card.disabled = true;
        }
        return card;
      }));
    }
    const fromLater = pickable && preview.slideIndex > 0;
    elements.previewHint.textContent = pickable ? "Tap a slide to start there." : "";
    const action = session.holdMode ? "Get ready" : "Show";
    elements.previewShow.textContent = fromLater ? action + " from slide " + (preview.slideIndex + 1) : action;
    elements.previewShow.disabled = !slides || slides.length === 0;
  }

  // Hides the preview; fromHistory is set when the back gesture already removed its history entry.
  function closePreview(fromHistory) {
    if (!session.preview) return;
    session.preview = null;
    elements.previewSheet.hidden = true;
    if (session.previewInHistory && !fromHistory) {
      session.skipNextPop = true;
      window.history.back();
    }
    session.previewInHistory = false;
  }

  function showPreview() {
    const preview = session.preview;
    if (!preview || !preview.slides || !preview.slides.length) return;
    const startsLater = preview.command !== "playVerse" && preview.slideIndex > 0;
    const args = startsLater ? { ...preview.args, slideIndex: preview.slideIndex } : preview.args;
    const picked = preview.slides[startsLater ? preview.slideIndex : 0];
    closePreview(false);
    present(preview.command, args, preview.description, picked ? picked.text.split("\n")[0] : "");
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
      if (status === 429) { showToast("Still loading — try again in a moment"); return null; }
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
    // Keeps the token until Lumen has let the QR code go, so this phone can still reconnect.
    try {
      const { status } = await postJson("/remote/logout", {});
      // The operator paused this phone; it stays connected until they resume or disconnect it.
      if (status === 423) return showToast("Paused by the operator");
      if (status >= 500) return showToast("Couldn't log out. Try again.");
    } catch {
      return showToast("Can't reach Lumen. Try again.");
    }
    closeEvents();
    storeToken(null);
    session.token = null;
    syncScreenStream();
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
      syncPenSlide();
      handleTranslationChange();
      renderTransport();
      renderControl();
      syncScreenStream();
    });
    eventSource.addEventListener("video", (event) => {
      session.video = JSON.parse(event.data);
      session.videoReceivedAt = Date.now();
      renderVideo();
    });
    eventSource.addEventListener("screen", (event) => {
      presenter.screen = JSON.parse(event.data);
      renderPresenter();
      renderPen();
      renderVideo();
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
      syncScreenStream();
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
    if (!can("draw") || session.paused) closePen();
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
    syncScreenStream();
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

    const hiddenReason = liveState.presenting === false ? "The operator starts the show with Present on the laptop."
      : liveState.black ? "Screen is black" : liveState.blank ? "Lyrics are hidden (blank)" : "";
    elements.screenState.hidden = !hiddenReason;
    elements.screenState.textContent = hiddenReason;
    elements.blankButton.setAttribute("aria-pressed", String(liveState.blank));
    elements.blackButton.setAttribute("aria-pressed", String(liveState.black));

    renderPresenter();
    renderPen();
    renderVideo();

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

  // ---- Video on screen ----

  const VIDEO_PLAY_ICON = '<path d="M8 5.5v13l10.5-6.5z" fill="currentColor"/>';
  const VIDEO_PAUSE_ICON = '<path d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z" fill="currentColor"/>';
  const VIDEO_SOUND_ICON = '<path d="M4 9v6h4l5 4V5L8 9z" fill="currentColor"/><path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>';
  const VIDEO_MUTED_ICON = '<path d="M4 9v6h4l5 4V5L8 9z" fill="currentColor"/><path d="M17 9l5 6M22 9l-5 6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>';

  const formatVideoTime = (seconds) => {
    const whole = Math.max(0, Math.floor(seconds || 0));
    return Math.floor(whole / 60) + ":" + String(whole % 60).padStart(2, "0");
  };

  // The video report for the slide on screen now, or null while none has arrived.
  function currentVideo() {
    const liveState = session.liveState;
    const video = session.video;
    return liveState && video && video.slideKey === liveState.slideKey ? video : null;
  }

  // Where a playing video is now; the laptop only reports it every few seconds.
  function videoTime(video) {
    if (!video.playing) return video.time;
    const time = video.time + (Date.now() - session.videoReceivedAt) / 1000;
    return video.duration ? Math.min(time, video.duration) : time;
  }

  // Moves the play bars' times along between reports while a video plays.
  function tickVideo(playing) {
    if (playing && !session.videoTicker) session.videoTicker = setInterval(renderVideo, 250);
    if (!playing && session.videoTicker) {
      clearInterval(session.videoTicker);
      session.videoTicker = null;
    }
  }

  // The play bars on the page, by the id of the video each one controls.
  const videoRows = new Map();

  function createVideoRow(videoId) {
    const bar = createElement("div", "video-bar");
    const name = createElement("span", "video-name");
    const play = createElement("button", "video-button video-play");
    const seek = createElement("input", "video-seek");
    seek.type = "range";
    seek.min = "0";
    seek.step = "0.1";
    seek.setAttribute("aria-label", "Video position");
    const time = createElement("span", "video-time");
    const mute = createElement("button", "video-button video-mute");
    for (const button of [play, mute]) button.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"></svg>';
    bar.append(name, play, seek, time, mute);
    const row = { bar, name, play, seek, time, mute, seeking: false, shown: true };
    play.addEventListener("click", () => {
      const video = videoOf(videoId);
      if (video) sendVideo(videoId, { action: video.playing ? "pause" : "play" }, { playing: !video.playing });
    });
    mute.addEventListener("click", () => {
      const video = videoOf(videoId);
      if (video) sendVideo(videoId, { action: video.muted ? "unmute" : "mute" }, { muted: !video.muted });
    });
    seek.addEventListener("input", () => {
      row.seeking = true;
      renderVideo();
    });
    seek.addEventListener("change", () => {
      row.seeking = false;
      const seconds = Number(seek.value);
      sendVideo(videoId, { action: "seek", time: seconds }, { time: seconds });
    });
    return row;
  }

  // One video of the slide on screen, as last reported.
  function videoOf(videoId) {
    const status = currentVideo();
    return status ? status.videos.find((video) => video.id === videoId) || null : null;
  }

  // Shows one video's state on its bar; position is its number when the slide has several.
  function renderVideoRow(row, video, position) {
    const enabled = !!video && !session.holdMode && !session.paused;
    const named = position > 0 ? " " + position : "";
    row.name.hidden = position === 0;
    row.name.textContent = String(position);
    row.play.disabled = !enabled;
    row.mute.disabled = !enabled;
    row.seek.disabled = !enabled || !video.duration;
    const playing = !!video && video.playing;
    row.play.firstElementChild.innerHTML = playing ? VIDEO_PAUSE_ICON : VIDEO_PLAY_ICON;
    row.play.setAttribute("aria-label", (playing ? "Pause video" : "Play video") + named);
    const muted = !!video && video.muted;
    row.mute.firstElementChild.innerHTML = muted ? VIDEO_MUTED_ICON : VIDEO_SOUND_ICON;
    row.mute.setAttribute("aria-label", (muted ? "Turn sound on" : "Mute") + (named ? " video" + named : ""));
    const duration = video ? video.duration : 0;
    row.seek.max = String(duration);
    const time = video ? videoTime(video) : 0;
    if (!row.seeking) row.seek.value = String(Math.min(time, duration));
    const shownTime = row.seeking ? Number(row.seek.value) : time;
    row.time.textContent = video ? formatVideoTime(shownTime) + " / " + formatVideoTime(duration) : "Waiting…";
  }

  // Where the bars go: over the picture showing now, or the list above it when there's no picture.
  function videoBarsHost() {
    if (pen.open) return elements.drawVideoLayer;
    return elements.presenter.hidden || elements.screenFrame.hidden ? elements.videoBars : elements.screenVideoLayer;
  }

  const VIDEO_BAR_HEIGHT = 40;
  const VIDEO_BAR_MARGIN = 6;
  const VIDEO_BAR_MIN_WIDTH = 170;
  const VIDEO_BAR_TIME_WIDTH = 230;
  const WHOLE_SCREEN = { left: 0, top: 0, width: 1, height: 1 };
  let videoBarsShownIn = null;

  // Puts each bar inside the bottom edge of its own video on the picture.
  function placeVideoBars() {
    const host = videoBarsShownIn;
    const inside = !!host && host !== elements.videoBars;
    const hostWidth = inside ? host.clientWidth : 0;
    const hostHeight = inside ? host.clientHeight : 0;
    for (const [videoId, row] of videoRows) {
      row.bar.classList.toggle("inside", inside);
      if (!inside) {
        row.bar.hidden = false;
        row.bar.classList.remove("narrow");
        row.bar.removeAttribute("style");
        continue;
      }
      row.bar.hidden = !row.shown || hostWidth === 0 || hostHeight === 0;
      const video = videoOf(videoId);
      const area = video ? video.area : WHOLE_SCREEN;
      let width = Math.min(Math.max(area.width * hostWidth - VIDEO_BAR_MARGIN * 2, VIDEO_BAR_MIN_WIDTH), hostWidth - VIDEO_BAR_MARGIN * 2);
      const center = (area.left + area.width / 2) * hostWidth;
      const left = Math.max(VIDEO_BAR_MARGIN, Math.min(center - width / 2, hostWidth - width - VIDEO_BAR_MARGIN));
      const top = Math.max(VIDEO_BAR_MARGIN, Math.min((area.top + area.height) * hostHeight, hostHeight) - VIDEO_BAR_HEIGHT - VIDEO_BAR_MARGIN);
      // The pen button keeps its corner of the picture.
      const penCorner = host === elements.screenVideoLayer && !elements.penButton.hidden ? 66 : 0;
      if (penCorner && top + VIDEO_BAR_HEIGHT > hostHeight - penCorner) width = Math.max(120, Math.min(width, hostWidth - penCorner - left));
      row.bar.style.left = Math.round(left) + "px";
      row.bar.style.top = Math.round(top) + "px";
      row.bar.style.width = Math.round(width) + "px";
      row.bar.classList.toggle("narrow", width < VIDEO_BAR_TIME_WIDTH);
    }
  }

  // A tap on the picture: shows the bar of the video under it and hides every other one. True when it did either.
  function tapVideoAt(across, down) {
    const status = currentVideo();
    if (!status || videoBarsShownIn === elements.videoBars) return false;
    let tappedId = null;
    for (const video of status.videos) {
      const area = video.area;
      if (across >= area.left && across <= area.left + area.width && down >= area.top && down <= area.top + area.height) tappedId = video.id;
    }
    let changed = false;
    for (const [videoId, row] of videoRows) {
      const shown = videoId === tappedId;
      if (row.shown !== shown) changed = true;
      row.shown = shown;
    }
    placeVideoBars();
    return changed || tappedId !== null;
  }

  // A play bar for each of the slide's own videos; off while paused, like Prev and Next.
  function renderVideo() {
    const liveState = session.liveState;
    const reported = currentVideo();
    // A video still waiting for its entrance animation has no bar yet.
    const shown = !!liveState && !!liveState.hasVideo && can("slides") && !(reported && reported.videos.length === 0);
    const status = shown ? reported : null;
    // Until the laptop reports, one idle bar holds the place.
    const videos = !shown ? [] : status ? status.videos : [null];
    tickVideo(videos.some((video) => !!video && video.playing));
    const wantedIds = videos.map((video) => (video ? video.id : ""));
    const currentIds = [...videoRows.keys()];
    const host = shown ? videoBarsHost() : null;
    elements.videoBars.hidden = host !== elements.videoBars;
    if (host !== videoBarsShownIn || wantedIds.join("\n") !== currentIds.join("\n")) {
      for (const videoId of currentIds) if (!wantedIds.includes(videoId)) videoRows.delete(videoId);
      for (const videoId of wantedIds) if (!videoRows.has(videoId)) videoRows.set(videoId, createVideoRow(videoId));
      if (videoBarsShownIn && videoBarsShownIn !== host) videoBarsShownIn.replaceChildren();
      videoBarsShownIn = host;
      if (host) host.replaceChildren(...wantedIds.map((videoId) => videoRows.get(videoId).bar));
    }
    videos.forEach((video, videoIndex) => renderVideoRow(videoRows.get(wantedIds[videoIndex]), video, videos.length > 1 ? videoIndex + 1 : 0));
    placeVideoBars();
  }

  // Sends one video's command and shows its effect at once; the next report confirms it.
  async function sendVideo(videoId, args, change) {
    const status = currentVideo();
    if (!(await sendCommand("video", { ...args, videoId })) || !status || session.video !== status) return;
    session.video = { ...status, videos: status.videos.map((video) => ({ ...video, time: videoTime(video), ...(video.id === videoId ? change : {}) })) };
    session.videoReceivedAt = Date.now();
    renderVideo();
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

  // Same as normalizeSearchText in the app's songSearch.ts, which made each song's searchText.
  function normalizeSearchText(text) {
    return text.toLowerCase().replace(/[\u2018\u2019]/g, "'").replace(/[\u201c\u201d]/g, '"').replace(/\s+/g, " ").trim();
  }

  function renderSongs() {
    if (!session.songs) return;
    const query = normalizeSearchText(session.songQuery);
    const matches = session.songs.filter((song) => !query || song.searchText.includes(query));
    const liveSongId = session.liveState && session.liveState.mode === "songs" ? session.liveState.liveSongId : null;
    elements.songList.replaceChildren(...(matches.length ? matches.map((song) => createRow({
      title: song.title,
      subtitle: song.artist,
      live: song.id === liveSongId,
      ready: isReady("playSong", { songId: song.id }),
      markLive: true,
      onSelect: () => openPreview({
        command: "playSong", args: { songId: song.id }, title: song.title, subtitle: song.artist, description: song.title,
        query: { kind: "songSlides", params: { songId: song.id } },
      }),
    })) : [createElement("div", "row-sub", "No songs found")]));
  }

  // ---- Sermons ----

  // Reloads each time the tab opens, since sermons are often written during the week.
  function loadSermons() {
    renderSermons();
  }

  // Phones see only the sermon on screen; tapping it goes to its slides.
  function renderSermons() {
    const liveState = session.liveState;
    const live = liveState && liveState.isSermon ? liveState : null;
    elements.sermonList.replaceChildren(live
      ? createRow({
        title: live.title || "Untitled sermon",
        subtitle: live.subtitle,
        live: true,
        markLive: true,
        onSelect: () => { selectTab("live"); rememberStep(); },
      })
      : createElement("div", "row-sub", "No sermon is on screen right now."));
  }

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
      onSelect: () => openPreview({
        command: "playLineupEntry", args: { lineupId: openLineup.id, entryId: entry.id },
        title: entry.title, subtitle: openLineup.name + " · item " + (entryIndex + 1), description: entry.title + " (" + openLineup.name + ")",
        query: { kind: "lineupEntrySlides", params: { lineupId: openLineup.id, entryId: entry.id } },
      }),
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
          openPreview({
            command: "playVerse", args: verseArgs(book.name, verseIndex), title: reference, description: reference,
            slides: [{ label: "Verse " + verse.label, text: verse.text }],
          });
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

  // ---- Sermon presenter view ----

  const NOTES_SIZES = [13, 15, 17, 20, 24, 28, 32];
  const NOTES_SIZE_KEY = "lumen-remote-notes-size";
  const CONTROLS_HIDDEN_KEY = "lumen-remote-controls-hidden";

  // Folds the bottom controls down to their Show controls bar, to give the page more room; the phone remembers it.
  function setControlsHidden(hidden, remember = true) {
    elements.controls.classList.toggle("collapsed", hidden);
    elements.controlsToggle.setAttribute("aria-expanded", String(!hidden));
    elements.controlsToggle.setAttribute("aria-label", hidden ? "Show the controls" : "Hide the controls");
    elements.controlsToggleLabel.textContent = hidden ? "Show controls" : "Hide controls";
    if (!remember) return;
    try { window.localStorage.setItem(CONTROLS_HIDDEN_KEY, hidden ? "1" : "0"); } catch { /* storage unavailable */ }
  }
  const DEFAULT_SCREEN_ASPECT = 16 / 9;

  const presenter = {
    // The server's latest picture of the audience screen.
    screen: { version: 0, available: false },
    imageVersion: -1,
    // The picture both views show, downloaded once per version.
    imageUrl: "",
    imageLoading: false,
    notesSizeIndex: readNotesSize(),
    timerStartedAt: 0,
    timerInterval: null,
  };

  function readNotesSize() {
    try {
      const saved = window.localStorage.getItem(NOTES_SIZE_KEY);
      const stored = saved === null ? NaN : Number(saved);
      return Number.isInteger(stored) && stored >= 0 && stored < NOTES_SIZES.length ? stored : 2;
    } catch { return 2; }
  }

  function changeNotesSize(step) {
    presenter.notesSizeIndex = Math.max(0, Math.min(NOTES_SIZES.length - 1, presenter.notesSizeIndex + step));
    try { window.localStorage.setItem(NOTES_SIZE_KEY, String(presenter.notesSizeIndex)); } catch { /* storage unavailable */ }
    renderPresenter();
  }

  function screenUrl() {
    return "/remote/screen?" + new URLSearchParams({ key: pairingKey, token: session.token || "", v: String(presenter.screen.version) }).toString();
  }

  // True while the Live tab's picture or the full-screen view is showing on a phone that's awake.
  function pictureWanted() {
    if (!presenter.screen.available || screenStream.playing || document.visibilityState !== "visible") return false;
    const liveState = session.liveState;
    return pen.open || (session.activeTab === "live" && !!liveState && liveState.isSermon === true);
  }

  // Downloads the newest picture once for both views; a newer one waits until this one arrives.
  async function loadScreenPicture() {
    if (presenter.imageLoading || !pictureWanted() || presenter.imageVersion === presenter.screen.version) return;
    const version = presenter.screen.version;
    presenter.imageLoading = true;
    try {
      const response = await fetch(screenUrl(), { cache: "no-store" });
      if (response.ok) {
        const imageUrl = URL.createObjectURL(await response.blob());
        const previousUrl = presenter.imageUrl;
        presenter.imageUrl = imageUrl;
        elements.screenImage.src = imageUrl;
        elements.drawImage.src = imageUrl;
        if (previousUrl) setTimeout(() => URL.revokeObjectURL(previousUrl), 1000);
      }
    } catch { /* the next picture tries again */ }
    presenter.imageVersion = version;
    presenter.imageLoading = false;
    loadScreenPicture();
  }

  // ---- Live video of the audience screen (WebRTC); the pictures above stay as the fallback ----

  const STREAM_RETRY_MS = [1000, 4000, 10000, 30000, 60000];
  const STREAM_START_MS = 8000;
  const STREAM_LINGER_MS = 4000;
  const STREAM_GATHER_MS = 1000;

  const screenStream = { connection: null, playing: false, attempt: 0, retryTimer: null, lingerTimer: null, startTimer: null };

  // True while a sermon is on screen for this phone to watch.
  function screenStreamOffered() {
    if (typeof RTCPeerConnection !== "function" || !session.token) return false;
    const liveState = session.liveState;
    return !!liveState && liveState.isSermon === true && liveState.presenting !== false;
  }

  // True while the Live tab or the full-screen view is showing on a phone that's awake.
  function screenStreamWatched() {
    return document.visibilityState === "visible" && (pen.open || session.activeTab === "live");
  }

  // Starts the live video when it's wanted; ends it with the show, or a few seconds after the phone looks away.
  function syncScreenStream() {
    const offered = screenStreamOffered();
    if (offered && screenStreamWatched()) {
      clearTimeout(screenStream.lingerTimer);
      screenStream.lingerTimer = null;
      if (!screenStream.connection && !screenStream.retryTimer) startScreenStream();
      for (const video of [elements.screenVideo, elements.drawVideo]) {
        if (video.srcObject && video.paused) video.play().catch(() => { /* plays on the next try */ });
      }
      return;
    }
    clearTimeout(screenStream.retryTimer);
    screenStream.retryTimer = null;
    screenStream.attempt = 0;
    if (!offered) {
      clearTimeout(screenStream.lingerTimer);
      screenStream.lingerTimer = null;
      stopScreenStream();
      return;
    }
    if (!screenStream.connection || screenStream.lingerTimer) return;
    screenStream.lingerTimer = setTimeout(() => {
      screenStream.lingerTimer = null;
      if (!screenStreamWatched()) stopScreenStream();
    }, STREAM_LINGER_MS);
  }

  // Swaps the picture for the live video, or back.
  function setScreenStreamPlaying(playing) {
    if (screenStream.playing === playing) return;
    screenStream.playing = playing;
    if (playing) {
      screenStream.attempt = 0;
      clearTimeout(screenStream.startTimer);
    } else {
      // The picture last downloaded is old by now.
      presenter.imageVersion = -1;
    }
    elements.screenFrame.classList.toggle("live", playing);
    elements.drawSurface.classList.toggle("live", playing);
    renderPresenter();
    renderPen();
    layoutPen();
    renderVideo();
  }

  function stopScreenStream() {
    const connection = screenStream.connection;
    if (!connection) return;
    screenStream.connection = null;
    clearTimeout(screenStream.startTimer);
    connection.close();
    for (const video of [elements.screenVideo, elements.drawVideo]) video.srcObject = null;
    setScreenStreamPlaying(false);
    if (session.token) postJson("/remote/stream", { stop: true }).catch(() => { /* the laptop notices on its own */ });
  }

  // Goes back to pictures and tries the video again later, waiting longer each time.
  function failScreenStream(connection) {
    if (screenStream.connection !== connection) return;
    stopScreenStream();
    const delay = STREAM_RETRY_MS[Math.min(screenStream.attempt, STREAM_RETRY_MS.length - 1)];
    screenStream.attempt += 1;
    clearTimeout(screenStream.retryTimer);
    screenStream.retryTimer = setTimeout(() => {
      screenStream.retryTimer = null;
      syncScreenStream();
    }, delay);
  }

  function iceGathered(connection) {
    if (connection.iceGatheringState === "complete") return Promise.resolve();
    return new Promise((resolve) => {
      const timer = setTimeout(resolve, STREAM_GATHER_MS);
      connection.addEventListener("icegatheringstatechange", () => {
        if (connection.iceGatheringState !== "complete") return;
        clearTimeout(timer);
        resolve();
      });
    });
  }

  // Asks the laptop for the audience screen as live video.
  async function startScreenStream() {
    const connection = new RTCPeerConnection({ iceServers: [] });
    screenStream.connection = connection;
    screenStream.startTimer = setTimeout(() => failScreenStream(connection), STREAM_START_MS);
    connection.addEventListener("track", (event) => {
      if (screenStream.connection !== connection) return;
      // Shows each frame as it arrives instead of holding some back.
      if (event.receiver && "jitterBufferTarget" in event.receiver) event.receiver.jitterBufferTarget = 0;
      const media = new MediaStream([event.track]);
      for (const video of [elements.screenVideo, elements.drawVideo]) {
        video.srcObject = media;
        video.play().catch(() => { /* plays on the next try */ });
      }
    });
    connection.addEventListener("connectionstatechange", () => {
      if (["failed", "closed", "disconnected"].includes(connection.connectionState)) failScreenStream(connection);
    });
    try {
      connection.addTransceiver("video", { direction: "recvonly" });
      await connection.setLocalDescription(await connection.createOffer());
      await iceGathered(connection);
      if (screenStream.connection !== connection) return;
      const { payload } = await postJson("/remote/stream", { offer: connection.localDescription.sdp });
      if (screenStream.connection !== connection) return;
      if (!payload || typeof payload.answer !== "string") return failScreenStream(connection);
      await connection.setRemoteDescription({ type: "answer", sdp: payload.answer });
    } catch {
      failScreenStream(connection);
    }
  }

  function formatElapsed(milliseconds) {
    const totalSeconds = Math.floor(milliseconds / 1000);
    const hours = Math.floor(totalSeconds / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    const seconds = String(totalSeconds % 60).padStart(2, "0");
    return hours > 0 ? hours + ":" + String(minutes).padStart(2, "0") + ":" + seconds : minutes + ":" + seconds;
  }

  function renderTimer() {
    elements.presenterTimer.textContent = formatElapsed(Date.now() - presenter.timerStartedAt);
  }

  // Counts from when a sermon comes on screen.
  function startTimer() {
    if (presenter.timerInterval) return;
    presenter.timerStartedAt = Date.now();
    renderTimer();
    presenter.timerInterval = setInterval(renderTimer, 1000);
  }

  function stopTimer() {
    clearInterval(presenter.timerInterval);
    presenter.timerInterval = null;
  }

  // A sermon on screen shows a picture of the audience screen, the slide count, a timer and (if allowed) its notes.
  function renderPresenter() {
    const liveState = session.liveState;
    const visible = !!liveState && liveState.isSermon === true;
    elements.presenter.hidden = !visible;
    const pictured = visible && (presenter.screen.available || screenStream.playing);
    elements.screenFrame.hidden = !pictured;
    elements.currentCard.hidden = pictured;
    if (!visible) {
      stopTimer();
      return;
    }
    loadScreenPicture();
    elements.penButton.hidden = !can("draw");
    elements.slideCount.textContent = liveState.current
      ? "Slide " + (liveState.slideIndex + 1) + " of " + liveState.slideCount
      : liveState.slideCount + (liveState.slideCount === 1 ? " slide" : " slides");
    elements.notesCard.hidden = !can("notes");
    const note = liveState.current && liveState.current.note;
    elements.notesText.textContent = note || "No notes for this slide";
    elements.notesText.classList.toggle("empty", !note);
    elements.notesText.style.fontSize = NOTES_SIZES[presenter.notesSizeIndex] + "px";
    elements.notesSmaller.disabled = presenter.notesSizeIndex === 0;
    elements.notesLarger.disabled = presenter.notesSizeIndex === NOTES_SIZES.length - 1;
    startTimer();
  }

  // ---- Pen: draws on the audience screen ----

  const INK_COLORS = ["#ef4444", "#facc15", "#ffffff", "#38bdf8", "#22c55e", "#111111"];
  const INK_COLOR_NAMES = ["Red", "Yellow", "White", "Blue", "Green", "Black"];
  const INK_SCALE = 10000;
  const INK_WIDTH = 6;
  const MAX_INK_STROKES = 80;
  const MAX_INK_POINTS = 600;
  const MIN_POINT_GAP = 12;
  const MAX_UNDO_STEPS = 100;
  const INK_SEND_INTERVAL_MS = 80;

  const pen = {
    open: false,
    color: INK_COLORS[0],
    slideKey: null,
    strokes: [],
    undoStack: [],
    redoStack: [],
    // The finger on the drawing: its pointer and the strokes as they were before it touched.
    drawing: null,
    sending: false,
    sendAgain: false,
    sendTimer: null,
    lastSentAt: 0,
  };

  function openPen() {
    if (session.paused) return showToast("Paused by the operator");
    if (session.holdMode) return showToast("Tap Resume first — the pen draws on the screen");
    if (pen.open) return;
    pen.open = true;
    elements.drawView.hidden = false;
    rememberStep();
    renderPen();
    layoutPen();
    enterLandscape();
    syncScreenStream();
    renderVideo();
  }

  function closePen() {
    if (!pen.open) return;
    pen.open = false;
    pen.drawing = null;
    elements.drawView.hidden = true;
    leaveLandscape();
    syncScreenStream();
    renderVideo();
  }

  // Asks for full screen in landscape; a phone that refuses gets the view turned a quarter instead.
  async function enterLandscape() {
    try {
      if (!document.fullscreenElement && document.documentElement.requestFullscreen) {
        await document.documentElement.requestFullscreen({ navigationUI: "hide" });
      }
    } catch { /* full screen not allowed here */ }
    try {
      if (window.screen.orientation && window.screen.orientation.lock) await window.screen.orientation.lock("landscape");
    } catch { /* orientation lock not supported */ }
    layoutPen();
  }

  async function leaveLandscape() {
    try { if (window.screen.orientation && window.screen.orientation.unlock) window.screen.orientation.unlock(); } catch { /* not supported */ }
    try { if (document.fullscreenElement) await document.exitFullscreen(); } catch { /* already left */ }
  }

  function screenAspect() {
    const video = elements.drawVideo;
    if (screenStream.playing && video.videoWidth > 0 && video.videoHeight > 0) return video.videoWidth / video.videoHeight;
    const image = elements.drawImage;
    return image.naturalWidth > 0 && image.naturalHeight > 0 ? image.naturalWidth / image.naturalHeight : DEFAULT_SCREEN_ASPECT;
  }

  // Sizes the picture to the room left between Prev and Next, keeping the screen's shape.
  function layoutPen() {
    if (!pen.open) return;
    elements.drawStage.classList.toggle("rotated", window.innerHeight > window.innerWidth);
    const roomWidth = elements.drawArea.clientWidth;
    const roomHeight = elements.drawArea.clientHeight;
    if (roomWidth === 0 || roomHeight === 0) return;
    const aspect = screenAspect();
    let surfaceWidth = roomWidth;
    let surfaceHeight = roomWidth / aspect;
    if (surfaceHeight > roomHeight) {
      surfaceHeight = roomHeight;
      surfaceWidth = roomHeight * aspect;
    }
    elements.drawSurface.style.width = Math.floor(surfaceWidth) + "px";
    elements.drawSurface.style.height = Math.floor(surfaceHeight) + "px";
    const pixelRatio = window.devicePixelRatio || 1;
    elements.drawCanvas.width = Math.round(Math.floor(surfaceWidth) * pixelRatio);
    elements.drawCanvas.height = Math.round(Math.floor(surfaceHeight) * pixelRatio);
    drawInk();
    placeVideoBars();
  }

  function renderPen() {
    if (!pen.open) return;
    const available = presenter.screen.available || screenStream.playing;
    elements.drawEmpty.hidden = available;
    elements.drawImage.hidden = !presenter.screen.available;
    if (available) loadScreenPicture();
    elements.drawUndo.disabled = pen.undoStack.length === 0;
    elements.drawRedo.disabled = pen.redoStack.length === 0;
    elements.drawClear.disabled = pen.strokes.length === 0;
    const live = !session.holdMode && !session.paused;
    elements.drawPrevious.disabled = !live;
    elements.drawNext.disabled = !live;
    for (const button of elements.drawColors.children) {
      button.setAttribute("aria-checked", String(button.dataset.color === pen.color));
    }
  }

  function drawInk() {
    const canvas = elements.drawCanvas;
    const context = canvas.getContext("2d");
    context.clearRect(0, 0, canvas.width, canvas.height);
    context.lineCap = "round";
    context.lineJoin = "round";
    for (const stroke of pen.strokes) {
      const lineWidth = (stroke.width / 1000) * canvas.height;
      const pointAt = (offset) => [(stroke.points[offset] / INK_SCALE) * canvas.width, (stroke.points[offset + 1] / INK_SCALE) * canvas.height];
      context.strokeStyle = stroke.color;
      context.fillStyle = stroke.color;
      if (stroke.points.length === 2) {
        const [dotX, dotY] = pointAt(0);
        context.beginPath();
        context.arc(dotX, dotY, lineWidth / 2, 0, Math.PI * 2);
        context.fill();
        continue;
      }
      context.lineWidth = lineWidth;
      context.beginPath();
      const [startX, startY] = pointAt(0);
      context.moveTo(startX, startY);
      for (let offset = 2; offset < stroke.points.length; offset += 2) {
        const [pointX, pointY] = pointAt(offset);
        context.lineTo(pointX, pointY);
      }
      context.stroke();
    }
  }

  const toInk = (fraction) => Math.max(0, Math.min(INK_SCALE, Math.round(fraction * INK_SCALE)));

  // Where a finger is on the screen picture, in 0–10000 across and down, turned with the view.
  function inkPoint(pointerEvent) {
    const rect = elements.drawCanvas.getBoundingClientRect();
    const rotated = elements.drawStage.classList.contains("rotated");
    const across = rotated ? (pointerEvent.clientY - rect.top) / rect.height : (pointerEvent.clientX - rect.left) / rect.width;
    const down = rotated ? (rect.right - pointerEvent.clientX) / rect.width : (pointerEvent.clientY - rect.top) / rect.height;
    return [toInk(across), toInk(down)];
  }

  function startStroke(pointerEvent) {
    if (pen.drawing || !presenter.screen.available) return;
    if (session.paused) return showToast("Paused by the operator");
    if (session.holdMode) return showToast("Tap Resume first — the pen draws on the screen");
    if (pen.strokes.length >= MAX_INK_STROKES) return showToast("That's a lot of ink — tap Clear to start again");
    pointerEvent.preventDefault();
    elements.drawCanvas.setPointerCapture(pointerEvent.pointerId);
    pen.drawing = { pointerId: pointerEvent.pointerId, before: pen.strokes, slideKey: pen.slideKey };
    pen.strokes = [...pen.strokes, { color: pen.color, width: INK_WIDTH, points: inkPoint(pointerEvent) }];
    drawInk();
    scheduleInkSend();
  }

  function addPoint(pointerEvent) {
    const stroke = pen.strokes[pen.strokes.length - 1];
    const [pointX, pointY] = inkPoint(pointerEvent);
    const lastX = stroke.points[stroke.points.length - 2];
    const lastY = stroke.points[stroke.points.length - 1];
    if (Math.hypot(pointX - lastX, pointY - lastY) < MIN_POINT_GAP) return;
    if (stroke.points.length >= MAX_INK_POINTS * 2) {
      // A long line carries on as a new stroke from where this one stopped.
      if (pen.strokes.length >= MAX_INK_STROKES) return;
      pen.strokes.push({ color: stroke.color, width: stroke.width, points: [lastX, lastY, pointX, pointY] });
      return;
    }
    stroke.points.push(pointX, pointY);
  }

  function moveStroke(pointerEvent) {
    if (!pen.drawing || pointerEvent.pointerId !== pen.drawing.pointerId) return;
    const pointerEvents = pointerEvent.getCoalescedEvents ? pointerEvent.getCoalescedEvents() : [];
    for (const coalesced of pointerEvents.length > 0 ? pointerEvents : [pointerEvent]) addPoint(coalesced);
    drawInk();
    scheduleInkSend();
  }

  function endStroke(pointerEvent) {
    if (!pen.drawing || pointerEvent.pointerId !== pen.drawing.pointerId) return;
    const { before, slideKey } = pen.drawing;
    pen.drawing = null;
    if (slideKey !== pen.slideKey) return;
    const stroke = pen.strokes[pen.strokes.length - 1];
    const tapped = pointerEvent.type === "pointerup" && pen.strokes.length === before.length + 1 && stroke.points.length === 2;
    // A tap on a video, or away from an open bar, works the video's controls instead of leaving a dot.
    if (tapped && tapVideoAt(stroke.points[0] / INK_SCALE, stroke.points[1] / INK_SCALE)) {
      pen.strokes = before;
      drawInk();
      sendInkNow();
      return;
    }
    pushUndo(before);
    pen.redoStack = [];
    renderPen();
    sendInkNow();
  }

  function pushUndo(strokes) {
    pen.undoStack.push(strokes);
    if (pen.undoStack.length > MAX_UNDO_STEPS) pen.undoStack.shift();
  }

  // Replaces the drawing with an earlier or later one and sends it.
  function setStrokes(strokes) {
    pen.strokes = strokes;
    drawInk();
    renderPen();
    sendInkNow();
  }

  function undoInk() {
    if (pen.drawing || pen.undoStack.length === 0) return;
    pen.redoStack.push(pen.strokes);
    setStrokes(pen.undoStack.pop());
  }

  function redoInk() {
    if (pen.drawing || pen.redoStack.length === 0) return;
    pushUndo(pen.strokes);
    setStrokes(pen.redoStack.pop());
  }

  function clearInk() {
    if (pen.drawing || pen.strokes.length === 0) return;
    pushUndo(pen.strokes);
    pen.redoStack = [];
    setStrokes([]);
  }

  // A new slide starts with no drawing; Lumen clears it from the screen itself.
  function syncPenSlide() {
    const slideKey = session.liveState ? session.liveState.slideKey : null;
    if (slideKey === pen.slideKey) return;
    pen.slideKey = slideKey;
    pen.strokes = [];
    pen.undoStack = [];
    pen.redoStack = [];
    pen.drawing = null;
    if (pen.open) drawInk();
  }

  function scheduleInkSend() {
    if (pen.sendTimer) return;
    const wait = Math.max(0, INK_SEND_INTERVAL_MS - (Date.now() - pen.lastSentAt));
    pen.sendTimer = setTimeout(() => {
      pen.sendTimer = null;
      sendInk();
    }, wait);
  }

  function sendInkNow() {
    clearTimeout(pen.sendTimer);
    pen.sendTimer = null;
    sendInk();
  }

  // Sends the whole drawing; one request at a time, the latest drawing wins.
  async function sendInk() {
    if (!pen.slideKey) return;
    if (pen.sending) {
      pen.sendAgain = true;
      return;
    }
    pen.sending = true;
    pen.lastSentAt = Date.now();
    try {
      const { status, payload } = await postJson("/remote/ink", { ink: { slideKey: pen.slideKey, strokes: pen.strokes } });
      if (status === 401) handleSessionLost(payload && payload.error);
      else if (status === 423) showToast("Paused by the operator");
      else if (status === 403) showToast("Drawing isn't allowed on this phone");
      else if (status === 409 && payload && payload.error === "not-in-control") {
        showToast(capitalize(payload.ownerLabel || "Someone") + " is presenting — tap Ask to take over");
      } else if (status !== 200 && status !== 409) showToast("Couldn't send the drawing");
    } catch {
      showToast("Not connected — retrying…");
    }
    pen.sending = false;
    if (pen.sendAgain) {
      pen.sendAgain = false;
      sendInk();
    }
  }

  function buildColorButtons() {
    elements.drawColors.replaceChildren(...INK_COLORS.map((color, colorIndex) => {
      const button = createElement("button", "draw-color");
      button.dataset.color = color;
      button.style.background = color;
      button.setAttribute("role", "radio");
      button.setAttribute("aria-label", INK_COLOR_NAMES[colorIndex]);
      button.addEventListener("click", () => {
        pen.color = color;
        renderPen();
      });
      return button;
    }));
  }

  // ---- Back navigation (top-left button and the phone's own back gesture) ----

  // The step Back would undo right now, or null when already at the start.
  function backStep() {
    if (pen.open) return "pen";
    if (session.activeTab === "bible" && session.bibleChapter !== null) return "chapter";
    if (session.activeTab === "bible" && session.bibleBook) return "book";
    if (session.activeTab === "lineups" && session.openLineupId) return "lineup";
    if (session.activeTab !== session.homeTab) return "tab";
    return null;
  }

  function goBack() {
    const step = backStep();
    if (step === "pen") {
      closePen();
    } else if (step === "chapter") {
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

  function stepBack() {
    if (session.historyDepth > 0) window.history.back();
    else goBack();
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
  elements.backButton.addEventListener("click", stepBack);
  window.addEventListener("popstate", () => {
    session.historyDepth = Math.max(0, session.historyDepth - 1);
    if (session.skipNextPop) {
      session.skipNextPop = false;
      return;
    }
    if (session.preview) closePreview(true);
    else goBack();
  });
  elements.versionButton.addEventListener("click", toggleVersionList);
  elements.penButton.addEventListener("click", openPen);
  elements.presenterTimer.addEventListener("click", () => {
    presenter.timerStartedAt = Date.now();
    renderTimer();
  });
  elements.notesSmaller.addEventListener("click", () => changeNotesSize(-1));
  elements.notesLarger.addEventListener("click", () => changeNotesSize(1));
  buildColorButtons();
  elements.drawUndo.addEventListener("click", undoInk);
  elements.drawRedo.addEventListener("click", redoInk);
  elements.drawClear.addEventListener("click", clearInk);
  elements.drawClose.addEventListener("click", stepBack);
  elements.drawPrevious.addEventListener("click", () => sendCommand("previous"));
  elements.drawNext.addEventListener("click", () => sendCommand("next"));
  elements.drawCanvas.addEventListener("pointerdown", startStroke);
  elements.drawCanvas.addEventListener("pointermove", moveStroke);
  elements.drawCanvas.addEventListener("pointerup", endStroke);
  elements.drawCanvas.addEventListener("pointercancel", endStroke);
  elements.drawImage.addEventListener("load", layoutPen);
  for (const picture of [elements.screenImage, elements.screenVideo]) {
    picture.addEventListener(picture === elements.screenImage ? "load" : "resize", placeVideoBars);
  }
  window.addEventListener("resize", placeVideoBars);
  elements.screenFrame.addEventListener("click", (clickEvent) => {
    if (clickEvent.target.closest("button, input, .video-bar")) return;
    const rect = elements.screenVideoLayer.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) tapVideoAt((clickEvent.clientX - rect.left) / rect.width, (clickEvent.clientY - rect.top) / rect.height);
  });
  elements.drawVideo.addEventListener("resize", layoutPen);
  for (const video of [elements.screenVideo, elements.drawVideo]) {
    video.addEventListener("playing", () => {
      if (screenStream.connection && video.srcObject) setScreenStreamPlaying(true);
    });
  }
  window.addEventListener("resize", layoutPen);
  elements.previewCancel.addEventListener("click", () => closePreview(false));
  elements.previewShow.addEventListener("click", showPreview);
  elements.previewSheet.addEventListener("click", (clickEvent) => { if (clickEvent.target === elements.previewSheet) closePreview(false); });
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
  elements.controlsToggle.addEventListener("click", () => setControlsHidden(!elements.controls.classList.contains("collapsed")));
  try { setControlsHidden(window.localStorage.getItem(CONTROLS_HIDDEN_KEY) === "1", false); } catch { /* storage unavailable */ }
  elements.songSearch.addEventListener("input", () => { session.songQuery = elements.songSearch.value; renderSongs(); });

  document.addEventListener("visibilitychange", () => {
    syncScreenStream();
    if (document.visibilityState !== "visible") return;
    keepScreenAwake();
    loadScreenPicture();
    // Phones often drop the stream while locked; reconnect straight away.
    if (session.token && (!session.eventSource || session.eventSource.readyState === EventSource.CLOSED)) claim();
  });

  keepScreenAwake();
  claim();
})();
