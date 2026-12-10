// F09 AC-1: Chrome, Edge and Samsung Internet only show their own install banner after enough use,
// and often never on Android. Keep the browser's offer and show our own Install button instead.
import { useSyncExternalStore } from "react";

let offer = null;
const listeners = new Set();
const notify = () => listeners.forEach((listener) => listener());

window.addEventListener("beforeinstallprompt", (event) => {
  event.preventDefault();
  offer = event;
  notify();
});
window.addEventListener("appinstalled", () => {
  offer = null;
  notify();
});

const subscribe = (listener) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

/** A function that opens the browser's install dialog, or null when installing isn't possible. */
export function useInstall() {
  const current = useSyncExternalStore(subscribe, () => offer);
  if (!current) return null;
  return async () => {
    current.prompt();
    await current.userChoice;
    offer = null; // an offer works once
    notify();
  };
}
