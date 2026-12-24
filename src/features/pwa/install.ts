"use client";

import { useSyncExternalStore } from "react";

/** Chrome and Edge offer to install the app. The offer comes once, often before anyone opens the profile page. */
type InstallOffer = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: "accepted" | "dismissed" }> };

export type InstallState =
  /** Already running as an app. */
  | "installed"
  /** The browser can ask right now. */
  | "ready"
  /** Only through the share menu. */
  | "ios"
  /** Through the browser's own menu, if at all. */
  | "manual";

let offer: InstallOffer | null = null;
const listeners = new Set<() => void>();
const tell = () => listeners.forEach((listener) => listener());

/** Called once, as early as possible. */
export function listenForInstallOffer(): () => void {
  const keep = (event: Event) => {
    // The app has its own button, so the browser does not show its banner too.
    event.preventDefault();
    offer = event as InstallOffer;
    tell();
  };
  const clear = () => {
    offer = null;
    tell();
  };
  window.addEventListener("beforeinstallprompt", keep);
  window.addEventListener("appinstalled", clear);
  return () => {
    window.removeEventListener("beforeinstallprompt", keep);
    window.removeEventListener("appinstalled", clear);
  };
}

export const isIos = () =>
  /iPhone|iPad|iPod/.test(navigator.userAgent) ||
  // An iPad says that it is a Mac, but a Mac has no touch screen.
  (navigator.userAgent.includes("Macintosh") && navigator.maxTouchPoints > 1);

export const isInstalled = () =>
  matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true;

const read = (): InstallState => (isInstalled() ? "installed" : offer ? "ready" : isIos() ? "ios" : "manual");

/** Null on the server, where nobody knows the device yet. */
export const useInstallState = (): InstallState | null =>
  useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    read,
    () => null,
  );

export async function askToInstall(): Promise<void> {
  const current = offer;
  if (!current) return;
  await current.prompt();
  await current.userChoice;
  // An offer works once.
  offer = null;
  tell();
}
