"use client";

import dynamic from "next/dynamic";
import { useEffect, useState } from "react";

// Dynamically imported so only the active window's app is bundled.
const LumenApp = dynamic(() => import("@/components/lumen/LumenApp").then((mod) => mod.LumenApp), { ssr: false });
const OutputWindowApp = dynamic(
  () => import("@/components/lumen/presentation/OutputWindowApp").then((mod) => mod.OutputWindowApp),
  { ssr: false }
);

const SlideSourceApp = dynamic(
  () => import("@/components/lumen/presentation/SlideSourceApp").then((mod) => mod.SlideSourceApp),
  { ssr: false }
);

type Route = "pending" | "operator" | "output" | "slide";

export default function Home() {
  // Waits for the output-window check before mounting either app.
  const [route, setRoute] = useState<Route>("pending");
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    setRoute(params.get("output") === "1" ? "output" : params.get("slide") === "1" ? "slide" : "operator");
  }, []);

  if (route === "pending") return <div className="fixed inset-0 bg-black" />;
  if (route === "output") return <OutputWindowApp />;
  if (route === "slide") return <SlideSourceApp />;
  return <LumenApp accent="#8b5cf6" theme="dark" />;
}
