import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
import { AppRouter } from "./router";
import { clearStaleShared } from "./shareInbox";
import { sweepExpiredTokens } from "./api";
import { sweepInboxKeys } from "./keystore";
import "./install"; // listens for the install offer before React mounts

// A page opened before a deploy asks for screens that no longer exist. Reload once to get the
// new version instead of crashing; the flag stops a reload loop if the server itself is broken.
window.addEventListener("vite:preloadError", (event) => {
  if (sessionStorage.getItem("droplr:reloaded")) return;
  event.preventDefault();
  sessionStorage.setItem("droplr:reloaded", "1");
  window.location.reload();
});
window.addEventListener("load", () => setTimeout(() => sessionStorage.removeItem("droplr:reloaded"), 10_000));

// F09: offline shell + share target. Production only, so `vite dev` never serves stale code.
if (import.meta.env.PROD && "serviceWorker" in navigator) {
  window.addEventListener("load", () => navigator.serviceWorker.register("/sw.js").catch(() => {}));
}
clearStaleShared().catch(() => {});
// Audit M2/L8: keys and tokens for drops and links that have expired are deleted on every load.
sweepExpiredTokens();
if ("indexedDB" in window) sweepInboxKeys().catch(() => {});

createRoot(document.getElementById("root")).render(
  <StrictMode>
    <AppRouter />
  </StrictMode>
);
