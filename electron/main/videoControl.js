// Pure checks for the live video controls relayed between the operator and the audience windows.

const VIDEO_ACTIONS = ["play", "pause", "seek", "mute", "unmute"];
const MAX_SECONDS = 24 * 60 * 60;
const MAX_VIDEO_ID_LENGTH = 80;
const MAX_VIDEOS = 12;

const isSeconds = (value) => typeof value === "number" && Number.isFinite(value) && value >= 0 && value <= MAX_SECONDS;

const isVideoId = (value) => typeof value === "string" && value.length > 0 && value.length <= MAX_VIDEO_ID_LENGTH;

// The operator's command with only known fields, or null when it's not valid; videoId names one video on the slide.
function cleanVideoCommand(input) {
  if (!input || typeof input !== "object" || !VIDEO_ACTIONS.includes(input.action)) return null;
  if (input.videoId !== undefined && !isVideoId(input.videoId)) return null;
  const target = input.videoId === undefined ? {} : { videoId: input.videoId };
  if (input.action !== "seek") return { action: input.action, ...target };
  return isSeconds(input.time) ? { action: "seek", time: input.time, ...target } : null;
}

const isShare = (value) => typeof value === "number" && Number.isFinite(value) && value >= -8 && value <= 8;

// Where a video sits on the screen, as fractions of its width and height.
function cleanVideoArea(input) {
  if (!input || typeof input !== "object") return null;
  const { left, top, width, height } = input;
  return [left, top, width, height].every(isShare) ? { left, top, width, height } : null;
}

function cleanVideoState(input) {
  if (!input || typeof input !== "object") return null;
  const { id, playing, time, duration, muted } = input;
  const area = cleanVideoArea(input.area);
  if (!isVideoId(id) || typeof playing !== "boolean" || typeof muted !== "boolean" || !isSeconds(time) || !isSeconds(duration) || !area) return null;
  return { id, playing, time, duration, muted, area };
}

// An audience window's report of its slide's videos, or null when it's not valid.
function cleanVideoStatus(input) {
  if (!input || typeof input !== "object") return null;
  const { slideKey, videos } = input;
  if (typeof slideKey !== "string" || slideKey.length > 400) return null;
  if (!Array.isArray(videos) || videos.length > MAX_VIDEOS) return null;
  const cleaned = videos.map(cleanVideoState);
  return cleaned.every(Boolean) ? { slideKey, videos: cleaned } : null;
}

module.exports = { cleanVideoCommand, cleanVideoStatus };
