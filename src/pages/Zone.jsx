import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import toast, { Toaster } from "react-hot-toast";
import { ArrowClockwiseIcon, LockKeyIcon, PlusIcon, WarningCircleIcon, XIcon } from "@phosphor-icons/react";
import { config } from "../config";
import * as api from "../api";
import {
  MIN_PASSWORD_LENGTH,
  WrongPassword,
  decryptFile,
  decryptText,
  deriveKey,
  encryptFile,
  encryptText,
  generatePassword,
  newSalt,
} from "../crypto";
import { useDropStream } from "../useDropStream";
import { locate } from "../location";
import { RoomEntry } from "../components/RoomEntry";
import { BusyLabel } from "../components/Spinner";
import { Radar } from "./zone/Radar";
import { DropCard } from "./zone/DropCard";
import { Composer } from "./zone/Composer";

const EXPIRY_TIME = config.expiryTime;
const LOCATION_STORAGE_KEY = "droplr:last-location";
const OWNER_TOKENS_KEY = "droplr:owner-tokens";
const MIME_PATTERN = /^[\w.+-]+\/[\w.+-]+$/;
// Same list the server blocks for public files; for encrypted files we can only warn after decrypting.
const RISKY_EXTENSIONS = ["exe", "bat", "cmd", "sh", "msi", "apk", "scr", "js", "html", "htm", "svg"];
const LEAVE_MS = 450; // matches the card's fade out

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

// API drop → the shape the cards render.
const toCard = (drop) => ({
  _id: drop.id,
  kind: drop.kind,
  content: drop.text,
  filename: drop.e2e ? "Encrypted file" : drop.name,
  // public | private (password) | room (Private-room key, F05)
  visibility: drop.e2e === "room" ? "room" : drop.e2e ? "private" : "public",
  salt: drop.salt,
  size: drop.size,
  distance: drop.distance,
  expiresAt: drop.expiresAt,
  remainingTime: Math.max(0, drop.expiresAt - Date.now()),
});

const newestFirst = (a, b) => b.expiresAt - a.expiresAt;

const formatSize = (bytes) =>
  bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;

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
export const Zone = ({ room = null, header = null, onRoomInfo }) => {
  const [file, setFile] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [uploadStage, setUploadStage] = useState("");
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
  const [downloadTarget, setDownloadTarget] = useState(null);
  const [downloadPassword, setDownloadPassword] = useState("");
  const [lastSyncedAt, setLastSyncedAt] = useState(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const uploadRef = useRef(null);
  const knownIds = useRef(null); // null until the first load, so the first batch doesn't animate
  const location = useLocation();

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
  const where = useMemo(() => (room ? { room: room.code } : loc), [room, loc]);
  const privateRoom = room?.mode === "private";
  const ready = Boolean(room || (latitude && longitude));

  useEffect(() => {
    const timer = setInterval(
      () => setDrops((cards) => cards.map((card) => ({ ...card, remainingTime: Math.max(0, card.expiresAt - Date.now()) }))),
      1000
    );
    return () => clearInterval(timer);
  }, []);

  const formatDistance = useCallback(
    (distance) => (room ? "In this room" : distance < 10 ? "Within 10 m" : distance < 1000 ? `${distance} m away` : `${(distance / 1000).toFixed(1)} km away`),
    [room]
  );

  // Private-room texts arrive as ciphertext, from the list and from live events alike.
  const readable = useCallback(
    async (card) =>
      privateRoom && card.kind === "text"
        ? { ...card, content: await decryptText(room.key, card.content).catch(() => "⚠ Couldn't decrypt this text") }
        : card,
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
        const cards = await Promise.all(data.drops.map((drop) => readable(toCard(drop))));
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
    if (ready) fetchDrops();
  }, [fetchDrops, ready]);

  // F04: live events; the 15 s polling stays as the fallback inside the hook.
  const handleEvent = useCallback(
    async (event) => {
      if (event.type === "drop.created") {
        const card = { ...(await readable(toCard(event.drop))), fresh: true };
        const isNew = !knownIds.current?.has(card._id);
        knownIds.current?.add(card._id);
        setDrops((cards) => [...cards.filter((c) => c._id !== card._id), card].sort(newestFirst));
        setLastSyncedAt(new Date());
        if (isNew && !readOwnerTokens()[card._id]) {
          toast(`New ${card.kind === "text" ? "note" : "file"}, ${formatDistance(card.distance).toLowerCase()}`);
        }
      } else if (event.type === "drop.deleted") {
        removeDrop(event.id);
      } else if (event.type === "room.closed") {
        onRoomInfo?.(null);
      }
    },
    [readable, onRoomInfo, removeDrop, formatDistance]
  );
  const syncSilently = useCallback(() => fetchDrops(true), [fetchDrops]);
  const streamStatus = useDropStream(where, ready, { onEvent: handleEvent, onSync: syncSilently });

  const handleUpload = async () => {
    if (!file || !ready) return;

    if (file.size > config.maxFileSize - 64 * 1024) {
      toast.error("Please upload a file smaller than 100 MB");
      return;
    }

    const isPrivate = visibility === "private" && !privateRoom;
    if (isPrivate && password.length < MIN_PASSWORD_LENGTH) {
      toast.error(`Password files need at least ${MIN_PASSWORD_LENGTH} characters`);
      return;
    }

    setUploading(true);
    setProgress(0);
    setError(null);
    let created = null;

    try {
      let body = file;
      let contentType = MIME_PATTERN.test(file.type) ? file.type : "application/octet-stream";
      let meta = { name: file.name, mime: contentType, size: file.size };

      if (isPrivate) {
        setUploadStage("Encrypting on your device");
        const salt = newSalt();
        const key = await deriveKey(password, salt);
        body = await encryptFile(key, { name: file.name, mime: contentType }, await file.arrayBuffer());
        contentType = "application/octet-stream";
        meta = { e2e: "password", salt, size: body.byteLength };
      } else if (privateRoom) {
        setUploadStage("Encrypting on your device");
        body = await encryptFile(room.key, { name: file.name, mime: contentType }, await file.arrayBuffer());
        contentType = "application/octet-stream";
        meta = { e2e: "room", size: body.byteLength };
      }

      created = await api.createFile(where, meta);
      saveOwnerToken(created.drop.id, created.ownerToken);

      setUploadStage("Uploading");
      uploadRef.current = api.putWithProgress(created.uploadUrl, body, contentType, setProgress);
      await uploadRef.current.promise;
      await api.confirmFile(created.drop.id, where, created.ownerToken);

      setProgress(100);
      setFile(null);
      setPassword("");
      setShowPassword(false);
      setVisibility("public");
      setSheetOpen(false);
      toast.success(isPrivate || privateRoom ? "Encrypted and shared" : "Shared nearby");
      fetchDrops(true);
    } catch (err) {
      if (created) {
        // Clean up the half-finished drop now instead of waiting for it to expire.
        api.deleteDrop(created.drop.id, where, created.ownerToken).catch(() => {});
        forgetOwnerToken(created.drop.id);
      }
      if (err.name === "AbortError") toast("Upload cancelled");
      else setError(err.message || "Upload failed");
      console.error(err);
    } finally {
      uploadRef.current = null;
      setUploading(false);
      setUploadStage("");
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
        privateRoom ? { ciphertext: await encryptText(room.key, trimmedText) } : trimmedText
      );
      saveOwnerToken(drop.id, ownerToken);
      setTextContent("");
      setSheetOpen(false);
      toast.success("Note shared");
      fetchDrops(true);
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

  /** Fetches ciphertext, decrypts it here, saves it. getKey runs alongside the download. */
  const fetchAndSave = async (target, getKey) => {
    setDownloadingFile(target._id);
    setError(null);
    try {
      const url = await api.downloadUrl(target._id, where);
      const [key, encrypted] = await Promise.all([
        getKey(),
        fetch(url).then((r) => {
          if (!r.ok) throw new Error("Download failed");
          return r.arrayBuffer();
        }),
      ]);
      const { header: fileHeader, content } = await decryptFile(key, encrypted);
      const extension = fileHeader.name.split(".").pop().toLowerCase();
      if (
        RISKY_EXTENSIONS.includes(extension) &&
        !window.confirm(`"${fileHeader.name}" could run code on your device. Only open it if you trust the sender. Save it?`)
      ) {
        return;
      }
      saveBlob(new Blob([content], { type: fileHeader.mime }), fileHeader.name);
    } catch (err) {
      setError(err instanceof WrongPassword ? "Wrong password. Ask the sender to check it." : err.message || "Download failed");
      console.error(err);
    } finally {
      setDownloadingFile(null);
    }
  };

  const handleDownload = async (card) => {
    if (card.visibility === "room") return fetchAndSave(card, async () => room.key);
    if (card.visibility === "private") {
      setDownloadPassword("");
      setDownloadTarget(card);
      return;
    }

    setDownloadingFile(card._id);
    setError(null);
    try {
      // The link is an attachment, so the browser downloads it without leaving the page.
      window.location.href = await api.downloadUrl(card._id, where);
    } catch (err) {
      setError(err.message || "Download failed");
      console.error(err);
    } finally {
      setDownloadingFile(null);
    }
  };

  const handlePrivateDownload = async (event) => {
    event.preventDefault();
    if (!downloadTarget || !downloadPassword) return;
    const target = downloadTarget;
    const typed = downloadPassword;
    setDownloadTarget(null);
    setDownloadPassword("");
    await fetchAndSave(target, () => deriveKey(typed, target.salt));
  };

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
                <RoomEntry className='mt-3' />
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
    privateRoom,
    upload: {
      file,
      setFile,
      visibility,
      setVisibility,
      password,
      setPassword,
      showPassword,
      onGenerate: () => {
        setPassword(generatePassword());
        setShowPassword(true);
      },
      uploading,
      progress,
      stage: uploadStage,
      onUpload: handleUpload,
      onCancel: () => uploadRef.current?.abort(),
      maxSizeLabel: formatSize(config.maxFileSize),
    },
    note: { text: textContent, setText: setTextContent, sharing: sharingText, onShare: handleShareText },
  };

  return (
    <div className='mx-auto max-w-6xl px-4 pb-32 pt-24 md:px-6 md:pt-28 lg:pb-16'>
      <Toaster
        position='bottom-center'
        toastOptions={{
          className: "body-5",
          style: { background: "var(--surface)", color: "var(--ink)", border: "1px solid var(--edge)", borderRadius: "12px" },
        }}
        containerStyle={{ bottom: 96 }}
      />

      {header}

      <div className='grid gap-6 lg:grid-cols-[360px_1fr] lg:items-start'>
        <aside className='grid gap-4 lg:sticky lg:top-24'>
          <section className='flex items-center gap-4 rounded-3xl border border-edge bg-surface p-4 lg:flex-col lg:items-stretch lg:p-6'>
            <Radar drops={drops} room={room} className='w-28 shrink-0 sm:w-36 lg:mx-auto lg:w-full lg:max-w-[260px]' />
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
                {room ? "Everyone in this room sees what is shared here." : "Distances are real, directions are not."}
              </p>
            </div>
          </section>

          <section aria-labelledby='composer-title' className='hidden rounded-3xl border border-edge bg-surface p-6 lg:block'>
            <h2 id='composer-title' className='heading-6 mb-4 text-ink'>
              Share something
            </h2>
            <Composer idPrefix='desk' {...composerProps} />
          </section>
        </aside>

        <section aria-labelledby='feed-title' aria-live='polite'>
          <div className='mb-4 flex items-center justify-between gap-3'>
            <h2 id='feed-title' className='heading-5 text-ink'>
              {room ? "In this room" : "Around you"}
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
                {room
                  ? "Share the QR code, then drop something. It shows up here for everyone in the room."
                  : "Anything you drop reaches people within about 200 m, and disappears after 20 minutes."}
              </p>
              <button type='button' onClick={() => setSheetOpen(true)} className='btn btn-primary button-md mt-6 lg:hidden'>
                <PlusIcon size={18} weight='bold' aria-hidden='true' />
                Drop something
              </button>
            </div>
          ) : (
            <ul className='grid gap-3'>
              {drops.map((drop) => (
                <DropCard
                  key={drop._id}
                  drop={drop}
                  distanceLabel={formatDistance(drop.distance)}
                  sizeLabel={formatSize(drop.size)}
                  mine={Boolean(owned[drop._id])}
                  busy={downloadingFile === drop._id}
                  deleting={deletingId === drop._id}
                  onDownload={() => handleDownload(drop)}
                  onDelete={() => handleDelete(drop._id)}
                />
              ))}
            </ul>
          )}
        </section>
      </div>

      {/* Phones: feed first, the composer lives in a bottom sheet (F11 AC-6). */}
      <button
        type='button'
        onClick={() => setSheetOpen(true)}
        className='btn btn-primary button-md fixed bottom-6 right-6 z-30 rounded-2xl px-5 py-3 shadow-lg lg:hidden'
      >
        <PlusIcon size={20} weight='bold' aria-hidden='true' />
        Drop
      </button>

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
            Unlock this file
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
