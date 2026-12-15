// Runs in Lumen's hidden window: captures the audience window and sends it to each phone as live video.
(() => {
  "use strict";

  const MAX_VIEWERS = 4;
  const FRAME_RATE = 30;
  const MAX_BITRATE = 2500000;
  const GATHER_MS = 1500;
  const START_BITRATE_KBPS = 1500;

  const bridge = window.screenStream;
  // One connection per phone, by its pairing id.
  const viewers = new Map();
  let capture = null;
  let queue = Promise.resolve();

  function endCapture() {
    if (!capture) return;
    const ended = capture;
    capture = null;
    for (const track of ended.stream.getTracks()) track.stop();
  }

  // Closes a phone's connection; the capture stops with the last one.
  function closeViewer(viewerId, connection) {
    const current = viewers.get(viewerId);
    if (!current || (connection && current !== connection)) return;
    viewers.delete(viewerId);
    current.close();
    if (viewers.size === 0) endCapture();
    bridge.sendViewers(viewers.size);
  }

  function endAll() {
    for (const viewerId of [...viewers.keys()]) closeViewer(viewerId);
    endCapture();
  }

  // The audience window as a video track, reused while it stays the same window and size.
  async function captureSource(request) {
    const liveTrack = capture && capture.stream.getVideoTracks()[0];
    if (capture && capture.key === request.sourceKey && liveTrack && liveTrack.readyState === "live") return capture.stream;
    endAll();
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: {
        mandatory: {
          chromeMediaSource: "tab",
          chromeMediaSourceId: request.sourceId,
          minWidth: request.width, maxWidth: request.width,
          minHeight: request.height, maxHeight: request.height,
          maxFrameRate: FRAME_RATE,
        },
      },
    });
    const track = stream.getVideoTracks()[0];
    track.contentHint = "motion";
    track.addEventListener("ended", () => {
      if (capture && capture.stream === stream) endAll();
    });
    capture = { key: request.sourceKey, stream };
    return stream;
  }

  // Keeps the frame rate up when the Wi-Fi is weak, at the cost of sharpness.
  async function tuneSender(sender) {
    const parameters = sender.getParameters();
    if (!parameters.encodings || parameters.encodings.length === 0) return;
    parameters.degradationPreference = "maintain-framerate";
    parameters.encodings[0].maxBitrate = MAX_BITRATE;
    parameters.encodings[0].maxFramerate = FRAME_RATE;
    try { await sender.setParameters(parameters); } catch { /* the defaults still play */ }
  }

  // Asks the encoder to start sharp instead of working up from a blurry picture.
  function withStartBitrate(offer) {
    const lines = offer.split(/\r?\n/);
    const videoTypes = lines.map((line) => /^a=rtpmap:(\d+) (?:VP8|VP9|H264|AV1)\//.exec(line)).filter(Boolean).map((match) => match[1]);
    const hint = "x-google-start-bitrate=" + START_BITRATE_KBPS;
    const result = [];
    for (const line of lines) {
      const format = /^a=fmtp:(\d+) /.exec(line);
      result.push(format && videoTypes.includes(format[1]) ? line + ";" + hint : line);
      const codec = /^a=rtpmap:(\d+) /.exec(line);
      if (!codec || !videoTypes.includes(codec[1])) continue;
      if (!lines.some((other) => other.startsWith("a=fmtp:" + codec[1] + " "))) result.push("a=fmtp:" + codec[1] + " " + hint);
    }
    return result.join("\r\n");
  }

  async function acceptOffer(connection, offer) {
    try {
      await connection.setRemoteDescription({ type: "offer", sdp: withStartBitrate(offer) });
    } catch {
      await connection.setRemoteDescription({ type: "offer", sdp: offer });
    }
  }

  // Waits for this computer's network addresses, which the answer must carry.
  function gathered(connection) {
    if (connection.iceGatheringState === "complete") return Promise.resolve();
    return new Promise((resolve) => {
      const timer = setTimeout(resolve, GATHER_MS);
      connection.addEventListener("icegatheringstatechange", () => {
        if (connection.iceGatheringState !== "complete") return;
        clearTimeout(timer);
        resolve();
      });
    });
  }

  async function answerOffer(request) {
    let connection = null;
    try {
      if (!viewers.has(request.viewerId) && viewers.size >= MAX_VIEWERS) throw new Error("full");
      const stream = await captureSource(request);
      const previous = viewers.get(request.viewerId);
      if (previous) previous.close();
      const opened = new RTCPeerConnection({ iceServers: [] });
      connection = opened;
      viewers.set(request.viewerId, opened);
      opened.addEventListener("connectionstatechange", () => {
        if (opened.connectionState === "failed" || opened.connectionState === "closed") closeViewer(request.viewerId, opened);
      });
      await acceptOffer(opened, request.offer);
      const transceiver = opened.getTransceivers().find((candidate) => candidate.receiver.track.kind === "video");
      if (!transceiver) throw new Error("no video");
      transceiver.direction = "sendonly";
      await transceiver.sender.replaceTrack(stream.getVideoTracks()[0]);
      await opened.setLocalDescription(await opened.createAnswer());
      await tuneSender(transceiver.sender);
      await gathered(opened);
      bridge.sendAnswer({ requestId: request.requestId, answer: opened.localDescription.sdp });
    } catch {
      if (connection) closeViewer(request.viewerId, connection);
      bridge.sendAnswer({ requestId: request.requestId, answer: null });
    }
    bridge.sendViewers(viewers.size);
  }

  bridge.onOffer((request) => {
    queue = queue.then(() => answerOffer(request));
  });
  bridge.onStop((viewerId) => {
    queue = queue.then(() => closeViewer(viewerId));
  });
  bridge.onSource((sourceKey) => {
    queue = queue.then(() => {
      if (capture && capture.key !== sourceKey) endAll();
    });
  });
})();
