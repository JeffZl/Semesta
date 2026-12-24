"use client";

import { useEffect } from "react";

import { listenForInstallOffer } from "./install";

/** Starts the service worker on every page. The app works the same without it. */
export function ServiceWorker() {
  useEffect(() => {
    const stop = listenForInstallOffer();
    navigator.serviceWorker?.register("/sw.js", { scope: "/", updateViaCache: "none" }).catch((error: unknown) => {
      console.warn("The service worker did not start:", error);
    });
    return stop;
  }, []);
  return null;
}
