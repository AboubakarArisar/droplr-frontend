import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import toast, { Toaster } from "react-hot-toast";
import { ArrowClockwiseIcon, BellSimpleIcon, CheckCircleIcon, ExportIcon, LockKeyIcon, MegaphoneIcon, PlusIcon, WarningCircleIcon, WifiSlashIcon, XIcon } from "@phosphor-icons/react";
import { config } from "../config";
import * as api from "../api";
import { ask } from "../confirm";
import {
  MIN_PASSWORD_LENGTH,
  WrongPassword,
  decryptFile,
  decryptText,
  deriveKey,
  encryptFile,
  encryptText,
  fromB64url,
  generatePassword,
  b64url,
  newSalt,
  openFromInbox,
  sealForInbox,
} from "../crypto";
import { makeThumb, thumbSrc } from "../thumbnail";
import { useDropStream } from "../useDropStream";
import { locate } from "../location";
import { ReceiveLinkButton, RoomEntry } from "../components/RoomEntry";
import { BusyLabel } from "../components/Spinner";
import { Radar } from "./zone/Radar";
import { DropCard } from "./zone/DropCard";
import { Composer } from "./zone/Composer";
import { Preview } from "./zone/Preview";
import { handOff, takeShared } from "../shareInbox";

/** One look for every toast: an icon tile in the toast's colour, the message, and a close button. */
const TOAST_LOOK = {
  success: { Icon: CheckCircleIcon, tone: "bg-green-500/15 text-green-600 dark:text-green-400" },
  error: { Icon: WarningCircleIcon, tone: "bg-red-500/15 text-red-600 dark:text-red-400" },
  blank: { Icon: BellSimpleIcon, tone: "bg-brand-soft text-brand" },
};

const EXPIRY_TIME = config.expiryTime;
const LOCATION_STORAGE_KEY = "droplr:last-location";
const OWNER_TOKENS_KEY = "droplr:owner-tokens";
const MIME_PATTERN = /^[\w.+-]+\/[\w.+-]+$/;
// Same list the server blocks for public files; for encrypted files we can only warn after decrypting.
// Audit L2: wider list, and trailing dots/spaces (ignored by Windows) are stripped before checking.
const RISKY_EXTENSIONS = [
  "exe", "bat", "cmd", "com", "sh", "msi", "msix", "appx", "apk", "scr", "js", "jse", "html", "htm", "xhtml", "svg", "hta",
  "ps1", "vbs", "vbe", "wsf", "jar", "lnk", "reg", "cpl", "dll", "mht", "mhtml", "url", "docm", "xlsm", "pptm", "dmg", "pkg", "deb", "rpm", "iso",
];
const LEAVE_MS = 450; // matches the card's fade out
const MAX_BATCH = 10; // F07 AC-9
const PARALLEL = 3;
const PREVIEW_ASK_BYTES = 25 * 1024 * 1024; // F07 AC-8
let queueSeq = 0;

// { [dropId]: { token, exp } }; only the device that shared a drop can delete it.
const readOwnerTokens = () => {
  try {
    const tokens = JSON.parse(localStorage.getItem(OWNER_TOKENS_KEY)) || {};
    const now = Date.now();
    return Object.fromEntries(Object.entries(tokens).filter(([, entry]) => entry.exp > now));
  } catch {
    return {};
  }
};

const writeOwnerTokens = (tokens) => localStorage.setItem(OWNER_TOKENS_KEY, JSON.stringify(tokens));

const saveOwnerToken = (id, token) =>
  writeOwnerTokens({ ...readOwnerTokens(), [id]: { token, exp: Date.now() + EXPIRY_TIME } });

const forgetOwnerToken = (id) => {
  const { [id]: _removed, ...remaining } = readOwnerTokens();
  writeOwnerTokens(remaining);
};

/**
 * Audit M4: what encryption a drop must carry here. Private rooms and receive links take only
 * their own ciphertext; anything else (a plaintext item injected by a compromised server, say) is
 * dropped, never shown as if it belonged. Elsewhere, room/inbox ciphertext can't be opened anyway.
 */
const belongs = (drop, mode) =>
  mode === "private" ? drop.e2e === "room" : mode === "inbox" ? drop.e2e === "inbox" : drop.e2e !== "room" && drop.e2e !== "inbox";

// API drop → the shape the cards render.
const toCard = (drop) => ({
  _id: drop.id,
  kind: drop.kind,
  content: drop.text,
  filename: drop.e2e ? "Encrypted file" : drop.name,
  // public | private (password) | room (Private-room key, F05)
  visibility: drop.e2e === "room" || drop.e2e === "inbox" ? drop.e2e : drop.e2e ? "private" : "public",
  salt: drop.salt,
  mime: drop.mime,
  thumb: drop.thumb,
  downloads: drop.e2e === "inbox" ? undefined : drop.downloads, // F08: host only; meaningless in an inbox
  size: drop.size,
  distance: drop.distance,
  expiresAt: drop.expiresAt,
  remainingTime: Math.max(0, drop.expiresAt - Date.now()),
});

const newestFirst = (a, b) => b.expiresAt - a.expiresAt;

const formatSize = (bytes) =>
  bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1).replace(/\.0$/, "")} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;

const saveBlob = (blob, filename) => {
  const objectUrl = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = objectUrl;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  setTimeout(() => URL.revokeObjectURL(objectUrl), 10_000);
};

const STATUS = {
  live: { label: "Live", dot: "bg-emerald-500" },
  connecting: { label: "Connecting", dot: "bg-amber-500" },
  polling: { label: "Checking every 15 s", dot: "bg-amber-500" },
};

/** Native modal dialog: focus trap, Escape and the backdrop come from the browser (F11 AC-8). */
const useDialog = (open, onClose) => {
  const ref = useRef(null);
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return; // not rendered (the F12 send page has no dialogs)
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);
  const props = {
    ref,
    onClose,
    onClick: (e) => e.target === ref.current && onClose(), // click on the backdrop
  };
  return props;
};

/**
 * Nearby zone, or a room when `room` is given ({ code, mode, key? }, F05).
 * `header` sits above the screen; `onRoomInfo` gets fresh room info, or null once the room is gone.
 */
export const Zone = ({ room = null, header = null, onRoomInfo, host = false, hostOnly = false, pinnedId = null }) => {
  // F12: a receive link. The receiver (host, holds room.privateKey) only reads; senders (room.publicKey) only send.
  const inbox = room?.mode === "inbox";
  const receiver = inbox && host;
  const sender = inbox && !host;
  const canPost = !(room && hostOnly && !host) && !receiver; // F08 AC-2
  const [delivered, setDelivered] = useState(0); // F12 AC-4
  const [unseen, setUnseen] = useState(0); // F12 AC-5: arrivals while the tab was hidden
  // F07 AC-9: { id, file, status: waiting|working|done|error, stage, progress, error }
  const [queue, setQueue] = useState([]);
  const [running, setRunning] = useState(false);
  const [composerMode, setComposerMode] = useState("file");
  const [preview, setPreview] = useState(null); // { name, mime, bytes }
  const [drops, setDrops] = useState([]);
  const [error, setError] = useState(null);
  const [loadingFiles, setLoadingFiles] = useState(false);
  const [downloadingFile, setDownloadingFile] = useState(null);
  const [textContent, setTextContent] = useState("");
  const [sharingText, setSharingText] = useState(false);
  const [deletingId, setDeletingId] = useState(null);
  const [visibility, setVisibility] = useState("public");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [downloadTarget, setDownloadTarget] = useState(null); // { card, intent: "save" | "preview" }
  const [downloadPassword, setDownloadPassword] = useState("");
  const [lastSyncedAt, setLastSyncedAt] = useState(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [sharedIn, setSharedIn] = useState(false); // F09: items arrived from the share sheet
  const [online, setOnline] = useState(() => navigator.onLine);
  const [iosTip, setIosTip] = useState(() => {
    // F09 AC-6: iOS Safari only (other iOS browsers can't install), not installed, not dismissed.
    const ua = navigator.userAgent;
    try {
      return /iP(hone|ad|od)/.test(ua) && !/CriOS|FxiOS|EdgiOS/.test(ua) && !navigator.standalone && !localStorage.getItem("droplr:ios-tip");
    } catch {
      return false;
    }
  });
  const aborts = useRef({}); // queue id → abort() of its running upload
  const knownIds = useRef(null); // null until the first load, so the first batch doesn't animate
  const location = useLocation();
  const navigate = useNavigate();

  const restoredLocation = (() => {
    try {
      const saved = sessionStorage.getItem(LOCATION_STORAGE_KEY);
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  })();

  // F06 AC-1/AC-9: the zone screen asks for location itself, after "Start sharing".
  const [position, setPosition] = useState(() => location.state || restoredLocation);
  const [locating, setLocating] = useState(false);
  const [locationError, setLocationError] = useState(null);
  const { latitude, longitude, accuracy } = position || {};

  const findLocation = useCallback(async () => {
    setLocating(true);
    setLocationError(null);
    try {
      const found = await locate();
      sessionStorage.setItem(LOCATION_STORAGE_KEY, JSON.stringify(found));
      setPosition(found);
    } catch (err) {
      setLocationError(
        err.code === 1
          ? "Location access is off for this site. Allow it in your browser's site settings, then try again."
          : "We couldn't get a location fix. Try again near a window, or use a room instead."
      );
    } finally {
      setLocating(false);
    }
  }, []);

  useEffect(() => {
    if (!room && !position) findLocation();
  }, [room, position, findLocation]);

  const loc = useMemo(() => ({ lat: latitude, lng: longitude, acc: accuracy }), [latitude, longitude, accuracy]);
  const where = useMemo(() => (room ? { room: room.code, inbox } : loc), [room, inbox, loc]);
  const privateRoom = room?.mode === "private";
  const ready = Boolean(room || (latitude && longitude));
  const listening = ready && !sender; // senders never see the inbox

  useEffect(() => {
    const timer = setInterval(
      () => setDrops((cards) => cards.map((card) => ({ ...card, remainingTime: Math.max(0, card.expiresAt - Date.now()) }))),
      1000
    );
    return () => clearInterval(timer);
  }, []);

  const formatDistance = useCallback(
    (distance) => (inbox ? "In your inbox" : room ? "In this room" : distance <= 50 ? "Within 50 m" : distance < 1000 ? `${distance} m away` : `${(distance / 1000).toFixed(1)} km away`),
    [room, inbox]
  );

  // Private-room texts arrive as ciphertext, from the list and from live events alike.
  // F07 AC-2/AC-3: thumbnails are plain base64url, or encrypted with the room key.
  const readable = useCallback(
    async (card) => {
      if (card.visibility === "inbox") {
        // F12: notes are sealed text; a file's sealed thumb carries its name (and a picture for images).
        try {
          if (card.kind === "text") return { ...card, content: new TextDecoder().decode((await openFromInbox(room.privateKey, fromB64url(card.content))).content) };
          if (!card.thumb) return card;
          const { header: meta, content } = await openFromInbox(room.privateKey, fromB64url(card.thumb));
          return { ...card, filename: meta.name || card.filename, thumbUrl: content.byteLength ? thumbSrc(content) : undefined };
        } catch {
          return card.kind === "text" ? { ...card, content: "⚠ Couldn't decrypt this note" } : card;
        }
      }
      if (privateRoom && card.kind === "text") {
        return { ...card, content: await decryptText(room.key, card.content).catch(() => "⚠ Couldn't decrypt this text") };
      }
      if (!card.thumb) return card;
      try {
        const bytes = fromB64url(card.thumb);
        return { ...card, thumbUrl: thumbSrc(card.visibility === "room" ? (await decryptFile(room.key, bytes)).content : bytes) };
      } catch {
        return card; // a broken thumbnail just leaves the icon
      }
    },
    [privateRoom, room]
  );

  /** F11 AC-5: a removed drop fades and shrinks before it leaves the list. */
  const removeDrop = useCallback((id) => {
    knownIds.current?.delete(id);
    setDrops((cards) => cards.map((card) => (card._id === id ? { ...card, leaving: true } : card)));
    setTimeout(() => setDrops((cards) => cards.filter((card) => card._id !== id)), LEAVE_MS);
  }, []);

  const fetchDrops = useCallback(
    async (silent = false) => {
      if (!silent) setLoadingFiles(true);
      try {
        const data = await api.listDrops(where);
        const cards = await Promise.all(data.drops.filter((drop) => belongs(drop, room?.mode)).map((drop) => readable(toCard(drop))));
        if (data.room) onRoomInfo?.(data.room);
        const known = knownIds.current;
        setDrops(cards.map((card) => ({ ...card, fresh: Boolean(known && !known.has(card._id)) })).sort(newestFirst));
        knownIds.current = new Set(cards.map((card) => card._id));
        setLastSyncedAt(new Date());
        if (!silent) setError(null);
      } catch (err) {
        if (room && err.code === "ROOM_NOT_FOUND") onRoomInfo?.(null);
        else setError("Couldn't load what's shared here. Check your connection and refresh.");
        console.error(err);
      } finally {
        if (!silent) setLoadingFiles(false);
      }
    },
    [where, room, readable, onRoomInfo]
  );

  useEffect(() => {
    if (listening) fetchDrops();
  }, [fetchDrops, listening]);

  // F04: live events; the 15 s polling stays as the fallback inside the hook.
  const handleEvent = useCallback(
    async (event) => {
      if (event.type === "drop.created") {
        if (!belongs(event.drop, room?.mode)) return;
        const card = { ...(await readable(toCard(event.drop))), fresh: true };
        const isNew = !knownIds.current?.has(card._id);
        knownIds.current?.add(card._id);
        setDrops((cards) => [...cards.filter((c) => c._id !== card._id), card].sort(newestFirst));
        setLastSyncedAt(new Date());
        if (isNew && receiver) {
          navigator.vibrate?.(120);
          if (document.hidden) setUnseen((n) => n + 1);
        }
        if (isNew && !readOwnerTokens()[card._id]) {
          toast(`New ${card.kind === "text" ? "note" : "file"}, ${formatDistance(card.distance).toLowerCase()}`);
        }
      } else if (event.type === "drop.deleted") {
        removeDrop(event.id);
      } else if (event.type === "room.closed") {
        onRoomInfo?.(null);
      } else if (event.type === "room.updated") {
        onRoomInfo?.(event.room); // F08: pin or host-only changed
      }
    },
    [readable, onRoomInfo, removeDrop, formatDistance, receiver, room?.mode]
  );
  const syncSilently = useCallback(() => fetchDrops(true), [fetchDrops]);
  const streamStatus = useDropStream(where, listening, { onEvent: handleEvent, onSync: syncSilently });

  // F12 AC-5: "(2) Droplr inbox" until the receiver looks again.
  useEffect(() => {
    if (!receiver) return;
    const seen = () => !document.hidden && setUnseen(0);
    document.addEventListener("visibilitychange", seen);
    return () => document.removeEventListener("visibilitychange", seen);
  }, [receiver]);
  useEffect(() => {
    if (!receiver) return;
    const before = document.title;
    document.title = unseen ? `(${unseen}) Droplr inbox` : "Droplr inbox";
    return () => {
      document.title = before;
    };
  }, [receiver, unseen]);

  const patchItem = (id, patch) => setQueue((items) => items.map((item) => (item.id === id ? { ...item, ...patch } : item)));

  /** F07 AC-9/AC-11: add picked, dropped or pasted files; at most 10 waiting at once. */
  const addFiles = useCallback((files) => {
    const list = [...files];
    setQueue((items) => {
      const free = MAX_BATCH - items.filter((item) => item.status !== "done").length;
      if (list.length > free) toast.error(`Up to ${MAX_BATCH} files at a time`);
      const added = list.slice(0, Math.max(0, free)).map((file) => {
        if (file.size > config.maxFileSize - 64 * 1024) {
          return { id: ++queueSeq, file, status: "error", progress: 0, error: "Over 100 MB" };
        }
        return { id: ++queueSeq, file, status: "waiting", progress: 0 };
      });
      return [...items.filter((item) => item.status !== "done"), ...added];
    });
  }, []);

  const uploadOne = async (item, secret) => {
    const { file } = item;
    let created = null;
    patchItem(item.id, { status: "working", progress: 0, error: null });
    try {
      let body = file;
      let contentType = MIME_PATTERN.test(file.type) ? file.type : "application/octet-stream";
      let meta = { name: file.name, mime: contentType, size: file.size };
      const thumbPromise = secret?.kind === "password" ? null : makeThumb(file); // AC-4: none for password files

      if (secret?.kind === "inbox") {
        // F12 AC-3: sealed for the receiver; the sealed thumb also carries the name, so the inbox can show it.
        patchItem(item.id, { stage: "Encrypting" });
        body = await sealForInbox(secret.publicKey, { name: file.name, mime: contentType }, await file.arrayBuffer());
        contentType = "application/octet-stream";
        const thumb = await thumbPromise;
        meta = {
          e2e: "inbox",
          size: body.byteLength,
          thumb: b64url(await sealForInbox(secret.publicKey, { name: file.name.slice(0, 200), mime: thumb ? "image/webp" : "" }, thumb ?? new Uint8Array())),
        };
      } else if (secret) {
        patchItem(item.id, { stage: "Encrypting" });
        body = await encryptFile(secret.key, { name: file.name, mime: contentType }, await file.arrayBuffer());
        contentType = "application/octet-stream";
        meta = secret.kind === "password" ? { e2e: "password", salt: secret.salt, size: body.byteLength } : { e2e: "room", size: body.byteLength };
      }
      const thumb = secret?.kind === "inbox" ? null : await thumbPromise;
      if (thumb) meta.thumb = b64url(secret ? await encryptFile(secret.key, { name: "", mime: "image/webp" }, thumb) : thumb);

      created = await api.createFile(where, meta);
      saveOwnerToken(created.drop.id, created.ownerToken);
      patchItem(item.id, { stage: "Uploading" });
      // The PUT URL is signed for the type the server settled on (audit C1), which can differ from the
      // browser's guess (.csv as application/vnd.ms-excel, say); sending anything else fails the signature.
      const signedType = secret ? contentType : created.drop.mime || contentType;
      const put = api.putWithProgress(created.uploadUrl, body, signedType, (progress) => patchItem(item.id, { progress }));
      aborts.current[item.id] = put.abort;
      await put.promise;
      await api.confirmFile(created.drop.id, where, created.ownerToken);
      patchItem(item.id, { status: "done", progress: 100, stage: null });
      return true;
    } catch (err) {
      if (created) {
        // Clean up the half-finished drop now instead of waiting for it to expire.
        api.deleteDrop(created.drop.id, where, created.ownerToken).catch(() => {});
        forgetOwnerToken(created.drop.id);
      }
      const cancelled = err.name === "AbortError";
      patchItem(item.id, { status: "error", stage: null, error: cancelled ? "Cancelled" : err.message || "Upload failed" });
      if (!cancelled) console.error(err);
      return false;
    } finally {
      delete aborts.current[item.id];
    }
  };

  /** Uploads every waiting item, 3 at a time, with one visibility choice for the batch. */
  const handleUpload = async () => {
    const waiting = queue.filter((item) => item.status === "waiting");
    if (!waiting.length || !ready || running) return;

    const isPrivate = visibility === "private" && !privateRoom && !inbox;
    if (isPrivate && password.length < MIN_PASSWORD_LENGTH) {
      toast.error(`Password files need at least ${MIN_PASSWORD_LENGTH} characters`);
      return;
    }

    setRunning(true);
    setError(null);
    try {
      let secret = null;
      if (isPrivate) {
        // One key for the batch (one PBKDF2 run); every file still gets its own random IV.
        const salt = newSalt();
        secret = { kind: "password", salt, key: await deriveKey(password, salt) };
      } else if (privateRoom) {
        secret = { kind: "room", key: room.key };
      } else if (inbox) {
        secret = { kind: "inbox", publicKey: room.publicKey };
      }

      const pending = [...waiting];
      let shared = 0;
      const worker = async () => {
        for (let item = pending.shift(); item; item = pending.shift()) if (await uploadOne(item, secret)) shared++;
      };
      await Promise.all(Array.from({ length: Math.min(PARALLEL, waiting.length) }, worker));

      if (shared && sender) {
        setDelivered((n) => n + shared);
        toast.success(`${shared === 1 ? "File" : `${shared} files`} delivered`);
      } else if (shared) {
        const what = shared === 1 ? "File" : `${shared} files`;
        toast.success(secret ? `${what} encrypted and shared` : `${what} shared nearby`);
        fetchDrops(true);
      }
      if (shared === waiting.length) {
        setQueue((items) => items.filter((item) => item.status !== "done"));
        setPassword("");
        setShowPassword(false);
        setVisibility("public");
        setSheetOpen(false);
      }
    } catch (err) {
      setError(err.message || "Upload failed");
      waiting.forEach((item) => patchItem(item.id, { status: "error", error: "Not sent" }));
    } finally {
      setRunning(false);
    }
  };

  const handleShareText = async () => {
    const trimmedText = textContent.trim();
    if (!trimmedText || !ready) return;

    if (trimmedText.length > 10000) {
      toast.error("Notes must be 10,000 characters or fewer");
      return;
    }

    setSharingText(true);
    setError(null);
    try {
      const { drop, ownerToken } = await api.createText(
        where,
        inbox
          ? { e2e: "inbox", ciphertext: b64url(await sealForInbox(room.publicKey, { name: "", mime: "text/plain" }, new TextEncoder().encode(trimmedText))) }
          : privateRoom
            ? { ciphertext: await encryptText(room.key, trimmedText) }
            : trimmedText
      );
      saveOwnerToken(drop.id, ownerToken);
      setTextContent("");
      setSheetOpen(false);
      if (sender) {
        setDelivered((n) => n + 1);
        toast.success("Note delivered");
      } else {
        toast.success("Note shared");
        fetchDrops(true);
      }
    } catch (err) {
      setError(err.message || "Couldn't share the note");
      console.error(err);
    } finally {
      setSharingText(false);
    }
  };

  const handleDelete = async (id) => {
    setDeletingId(id);
    setError(null);
    try {
      await api.deleteDrop(id, where, readOwnerTokens()[id]?.token);
      forgetOwnerToken(id);
      removeDrop(id);
      toast.success("Deleted for everyone");
    } catch (err) {
      setError(err.message || "Delete failed");
      console.error(err);
    } finally {
      setDeletingId(null);
    }
  };

  /** Bytes of a drop, decrypted here for E2E drops. getKey runs alongside the download. */
  const fetchBytes = async (card, getKey) => {
    const url = await api.downloadUrl(card._id, where);
    const [key, data] = await Promise.all([
      getKey?.(),
      fetch(url).then((r) => {
        if (!r.ok) throw new Error("Download failed");
        return r.arrayBuffer();
      }),
    ]);
    if (!key && card.visibility !== "inbox") return { name: card.filename, mime: card.mime || "application/octet-stream", bytes: new Uint8Array(data) };
    const { header: fileHeader, content } = card.visibility === "inbox" ? await openFromInbox(room.privateKey, data) : await decryptFile(key, data);
    return { name: fileHeader.name, mime: fileHeader.mime, bytes: content };
  };

  const saveItem = async (item) => {
    const extension = item.name.replace(/[.\s]+$/, "").split(".").pop().toLowerCase();
    if (
      RISKY_EXTENSIONS.includes(extension) &&
      !(await ask({ title: "Save this file?", body: `"${item.name}" could run code on your device. Only open it if you trust the sender.`, ok: "Save anyway", danger: true }))
    ) {
      return;
    }
    saveBlob(new Blob([item.bytes], { type: item.mime }), item.name);
  };

  const keyFor = (card, typed) =>
    card.visibility === "room" ? async () => room.key : card.visibility === "private" ? () => deriveKey(typed, card.salt) : null;

  /** intent "save" or "preview"; password files ask first, through the unlock dialog. */
  const openDrop = async (card, intent, typed) => {
    if (card.visibility === "private" && typed === undefined) {
      setDownloadPassword("");
      setDownloadTarget({ card, intent });
      return;
    }
    if (intent === "preview" && card.size > PREVIEW_ASK_BYTES && !(await ask({ title: "Preview anyway?", body: `This file is ${formatSize(card.size)}, so it may take a while to load.`, ok: "Preview" }))) return;

    setDownloadingFile(card._id);
    setError(null);
    try {
      if (intent === "save" && card.visibility === "public") {
        // The link is an attachment, so the browser downloads it without leaving the page.
        window.location.href = await api.downloadUrl(card._id, where);
        return;
      }
      const item = await fetchBytes(card, keyFor(card, typed));
      if (intent === "preview") setPreview(item);
      else saveItem(item);
    } catch (err) {
      setError(err instanceof WrongPassword ? "Wrong password. Ask the sender to check it." : err.message || "Download failed");
      console.error(err);
    } finally {
      setDownloadingFile(null);
    }
  };

  const handlePrivateDownload = async (event) => {
    event.preventDefault();
    if (!downloadTarget || !downloadPassword) return;
    const { card, intent } = downloadTarget;
    const typed = downloadPassword;
    setDownloadTarget(null);
    setDownloadPassword("");
    await openDrop(card, intent, typed);
  };

  // F07 AC-11: paste a screenshot or text anywhere outside a field.
  useEffect(() => {
    const onPaste = (event) => {
      if (!canPost || event.target.closest?.("input, textarea, [contenteditable]")) return;
      const images = [...event.clipboardData.files].filter((f) => f.type.startsWith("image/"));
      const text = event.clipboardData.getData("text/plain");
      if (!images.length && !text.trim()) return;
      event.preventDefault();
      const stamp = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" }).replace(/:/g, "-");
      if (images.length) {
        addFiles(images.map((f, i) => new File([f], `Pasted image ${stamp}${i ? ` (${i + 1})` : ""}.png`, { type: f.type })));
        setComposerMode("file");
      } else {
        setTextContent((current) => (current ? `${current}\n${text}` : text));
        setComposerMode("note");
      }
      if (window.matchMedia("(max-width: 1023px)").matches) setSheetOpen(true);
    };
    document.addEventListener("paste", onPaste);
    return () => document.removeEventListener("paste", onPaste);
  }, [addFiles, canPost]);

  // F08 AC-3: the host pins or unpins; everyone gets it as room.updated.
  const handlePin = async (id) => {
    try {
      onRoomInfo?.(await api.updateRoom(room.code, { pinnedDropId: pinnedId === id ? null : id }));
    } catch (err) {
      toast.error(err.message || "Couldn't pin that");
    }
  };
  const shown = pinnedId ? [...drops].sort((a, b) => (b._id === pinnedId) - (a._id === pinnedId)) : drops;

  // F09 AC-4: pick up what another app shared, then drop ?shared=1 (keeping a room's #k= key).
  const sharedParam = new URLSearchParams(location.search).has("shared");
  useEffect(() => {
    if (!sharedParam) return;
    let live = true;
    takeShared().then(({ files, text }) => {
      if (!live) return;
      navigate({ pathname: location.pathname, search: "", hash: location.hash }, { replace: true });
      if (!files.length && !text) return;
      if (files.length) {
        addFiles(files);
        setComposerMode("file");
      } else {
        setTextContent((current) => (current ? `${current}\n${text}` : text));
        setComposerMode("note");
      }
      setSharedIn(true);
      if (window.matchMedia("(max-width: 1023px)").matches) setSheetOpen(true);
    });
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per arrival
  }, [sharedParam]);

  /** Moves unsent shared items to the room the user joins. */
  const sharedHandOff = sharedIn
    ? {
        search: "?shared=1",
        onJoin: () =>
          handOff({
            files: queue.filter((item) => item.status === "waiting").map((item) => item.file),
            text: queue.some((item) => item.status === "waiting") ? "" : textContent,
          }),
      }
    : {};

  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);

  const sheet = useDialog(sheetOpen, () => setSheetOpen(false));
  const passwordDialog = useDialog(Boolean(downloadTarget), () => setDownloadTarget(null));

  if (!ready) {
    return (
      <div className='mx-auto flex min-h-[80vh] w-full max-w-xl items-center px-6 pb-16 pt-28'>
        <div className='w-full rounded-3xl border border-edge bg-surface p-6 text-center md:p-10'>
          {locating || !locationError ? (
            <>
              <span className='relative mx-auto flex h-12 w-12 items-center justify-center' aria-hidden='true'>
                <span className='absolute h-12 w-12 animate-ping rounded-full bg-brand/20 motion-reduce:animate-none' />
                <span className='h-4 w-4 rounded-full bg-brand' />
              </span>
              <h1 className='heading-5 mt-6 text-ink' role='status'>
                Finding people near you
              </h1>
              <p className='body-6 mt-3 text-ink-muted'>
                Your browser may ask to share your location. This takes up to 15 seconds.
              </p>
            </>
          ) : (
            <>
              <h1 className='heading-5 text-ink'>Location needed</h1>
              <p role='alert' className='body-6 mt-3 text-ink-muted'>
                {locationError}
              </p>
              <button onClick={findLocation} className='btn btn-primary button-md mt-6'>
                Try again
              </button>
              <div className='mt-8 border-t border-edge pt-8 text-left'>
                <p className='title-4 text-ink'>Or use a room, no location needed</p>
                <RoomEntry className='mt-3' {...sharedHandOff} />
              </div>
            </>
          )}
          <Link to='/' className='caption-1 mt-8 inline-block text-ink-muted hover:text-ink'>
            Back to home
          </Link>
        </div>
      </div>
    );
  }

  const owned = readOwnerTokens();
  const files = drops.filter((d) => d.kind === "file" && !d.leaving).length;
  const notes = drops.filter((d) => d.kind === "text" && !d.leaving).length;
  const status = STATUS[streamStatus] ?? STATUS.connecting;

  const composerProps = {
    privateRoom: privateRoom || inbox,
    lockNote: inbox ? "Encrypted on your device. Only the receiver can open it." : undefined,
    verb: sender ? "Send" : undefined,
    mode: composerMode,
    setMode: setComposerMode,
    upload: {
      queue,
      addFiles,
      removeItem: (id) => setQueue((items) => items.filter((item) => item.id !== id)),
      retryItem: (id) => patchItem(id, { status: "waiting", error: null, progress: 0 }),
      cancelItem: (id) => aborts.current[id]?.(),
      visibility,
      setVisibility,
      password,
      setPassword,
      showPassword,
      onGenerate: () => {
        setPassword(generatePassword());
        setShowPassword(true);
      },
      running,
      onUpload: handleUpload,
      maxSizeLabel: formatSize(config.maxFileSize),
    },
    note: { text: textContent, setText: setTextContent, sharing: sharingText, onShare: handleShareText },
  };

  const toaster = (
    <Toaster position='bottom-center' containerStyle={{ bottom: 96 }} toastOptions={{ duration: 3500, error: { duration: 5000 } }}>
      {(t) => {
        const { Icon, tone } = TOAST_LOOK[t.type] || TOAST_LOOK.blank;
        return (
          <div
            className={`flex w-[min(24rem,calc(100vw-2rem))] items-center gap-3 rounded-2xl border border-edge bg-surface/90 p-2.5 pr-2 shadow-xl backdrop-blur-md ${
              t.visible ? "animate-toast-in" : "animate-toast-out"
            }`}
            {...t.ariaProps}
          >
            <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${tone}`}>
              <Icon size={18} weight='bold' aria-hidden='true' />
            </span>
            <p className='body-6 min-w-0 flex-1 text-ink'>{t.message}</p>
            <button type='button' onClick={() => toast.dismiss(t.id)} aria-label='Dismiss' className='btn h-8 w-8 shrink-0 px-0 py-0 text-ink-muted hover:bg-raised hover:text-ink'>
              <XIcon size={14} weight='bold' aria-hidden='true' />
            </button>
          </div>
        );
      }}
    </Toaster>
  );

  // F12 AC-4: the sender's page is the composer and nothing else.
  if (sender) {
    return (
      <div className='mx-auto max-w-xl px-4 pb-24 pt-24 md:pt-28'>
        {toaster}
        {header}
        <section aria-label='Send' className='rounded-3xl border border-edge bg-surface p-6'>
          <Composer idPrefix='send' {...composerProps} />
        </section>
        {error && (
          <p role='alert' className='body-6 mt-4 rounded-2xl border border-red-500/30 bg-red-500/10 p-4 text-red-700 dark:text-red-300'>
            {error}
          </p>
        )}
        {delivered > 0 && (
          <p role='status' className='body-6 mt-4 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-emerald-800 dark:text-emerald-300'>
            <span className='title-5'>Delivered{delivered > 1 ? ` (${delivered})` : ""}.</span> Each item is deleted 20 minutes after it arrives.
          </p>
        )}
      </div>
    );
  }

  return (
    <div className='mx-auto max-w-6xl px-4 pb-32 pt-24 md:px-6 md:pt-28 lg:pb-16'>
      {toaster}

      {header}

      <div className='grid gap-6 lg:grid-cols-[360px_1fr] lg:items-start'>
        <aside className='grid gap-4 lg:sticky lg:top-24'>
          {/* One card: a slim live strip on top, the composer under it (desktop), so sharing needs no scroll. */}
          <section className='rounded-3xl border border-edge bg-surface'>
            <div className='flex items-center gap-4 p-4 lg:px-5'>
              <Radar drops={drops} room={room} className='w-20 shrink-0 sm:w-24' />
              <div className='min-w-0'>
                {!room && <h1 className='heading-6 text-ink'>Share nearby</h1>}
                <p className='caption-1 mt-1 flex items-center gap-2 text-ink-muted'>
                  <span className={`h-2 w-2 rounded-full ${status.dot} ${streamStatus === "live" ? "animate-pulse" : ""}`} aria-hidden='true' />
                  {status.label}
                </p>
                <p className='body-5 mt-2 text-ink'>
                  {files} {files === 1 ? "file" : "files"} · {notes} {notes === 1 ? "note" : "notes"}
                </p>
                <p className='caption-5 mt-1 text-ink-muted'>
                  {inbox ? "Only you can open what arrives here." : room ? "Everyone in this room sees what is shared here." : "Distances are real, directions are not."}
                </p>
              </div>
            </div>
            {canPost && (
              <div role='region' aria-labelledby='composer-title' className='hidden border-t border-edge p-5 lg:block'>
                <h2 id='composer-title' className='sr-only'>
                  Share something
                </h2>
                <Composer idPrefix='desk' {...composerProps} />
              </div>
            )}
          </section>

          {canPost || receiver ? null : (
            <p className='body-6 flex items-start gap-3 rounded-3xl border border-edge bg-surface p-5 text-ink-muted'>
              <MegaphoneIcon size={20} weight='bold' aria-hidden='true' className='shrink-0 text-brand' />
              Only the host can post in this room. You can still open and download everything here.
            </p>
          )}
          {!room && <ReceiveLinkButton compact className='rounded-3xl border border-edge bg-surface p-4' />}
        </aside>

        <section aria-labelledby='feed-title' aria-live='polite'>
          <div className='mb-4 flex items-center justify-between gap-3'>
            <h2 id='feed-title' className='heading-5 text-ink'>
              {inbox ? "Received" : room ? "In this room" : "Around you"}
            </h2>
            <button
              type='button'
              onClick={() => fetchDrops()}
              disabled={loadingFiles}
              className='btn btn-secondary button-sm'
            >
              <BusyLabel busy={loadingFiles} idle={<><ArrowClockwiseIcon size={16} weight='bold' aria-hidden='true' />Refresh</>}>
                Refreshing
              </BusyLabel>
            </button>
          </div>

          {!online && (
            <div role='status' className='body-6 mb-4 flex items-start gap-3 rounded-2xl border border-amber-500/30 bg-amber-500/10 p-4 text-amber-800 dark:text-amber-300'>
              <WifiSlashIcon size={20} weight='bold' aria-hidden='true' className='shrink-0' />
              <p>You're offline. Drops will load when you reconnect.</p>
            </div>
          )}

          {sharedIn && !room && (
            <div className='mb-4 rounded-2xl border border-edge bg-surface p-4'>
              <div className='flex items-start gap-3'>
                <p className='body-6 flex-1 text-ink'>
                  <span className='title-5'>Shared from another app.</span> It goes to people nearby, or send it to a room instead:
                </p>
                <button type='button' onClick={() => setSharedIn(false)} aria-label='Dismiss' className='rounded p-0.5 text-ink-muted hover:bg-raised'>
                  <XIcon size={16} weight='bold' aria-hidden='true' />
                </button>
              </div>
              <RoomEntry create={false} className='mt-3' {...sharedHandOff} />
            </div>
          )}

          {iosTip && (
            <div className='body-6 mb-4 flex items-start gap-3 rounded-2xl border border-edge bg-surface p-4 text-ink'>
              <ExportIcon size={20} weight='bold' aria-hidden='true' className='shrink-0 text-brand' />
              <p className='flex-1'>
                Add Droplr to your Home Screen: tap <span className='title-5'>Share</span>, then <span className='title-5'>Add to Home Screen</span>.
              </p>
              <button
                type='button'
                onClick={() => {
                  setIosTip(false);
                  try {
                    localStorage.setItem("droplr:ios-tip", "1");
                  } catch {
                    // private mode: it just shows again next time
                  }
                }}
                aria-label='Dismiss'
                className='rounded p-0.5 text-ink-muted hover:bg-raised'
              >
                <XIcon size={16} weight='bold' aria-hidden='true' />
              </button>
            </div>
          )}

          {error && (
            <div role='alert' className='body-6 mb-4 flex items-start gap-3 rounded-2xl border border-red-500/30 bg-red-500/10 p-4 text-red-700 dark:text-red-300'>
              <WarningCircleIcon size={20} weight='bold' aria-hidden='true' className='shrink-0' />
              <p className='flex-1'>{error}</p>
              <button type='button' onClick={() => setError(null)} aria-label='Dismiss' className='rounded p-0.5 hover:bg-red-500/10'>
                <XIcon size={16} weight='bold' aria-hidden='true' />
              </button>
            </div>
          )}

          {!lastSyncedAt && drops.length === 0 ? (
            <ul aria-label='Loading' className='grid gap-3'>
              {[0, 1, 2].map((i) => (
                <li key={i} className='flex animate-pulse gap-3 rounded-2xl border border-edge bg-surface p-4'>
                  <span className='h-12 w-12 rounded-full bg-raised' />
                  <span className='flex-1 space-y-2 py-1'>
                    <span className='block h-3 w-2/3 rounded bg-raised' />
                    <span className='block h-3 w-1/3 rounded bg-raised' />
                  </span>
                </li>
              ))}
            </ul>
          ) : drops.length === 0 ? (
            <div className='rounded-3xl border border-dashed border-edge px-6 py-16 text-center'>
              <p className='title-2 text-ink'>Nothing here yet</p>
              <p className='body-6 mx-auto mt-2 max-w-sm text-ink-muted'>
                {inbox
                  ? "Send someone your link. What they send shows up here as it arrives."
                  : room
                  ? "Share the QR code, then drop something. It shows up here for everyone in the room."
                  : "Anything you drop reaches people within about 200 m, and disappears after 20 minutes."}
              </p>
              {canPost && (
                <button type='button' onClick={() => setSheetOpen(true)} className='btn btn-primary button-md mt-6 lg:hidden'>
                  <PlusIcon size={18} weight='bold' aria-hidden='true' />
                  Drop something
                </button>
              )}
            </div>
          ) : (
            <ul className='grid gap-3'>
              {shown.map((drop) => (
                <DropCard
                  key={drop._id}
                  drop={drop}
                  distanceLabel={formatDistance(drop.distance)}
                  sizeLabel={formatSize(drop.size)}
                  mine={Boolean(owned[drop._id])}
                  host={host}
                  pinned={drop._id === pinnedId}
                  onPin={host && !inbox ? () => handlePin(drop._id) : undefined}
                  busy={downloadingFile === drop._id}
                  deleting={deletingId === drop._id}
                  onDownload={() => openDrop(drop, "save")}
                  onPreview={() => openDrop(drop, "preview")}
                  onDelete={() => handleDelete(drop._id)}
                />
              ))}
            </ul>
          )}
        </section>
      </div>

      {/* Phones: feed first, the composer lives in a bottom sheet (F11 AC-6). */}
      {canPost && (
      <button
        type='button'
        onClick={() => setSheetOpen(true)}
        className='btn btn-primary button-md fixed bottom-6 right-6 z-30 rounded-2xl px-5 py-3 shadow-lg lg:hidden'
      >
        <PlusIcon size={20} weight='bold' aria-hidden='true' />
        Drop
      </button>
      )}

      <dialog
        {...sheet}
        aria-labelledby='sheet-title'
        className='mx-auto mb-0 mt-auto max-h-[90vh] w-full max-w-lg rounded-t-3xl border border-edge bg-surface p-6 text-ink backdrop:bg-black/50 open:animate-[sheet-up_450ms_var(--ease-brand)]'
      >
        <div className='mb-4 flex items-center justify-between'>
          <h2 id='sheet-title' className='heading-6'>
            Share something
          </h2>
          <button type='button' onClick={() => setSheetOpen(false)} aria-label='Close' className='btn h-9 w-9 px-0 py-0 text-ink-muted hover:bg-raised'>
            <XIcon size={18} weight='bold' aria-hidden='true' />
          </button>
        </div>
        {sheetOpen && <Composer idPrefix='sheet' {...composerProps} />}
      </dialog>

      <Preview
        item={preview}
        onClose={() => setPreview(null)}
        onSave={() => saveItem(preview)}
      />

      <dialog
        {...passwordDialog}
        aria-labelledby='unlock-title'
        className='m-auto w-[calc(100%-2rem)] max-w-sm rounded-2xl border border-edge bg-surface p-6 text-ink backdrop:bg-black/50'
      >
        <form onSubmit={handlePrivateDownload}>
          <span className='flex h-10 w-10 items-center justify-center rounded-xl bg-amber-500/15 text-amber-600 dark:text-amber-300'>
            <LockKeyIcon size={20} weight='bold' aria-hidden='true' />
          </span>
          <h2 id='unlock-title' className='heading-6 mt-4'>
            {downloadTarget?.intent === "preview" ? "Unlock to preview" : "Unlock this file"}
          </h2>
          <p className='body-6 mt-2 text-ink-muted'>
            Enter the password from the sender. The file is decrypted on this device; its name appears once it is unlocked.
          </p>
          <label htmlFor='unlock-password' className='sr-only'>
            Password
          </label>
          <input
            id='unlock-password'
            type='password'
            value={downloadPassword}
            onChange={(e) => setDownloadPassword(e.target.value)}
            placeholder='Password'
            autoComplete='off'
            autoFocus
            className='body-6 mt-4 w-full rounded-xl border border-edge bg-surface px-3 py-2 font-mono text-ink outline-none focus:border-brand focus:ring-2 focus:ring-brand/30'
          />
          <div className='mt-4 flex gap-2'>
            <button type='button' onClick={() => setDownloadTarget(null)} className='btn btn-secondary button-md flex-1'>
              Cancel
            </button>
            <button type='submit' disabled={!downloadPassword} className='btn btn-primary button-md flex-1'>
              Unlock
            </button>
          </div>
        </form>
      </dialog>
    </div>
  );
};
