import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
import { AppRouter } from "./router";
import { clearStaleShared } from "./shareInbox";
import "./install"; // listens for the install offer before React mounts

// F09: offline shell + share target. Production only, so `vite dev` never serves stale code.
if (import.meta.env.PROD && "serviceWorker" in navigator) {
  window.addEventListener("load", () => navigator.serviceWorker.register("/sw.js").catch(() => {}));
}
clearStaleShared().catch(() => {});

createRoot(document.getElementById("root")).render(
  <StrictMode>
    <AppRouter />
  </StrictMode>
);
