// The slide videos playing on an audience screen, so the operator's live controls can play, pause, seek and mute each one.

type VideoAction = { action: "play" | "pause" | "mute" | "unmute" } | { action: "seek"; time: number };

// videoId names one video on the slide; without it the command reaches them all.
export type VideoCommand = VideoAction & { videoId?: string };

// Where a video sits on the screen, as fractions of its width and height.
export type VideoArea = { left: number; top: number; width: number; height: number };

export type VideoState = { id: string; playing: boolean; time: number; duration: number; muted: boolean; area: VideoArea };

export type VideoStatus = { slideKey: string; videos: VideoState[] };

// The id of the video behind a slide; a video placed on it goes by its box's id.
export const BACKGROUND_VIDEO_ID = "background";

type VideoSlide = { videoPlayback?: unknown; textBoxes?: { image?: string; videoPlayback?: unknown }[] };

// True when the slide has its own video: behind it, or placed on it.
export function slideHasVideo(slide: VideoSlide | undefined) {
  return !!slide && (!!slide.videoPlayback || (slide.textBoxes ?? []).some((box) => !!box.image && !!box.videoPlayback));
}

const registered: { id: string; video: HTMLVideoElement }[] = [];
// Videos the operator paused, which the looping watchdog must not restart.
const heldPaused = new WeakSet<HTMLVideoElement>();

export function registerAudienceVideo(id: string, video: HTMLVideoElement): () => void {
  const entry = { id, video };
  registered.push(entry);
  return () => {
    const index = registered.indexOf(entry);
    if (index !== -1) registered.splice(index, 1);
    heldPaused.delete(video);
  };
}

export const isHeldPaused = (video: HTMLVideoElement) => heldPaused.has(video);

// Keeps a video that waits for Play from being started by the looping watchdog.
export const holdPaused = (video: HTMLVideoElement) => heldPaused.add(video);

export function runVideoCommand(command: VideoCommand) {
  for (const { id, video } of registered) {
    if (command.videoId && command.videoId !== id) continue;
    if (command.action === "play") {
      heldPaused.delete(video);
      if (video.ended) video.currentTime = 0;
      video.play().catch(() => {});
    } else if (command.action === "pause") {
      heldPaused.add(video);
      video.pause();
    } else if (command.action === "seek") {
      const duration = Number.isFinite(video.duration) ? video.duration : command.time;
      video.currentTime = Math.min(Math.max(0, command.time), duration);
    } else {
      video.muted = command.action === "mute";
    }
  }
}

// Each video once, in the order the slide shows them.
function shownVideos() {
  return registered.filter((entry, index) => registered.findIndex((other) => other.id === entry.id) === index);
}

// How every video showing on this screen is playing; none while they wait for their entrance.
export function audienceVideoStatus(slideKey: string): VideoStatus {
  const share = (pixels: number, whole: number) => Math.round((pixels / Math.max(1, whole)) * 10000) / 10000;
  const videos = shownVideos().map(({ id, video }) => {
    const duration = Number.isFinite(video.duration) ? video.duration : 0;
    const rect = video.getBoundingClientRect();
    const area = {
      left: share(rect.left, window.innerWidth), top: share(rect.top, window.innerHeight),
      width: share(rect.width, window.innerWidth), height: share(rect.height, window.innerHeight),
    };
    return { id, playing: !video.paused && !video.ended, time: Math.min(video.currentTime, duration || video.currentTime), duration, muted: video.muted, area };
  });
  return { slideKey, videos };
}

export type VideoFrame = { id: string; left: number; top: number; width: number; height: number };

// Where each video sits on this screen, in pixels.
export function audienceVideoFrames(): VideoFrame[] {
  return shownVideos().map(({ id, video }) => {
    const rect = video.getBoundingClientRect();
    return { id, left: Math.round(rect.left), top: Math.round(rect.top), width: Math.round(rect.width), height: Math.round(rect.height) };
  });
}

const sameArea = (first: VideoArea, second: VideoArea) =>
  Math.abs(first.left - second.left) < 0.002 && Math.abs(first.top - second.top) < 0.002
  && Math.abs(first.width - second.width) < 0.002 && Math.abs(first.height - second.height) < 0.002;

const sameVideoState = (first: VideoState, second: VideoState) =>
  first.id === second.id && first.playing === second.playing && first.muted === second.muted
  && Math.abs(first.time - second.time) < 0.2 && Math.abs(first.duration - second.duration) < 0.05 && sameArea(first.area, second.area);

// True when two reports would look the same on the operator's bars.
export function sameVideoStatus(first: VideoStatus | null, second: VideoStatus | null) {
  if (!first || !second) return first === second;
  return first.slideKey === second.slideKey && first.videos.length === second.videos.length
    && first.videos.every((video, index) => sameVideoState(video, second.videos[index]));
}

// The report as it will read once the command has run, so a bar shows the change at once.
export function statusAfterCommand(status: VideoStatus, command: VideoCommand): VideoStatus {
  const change = command.action === "seek" ? { time: command.time }
    : command.action === "mute" || command.action === "unmute" ? { muted: command.action === "mute" }
      : { playing: command.action === "play" };
  return { ...status, videos: status.videos.map((video) => (!command.videoId || command.videoId === video.id ? { ...video, ...change } : video)) };
}
