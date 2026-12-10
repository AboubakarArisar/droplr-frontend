import { useEffect, useRef, useState } from "react";
import { streamUrl } from "./api";

const BACKOFF_MS = [1000, 2000, 5000, 10000]; // F04 AC-5
const POLL_MS = 15000;
const PING_MS = 30000;
const RETRY_WHILE_POLLING_MS = 60000; // so a short outage doesn't leave everyone polling for good

/**
 * F04: live drop events for a place ({lat,lng,acc} or {room}).
 * onEvent gets each server event; onSync should re-fetch the full list. It runs after every
 * (re)connect (AC-5), when the tab becomes visible again (change 3), and every 15 s once the
 * socket has failed 3 times in a row (AC-7), while retrying the socket every minute. Returns "connecting" | "live" | "polling".
 */
export function useDropStream(where, enabled, { onEvent, onSync }) {
  const handlers = useRef({ onEvent, onSync });
  const [status, setStatus] = useState("connecting");

  useEffect(() => {
    handlers.current = { onEvent, onSync };
  }, [onEvent, onSync]);

  useEffect(() => {
    if (!enabled) return;
    let ws;
    let retryTimer;
    let pollTimer;
    let stopped = false;
    let attempt = 0;
    let failures = 0;
    const sync = () => handlers.current.onSync();

    const connect = () => {
      if (!pollTimer) setStatus("connecting");
      ws = new WebSocket(streamUrl(where));
      let opened = false;
      ws.onopen = () => {
        opened = true;
        attempt = 0;
        failures = 0;
        clearInterval(pollTimer);
        pollTimer = undefined;
        setStatus("live");
        sync(); // catch anything that happened while we weren't connected
      };
      ws.onmessage = (event) => {
        if (event.data !== "pong") handlers.current.onEvent(JSON.parse(event.data));
      };
      ws.onclose = () => {
        if (stopped) return;
        if (!opened && ++failures >= 3) {
          setStatus("polling");
          pollTimer ??= setInterval(sync, POLL_MS);
          retryTimer = setTimeout(connect, RETRY_WHILE_POLLING_MS);
          return;
        }
        retryTimer = setTimeout(connect, BACKOFF_MS[Math.min(attempt++, BACKOFF_MS.length - 1)]);
      };
    };

    const onVisible = () => document.visibilityState === "visible" && sync();
    const pingTimer = setInterval(() => ws?.readyState === WebSocket.OPEN && ws.send("ping"), PING_MS);
    document.addEventListener("visibilitychange", onVisible);
    connect();

    return () => {
      stopped = true;
      clearTimeout(retryTimer);
      clearInterval(pollTimer);
      clearInterval(pingTimer);
      document.removeEventListener("visibilitychange", onVisible);
      ws?.close();
    };
  }, [where, enabled]);

  return status;
}
