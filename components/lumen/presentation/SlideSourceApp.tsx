"use client";

import { useEffect, useRef, useState } from "react";
import type { OutputState } from "../electron-bridges/electronDisplay";
import { obsSceneFor } from "../stage/obsScenes";
import { slideFrameOf, slideFrameStyle, type SlideSourceSettings } from "../stage/stageLayout";
import type { StageContentKind } from "../stage/stageSnapshot";
import { runVideoCommand, type VideoCommand } from "./audienceVideos";
import { AudienceSlide } from "./OutputWindowApp";

type SlideEvent = { output: OutputState | null; contentKind: StageContentKind; presenting: boolean };

// OBS's own API, given to Browser Sources whose page permissions allow it.
type ObsStudio = { setCurrentScene?: (name: string) => void };

const RECONNECT_MS = 3000;

function readEvent<T>(event: Event): T | null {
  try {
    return JSON.parse((event as MessageEvent<string>).data) as T;
  } catch {
    return null;
  }
}

// A full-slide source for OBS: the audience slide on a see-through page, fed by Lumen's local server.
export function SlideSourceApp() {
  const [settings, setSettings] = useState<SlideSourceSettings | null>(null);
  const [slide, setSlide] = useState<SlideEvent | null>(null);
  const lastSceneRef = useRef<string | null>(null);

  // A see-through page, without the Next.js dev badge, which would otherwise show on the stream.
  useEffect(() => {
    document.documentElement.style.background = "transparent";
    document.body.style.background = "transparent";
    const hideDevBadge = document.createElement("style");
    hideDevBadge.textContent = "nextjs-portal { display: none !important; }";
    document.head.appendChild(hideDevBadge);
    return () => hideDevBadge.remove();
  }, []);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const screenId = params.get("id") ?? "";
    const key = params.get("key") ?? "";
    const port = params.get("port") ?? "";
    if (!/^[0-9a-f]+$/.test(screenId) || !/^[0-9a-f]+$/.test(key) || !/^\d+$/.test(port)) return;
    const address = "http://127.0.0.1:" + port + "/stage/events?id=" + screenId + "&key=" + key;
    let source: EventSource | null = null;
    let reconnectTimer: number | undefined;
    let stopped = false;

    // OBS keeps the source open across Lumen restarts, so it never gives up, unless another copy took its place.
    const connect = () => {
      source?.close();
      source = new EventSource(address);
      source.addEventListener("layout", (event) => {
        const layout = readEvent<{ kind?: string; slide?: SlideSourceSettings }>(event);
        if (layout?.kind === "slide" && layout.slide) setSettings(layout.slide);
      });
      source.addEventListener("slide", (event) => setSlide(readEvent<SlideEvent>(event)));
      source.addEventListener("video", (event) => {
        const command = readEvent<VideoCommand>(event);
        if (command) runVideoCommand(command);
      });
      source.addEventListener("ended", (event) => {
        setSlide(null);
        if (readEvent<{ reason?: string }>(event)?.reason !== "replaced") return;
        stopped = true;
        source?.close();
      });
      source.addEventListener("error", () => {
        if (stopped) return;
        setSlide(null);
        if (source?.readyState === EventSource.CLOSED) reconnectTimer = window.setTimeout(connect, RECONNECT_MS);
      });
    };
    connect();
    return () => {
      stopped = true;
      source?.close();
      window.clearTimeout(reconnectTimer);
    };
  }, []);

  // Switches OBS scenes only when the kind of content changes, so the operator can still switch by hand in between.
  useEffect(() => {
    if (!settings || !slide) return;
    if (!slide.presenting) {
      lastSceneRef.current = null;
      return;
    }
    const scene = obsSceneFor(settings, slide.contentKind, slide.presenting);
    if (!scene || scene === lastSceneRef.current) return;
    lastSceneRef.current = scene;
    (window as Window & { obsstudio?: ObsStudio }).obsstudio?.setCurrentScene?.(scene);
  }, [settings, slide]);

  if (!settings || !slide?.output) return null;
  // The transform also makes the slide's full-screen layers fill this box instead of the page.
  return (
    <div className="fixed inset-0" style={slideFrameStyle(slideFrameOf(settings))}>
      <AudienceSlide outputState={slide.output} seeThrough={!settings.background} sound={settings.sound} />
    </div>
  );
}
