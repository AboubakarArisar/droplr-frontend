import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import toast, { Toaster } from "react-hot-toast";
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

const EXPIRY_TIME = config.expiryTime;
const LOCATION_STORAGE_KEY = "droplr:last-location";
const OWNER_TOKENS_KEY = "droplr:owner-tokens";
const MIME_PATTERN = /^[\w.+-]+\/[\w.+-]+$/;
// Same list the server blocks for public files; for encrypted files we can only warn after decrypting.
const RISKY_EXTENSIONS = ["exe", "bat", "cmd", "sh", "msi", "apk", "scr", "js", "html", "htm", "svg"];

// { [dropId]: { token, exp } }; only the device that shared a drop can delete it.
const readOwnerTokens = () => {
  try {
    const tokens = JSON.parse(localStorage.getItem(OWNER_TOKENS_KEY)) || {};
    const now = Date.now();
    return Object.fromEntries(
      Object.entries(tokens).filter(([, entry]) => entry.exp > now)
    );
  } catch {
    return {};
  }
};

const writeOwnerTokens = (tokens) =>
  localStorage.setItem(OWNER_TOKENS_KEY, JSON.stringify(tokens));

const saveOwnerToken = (id, token) =>
  writeOwnerTokens({ ...readOwnerTokens(), [id]: { token, exp: Date.now() + EXPIRY_TIME } });

const forgetOwnerToken = (id) => {
  const { [id]: _removed, ...remaining } = readOwnerTokens();
  writeOwnerTokens(remaining);
};

// API drop → the shape the cards below render.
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

/**
 * Nearby zone, or a room when `room` is given ({ code, mode, key? }, F05).
 * `header` replaces the zone banner; `onRoomInfo` gets fresh room info, or null once the room is gone.
 */
export const Zone = ({ room = null, header = null, onRoomInfo }) => {
  const [file, setFile] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [uploadStage, setUploadStage] = useState("");
  const [nearbyFiles, setNearbyFiles] = useState([]);
  const [nearbyTexts, setNearbyTexts] = useState([]);
  const [error, setError] = useState(null);
  const [loadingFiles, setLoadingFiles] = useState(false);
  const [downloadingFile, setDownloadingFile] = useState(null);
  const [textContent, setTextContent] = useState("");
  const [sharingText, setSharingText] = useState(false);
  const [deletingId, setDeletingId] = useState(null);
  const [isDragging, setIsDragging] = useState(false);
  const [visibility, setVisibility] = useState("public");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showPasswordPrompt, setShowPasswordPrompt] = useState(false);
  const [downloadTarget, setDownloadTarget] = useState(null);
  const [downloadPassword, setDownloadPassword] = useState("");
  const [lastSyncedAt, setLastSyncedAt] = useState(null);
  const uploadRef = useRef(null);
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
  const loc = useMemo(
    () => ({ lat: latitude, lng: longitude, acc: accuracy }),
    [latitude, longitude, accuracy]
  );
  const where = useMemo(() => (room ? { room: room.code } : loc), [room, loc]);
  const privateRoom = room?.mode === "private";
  const ready = Boolean(room || (latitude && longitude));

  useEffect(() => {
    const tick = (cards) =>
      cards.map((card) => ({ ...card, remainingTime: Math.max(0, card.expiresAt - Date.now()) }));
    const timer = setInterval(() => {
      setNearbyFiles(tick);
      setNearbyTexts(tick);
    }, 1000);

    return () => clearInterval(timer);
  }, []);

  const formatRemainingTime = (remainingTime) => {
    if (remainingTime <= 0) return "Expired";

    const minutes = Math.floor(remainingTime / 60000);
    const seconds = Math.floor((remainingTime % 60000) / 1000);
    return `${minutes}:${seconds.toString().padStart(2, "0")}`;
  };

  const formatDistance = (distance) => {
    if (room) return "In this room";
    if (distance < 1000) return `${distance}m away`;
    return `${(distance / 1000).toFixed(1)}km away`;
  };

  const formatSyncTime = (date) => {
    if (!date) return "Not synced yet";

    return `Updated ${date.toLocaleTimeString([], {
      hour: "numeric",
      minute: "2-digit",
    })}`;
  };

  // Private-room texts arrive as ciphertext, from the list and from live events alike.
  const readable = useCallback(
    async (card) =>
      privateRoom && card.kind === "text"
        ? { ...card, content: await decryptText(room.key, card.content).catch(() => "⚠ Couldn't decrypt this text") }
        : card,
    [privateRoom, room]
  );

  const fetchDrops = useCallback(async (silent = false) => {
    if (!silent) setLoadingFiles(true);

    try {
      const data = await api.listDrops(where);
      const cards = await Promise.all(data.drops.map((drop) => readable(toCard(drop))));
      if (data.room) onRoomInfo?.(data.room);
      setNearbyFiles(cards.filter((card) => card.kind === "file"));
      setNearbyTexts(cards.filter((card) => card.kind === "text"));
      setLastSyncedAt(new Date());
      if (!silent) setError(null);
    } catch (err) {
      if (room && err.code === "ROOM_NOT_FOUND") onRoomInfo?.(null);
      else setError("Couldn't load nearby shares");
      console.error(err);
    } finally {
      if (!silent) setLoadingFiles(false);
    }
  }, [where, room, readable, onRoomInfo]);

  useEffect(() => {
    if (ready) fetchDrops();
  }, [fetchDrops, ready]);

  // F04: live events replace the 15 s polling (which stays as the fallback inside the hook).
  const handleEvent = useCallback(
    async (event) => {
      if (event.type === "drop.created") {
        const card = await readable(toCard(event.drop));
        const upsert = (cards) =>
          [...cards.filter((c) => c._id !== card._id), card].sort((a, b) => a.distance - b.distance);
        (card.kind === "file" ? setNearbyFiles : setNearbyTexts)(upsert);
        setLastSyncedAt(new Date());
      } else if (event.type === "drop.deleted") {
        const without = (cards) => cards.filter((c) => c._id !== event.id);
        setNearbyFiles(without);
        setNearbyTexts(without);
      } else if (event.type === "room.closed") {
        onRoomInfo?.(null);
      }
    },
    [readable, onRoomInfo]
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
      toast.error(`Private files need a password of at least ${MIN_PASSWORD_LENGTH} characters`);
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
      toast.success(isPrivate || privateRoom ? "Encrypted file dropped into the zone" : "File dropped into the zone");
      fetchDrops();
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

  const handleCancelUpload = () => uploadRef.current?.abort();

  const handleShareText = async () => {
    const trimmedText = textContent.trim();

    if (!trimmedText || !ready) return;

    if (trimmedText.length > 10000) {
      toast.error("Text must be 10,000 characters or fewer");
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
      toast.success("Text shared into the zone");
      fetchDrops();
    } catch (err) {
      setError(err.message || "Text share failed");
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
      setNearbyTexts((cards) => cards.filter((card) => card._id !== id));
      setNearbyFiles((cards) => cards.filter((card) => card._id !== id));
      toast.success("Deleted for everyone");
    } catch (err) {
      setError(err.message || "Delete failed");
      console.error(err);
    } finally {
      setDeletingId(null);
    }
  };

  const handleDownload = async (currentFile) => {
    if (currentFile.visibility === "room") return fetchAndSave(currentFile, async () => room.key);
    if (currentFile.visibility === "private") {
      setDownloadTarget(currentFile);
      setShowPasswordPrompt(true);
      setDownloadPassword("");
      return;
    }

    setDownloadingFile(currentFile._id);
    setError(null);
    try {
      // The link is an attachment, so the browser downloads it without leaving the page.
      window.location.href = await api.downloadUrl(currentFile._id, where);
    } catch (err) {
      setError(err.message || "Error downloading file");
      console.error(err);
    } finally {
      setDownloadingFile(null);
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
      const { header, content } = await decryptFile(key, encrypted);
      const extension = header.name.split(".").pop().toLowerCase();
      if (
        RISKY_EXTENSIONS.includes(extension) &&
        !window.confirm(`"${header.name}" could run code on your device. Only open it if you trust the sender. Save it?`)
      ) {
        return;
      }
      saveBlob(new Blob([content], { type: header.mime }), header.name);
    } catch (err) {
      setError(err instanceof WrongPassword ? "Wrong password" : err.message || "Error downloading file");
      console.error(err);
    } finally {
      setDownloadingFile(null);
    }
  };

  const handlePrivateDownload = async () => {
    if (!downloadTarget) return;

    const target = downloadTarget;
    const typed = downloadPassword;
    setShowPasswordPrompt(false);
    setDownloadTarget(null);
    setDownloadPassword("");
    await fetchAndSave(target, () => deriveKey(typed, target.salt));
  };

  const handleDragOver = (e) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = (e) => {
    e.preventDefault();
    setIsDragging(false);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setIsDragging(false);
    const droppedFile = e.dataTransfer.files[0];

    if (droppedFile) {
      setFile(droppedFile);
    }
  };

  const getFileIcon = (filename) => {
    const extension = filename.split(".").pop().toLowerCase();

    const iconMap = {
      jpg: "M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z",
      jpeg: "M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z",
      png: "M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z",
      gif: "M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z",
      pdf: "M7 21h10a2 2 0 002-2V9.414a1 1 0 00-.293-.707l-5.414-5.414A1 1 0 0012.586 3H7a2 2 0 00-2 2v14a2 2 0 002 2z",
      doc: "M7 21h10a2 2 0 002-2V9.414a1 1 0 00-.293-.707l-5.414-5.414A1 1 0 0012.586 3H7a2 2 0 00-2 2v14a2 2 0 002 2z",
      docx: "M7 21h10a2 2 0 002-2V9.414a1 1 0 00-.293-.707l-5.414-5.414A1 1 0 0012.586 3H7a2 2 0 00-2 2v14a2 2 0 002 2z",
      txt: "M7 21h10a2 2 0 002-2V9.414a1 1 0 00-.293-.707l-5.414-5.414A1 1 0 0012.586 3H7a2 2 0 00-2 2v14a2 2 0 002 2z",
      mp3: "M9 19V6l12-3v13M9 19c0 1.105-1.343 2-3 2s-3-.895-3-2 1.343-2 3-2 3 .895 3 2zm12-3c0 1.105-1.343 2-3 2s-3-.895-3-2 1.343-2 3-2 3 .895 3 2zM9 10l12-3",
      wav: "M9 19V6l12-3v13M9 19c0 1.105-1.343 2-3 2s-3-.895-3-2 1.343-2 3-2 3 .895 3 2zm12-3c0 1.105-1.343 2-3 2s-3-.895-3-2 1.343-2 3-2 3 .895 3 2zM9 10l12-3",
      mp4: "M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z",
      mov: "M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z",
      zip: "M5 8h14M5 8a2 2 0 110-4h14a2 2 0 110 4M5 8v10a2 2 0 002 2h10a2 2 0 002-2V8m-9 4h4",
      rar: "M5 8h14M5 8a2 2 0 110-4h14a2 2 0 110 4M5 8v10a2 2 0 002 2h10a2 2 0 002-2V8m-9 4h4",
      js: "M10 20l4-16m4 4l4 4-4 4M6 16l-4-4 4-4",
      html: "M10 20l4-16m4 4l4 4-4 4M6 16l-4-4 4-4",
      css: "M10 20l4-16m4 4l4 4-4 4M6 16l-4-4 4-4",
      default:
        "M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z",
    };

    return iconMap[extension] || iconMap.default;
  };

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

  return (
    <div className='min-h-screen'>
      <Toaster />
      <div className='mx-auto max-w-7xl px-4 pb-8 pt-24 md:px-8 md:pt-28'>
        {header ?? (
        <div className='mb-5 rounded-2xl border border-[color:var(--line)] bg-white/85 px-4 py-3 shadow-sm md:px-5'>
          <div className='flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between'>
            <div className='min-w-0'>
              <div className='flex flex-wrap items-center gap-3'>
                <span className='inline-flex items-center gap-2 rounded-full bg-green-50 px-3 py-1.5 text-sm font-semibold text-green-700'>
                  <span className='h-2.5 w-2.5 rounded-full bg-green-500' />
                  Zone active
                </span>
                <h1 className='text-xl font-bold tracking-tight text-slate-950 md:text-2xl'>
                  Share nearby
                </h1>
              </div>
              <p className='mt-2 text-sm leading-6 text-slate-600'>
                Files and text appear live, stay nearby, and expire after 20 minutes.
              </p>
            </div>

            <div className='flex flex-wrap gap-2 text-xs font-semibold text-slate-600'>
              <span className='rounded-full bg-slate-100 px-3 py-1.5'>
                Public files download instantly
              </span>
              <span className='rounded-full bg-slate-100 px-3 py-1.5'>
                Private files are end to end encrypted
              </span>
              <span className='rounded-full bg-slate-100 px-3 py-1.5'>
                Only you can delete what you share
              </span>
            </div>
          </div>
        </div>
        )}

        <div className='grid grid-cols-1 gap-6 lg:grid-cols-[0.95fr_1.05fr]'>
          <div className='glass-panel rounded-2xl p-6 md:p-8'>
            <div className='mb-6 flex items-center justify-between'>
              <h2 className='text-2xl font-bold tracking-tight text-slate-900'>
                Drop a file
              </h2>
              <div className='rounded-full bg-blue-50 px-3 py-2 text-xs font-semibold uppercase tracking-[0.2em] text-blue-700'>
                20 min live
              </div>
            </div>

            <div
              className={`relative rounded-xl border-2 border-dashed p-8 transition-all duration-300 ${
                isDragging
                  ? "border-blue-500 bg-blue-50"
                  : "border-blue-200 bg-white hover:border-blue-400"
              }`}
              onDragOver={handleDragOver}
              onDragLeave={handleDragLeave}
              onDrop={handleDrop}
            >
              <input
                type='file'
                onChange={(e) => setFile(e.target.files[0])}
                className='absolute inset-0 h-full w-full cursor-pointer opacity-0'
              />
              <div className='text-center'>
                <div className='mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-blue-600 text-white shadow-sm'>
                  <svg
                    className='h-7 w-7'
                    fill='none'
                    stroke='currentColor'
                    viewBox='0 0 24 24'
                  >
                    <path
                      strokeLinecap='round'
                      strokeLinejoin='round'
                      strokeWidth='2'
                      d='M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12'
                    />
                  </svg>
                </div>
                <p className='text-lg font-bold text-slate-900'>
                  {file ? file.name : "Drag a file into the zone"}
                </p>
                <p className='mt-2 text-sm text-slate-500'>
                  or click to browse from your device
                </p>
                {file && (
                  <p className='mt-4 text-sm font-semibold text-blue-700'>
                    {(file.size / 1024 / 1024).toFixed(2)}MB selected
                  </p>
                )}
              </div>
            </div>

            {privateRoom ? (
              <p className='mt-5 rounded-xl bg-slate-900 px-4 py-3 text-sm font-semibold text-white'>
                🔒 Files and text in this room are encrypted on your device with the room key.
              </p>
            ) : (
            <div className='mt-5 grid gap-4'>
              <div className='grid gap-2'>
                <label className='text-sm font-semibold text-slate-700'>
                  Visibility
                </label>
                <select
                  className='w-full rounded-xl border border-[color:var(--line)] bg-white px-4 py-3 shadow-sm outline-none transition focus:ring-2 focus:ring-blue-400'
                  value={visibility}
                  onChange={(e) => setVisibility(e.target.value)}
                  disabled={uploading}
                >
                  <option value='public'>Public: anyone nearby can download</option>
                  <option value='private'>Private: password, end to end encrypted</option>
                </select>
              </div>

              {visibility === "private" && (
                <div className='grid gap-2'>
                  <label className='text-sm font-semibold text-slate-700'>
                    Password
                  </label>
                  <div className='flex gap-2'>
                    <input
                      type={showPassword ? "text" : "password"}
                      className='w-full rounded-xl border border-[color:var(--line)] bg-white px-4 py-3 font-mono shadow-sm outline-none transition focus:ring-2 focus:ring-blue-400'
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder={`At least ${MIN_PASSWORD_LENGTH} characters`}
                      autoComplete='new-password'
                      disabled={uploading}
                    />
                    <button
                      type='button'
                      onClick={() => {
                        setPassword(generatePassword());
                        setShowPassword(true);
                      }}
                      disabled={uploading}
                      className='shrink-0 rounded-xl bg-slate-100 px-4 py-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-200'
                    >
                      Generate
                    </button>
                  </div>
                  <p className='text-xs leading-5 text-slate-500'>
                    Your file is encrypted on this device before upload, so not even Droplr can open it.
                    Share the password in person. It can't be recovered if lost.
                  </p>
                </div>
              )}
            </div>
            )}

            {uploading && (
              <div className='mt-6 space-y-3 rounded-xl border border-blue-200 bg-blue-50 p-4'>
                <div className='flex items-center justify-between text-sm'>
                  <span className='font-semibold text-slate-800'>
                    {uploadStage || "Uploading"}
                  </span>
                  <span className='flex items-center gap-3'>
                    <span className='font-bold text-blue-700'>{progress}%</span>
                    <button
                      type='button'
                      onClick={handleCancelUpload}
                      className='rounded-lg bg-white px-3 py-1 text-xs font-semibold text-slate-700 shadow-sm hover:bg-slate-100'
                    >
                      Cancel
                    </button>
                  </span>
                </div>
                <div className='h-3 w-full overflow-hidden rounded-full bg-blue-100'>
                  <div
                    className='h-full rounded-full bg-blue-600 transition-all duration-300 ease-out'
                    style={{ width: `${progress}%` }}
                  />
                </div>
              </div>
            )}

            {error && (
              <div className='mt-4 rounded-2xl border border-red-200 bg-red-50 p-4'>
                <p className='text-sm text-red-700'>{error}</p>
              </div>
            )}

            <button
              onClick={handleUpload}
              disabled={!file || uploading}
              className={`mt-6 flex w-full items-center justify-center space-x-2 rounded-2xl px-4 py-4 font-semibold transition-all ${
                uploading
                  ? "cursor-wait bg-blue-200 text-blue-800"
                  : !file
                  ? "cursor-not-allowed bg-slate-200 text-slate-500"
                  : "cursor-pointer bg-blue-600 text-white shadow-sm hover:translate-y-[-1px] hover:bg-blue-700"
              }`}
            >
              {uploading ? (
                <>
                  <svg
                    className='h-5 w-5 animate-spin'
                    xmlns='http://www.w3.org/2000/svg'
                    fill='none'
                    viewBox='0 0 24 24'
                  >
                    <circle
                      className='opacity-25'
                      cx='12'
                      cy='12'
                      r='10'
                      stroke='currentColor'
                      strokeWidth='4'
                    ></circle>
                    <path
                      className='opacity-75'
                      fill='currentColor'
                      d='M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z'
                    ></path>
                  </svg>
                  <span>Uploading... {progress}%</span>
                </>
              ) : (
                <>
                  <svg
                    className='h-5 w-5'
                    fill='none'
                    stroke='currentColor'
                    viewBox='0 0 24 24'
                  >
                    <path
                      strokeLinecap='round'
                      strokeLinejoin='round'
                      strokeWidth='2'
                      d='M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4'
                    />
                  </svg>
                  <span>Upload into zone</span>
                </>
              )}
            </button>

            <div className='mt-8 border-t border-[color:var(--line)] pt-8'>
              <div className='mb-4 flex items-center justify-between gap-3'>
                <div>
                  <h2 className='text-2xl font-bold tracking-tight text-slate-900'>
                    Share text
                  </h2>
                  <p className='mt-1 text-sm text-slate-500'>
                    Paste notes, links, or quick messages for nearby users.
                  </p>
                </div>
                <div className='rounded-full bg-slate-100 px-3 py-2 text-xs font-semibold uppercase tracking-[0.2em] text-slate-700'>
                  20 min live
                </div>
              </div>

              <textarea
                className='min-h-36 w-full resize-y rounded-xl border border-[color:var(--line)] bg-white px-4 py-3 text-slate-800 shadow-sm outline-none transition placeholder:text-slate-400 focus:ring-2 focus:ring-blue-400'
                value={textContent}
                onChange={(e) => setTextContent(e.target.value)}
                placeholder='Type or paste text to share nearby'
                disabled={sharingText}
                maxLength={10000}
              />
              <div className='mt-3 flex items-center justify-between gap-3 text-xs text-slate-500'>
                <span>{textContent.trim().length} / 10000 characters</span>
                <button
                  onClick={handleShareText}
                  disabled={!textContent.trim() || sharingText}
                  className={`rounded-xl px-4 py-3 text-sm font-semibold transition-all ${
                    sharingText
                      ? "cursor-wait bg-slate-200 text-slate-500"
                      : !textContent.trim()
                      ? "cursor-not-allowed bg-slate-200 text-slate-500"
                      : "bg-slate-900 text-white shadow-sm hover:translate-y-[-1px] hover:bg-slate-800"
                  }`}
                >
                  {sharingText ? "Sharing..." : "Share text"}
                </button>
              </div>
            </div>
          </div>

          <div className='glass-panel rounded-2xl p-6 md:p-8'>
            <div className='mb-6 flex flex-wrap items-center justify-between gap-4'>
              <div>
                <h2 className='text-2xl font-bold tracking-tight text-slate-900'>
                  Nearby shares
                </h2>
                <p className='mt-1 text-sm text-slate-500'>
                  {streamStatus === "live" ? (
                    <span className='font-semibold text-green-700'>● Live</span>
                  ) : (
                    formatSyncTime(lastSyncedAt)
                  )}
                </p>
              </div>
              <div className='flex items-center gap-2'>
                <button
                  onClick={() => fetchDrops()}
                  disabled={loadingFiles}
                  className={`rounded-2xl px-4 py-3 text-sm font-semibold transition ${
                    loadingFiles
                      ? "cursor-wait bg-slate-200 text-slate-500"
                      : "bg-slate-900 text-white hover:bg-slate-800"
                  }`}
                >
                  {loadingFiles ? "Refreshing..." : "Refresh"}
                </button>
              </div>
            </div>

            {nearbyTexts.length > 0 && (
              <div className='mb-6 space-y-4'>
                {nearbyTexts.map((currentText) => (
                  <div
                    key={currentText._id}
                    className='rounded-xl border border-[color:var(--line)] bg-white p-5 shadow-sm transition-all duration-300 hover:border-blue-200 hover:shadow-md'
                  >
                    <div className='flex flex-col gap-4 md:flex-row md:items-start md:justify-between'>
                      <div className='min-w-0 flex-1'>
                        <div className='mb-3 flex flex-wrap items-center gap-2 text-sm'>
                          <span className='rounded-full bg-blue-50 px-3 py-1 font-semibold text-blue-700'>
                            Text
                          </span>
                          <span className='rounded-full bg-slate-100 px-3 py-1 font-semibold text-slate-700'>
                            {formatRemainingTime(currentText.remainingTime)}
                          </span>
                          <span className='rounded-full bg-slate-100 px-3 py-1 text-slate-600'>
                            {formatDistance(currentText.distance)}
                          </span>
                        </div>
                        <p className='whitespace-pre-wrap break-words text-sm leading-6 text-slate-700'>
                          {currentText.content}
                        </p>
                      </div>

                      {readOwnerTokens()[currentText._id] && (
                      <button
                        onClick={() => handleDelete(currentText._id)}
                        disabled={deletingId === currentText._id}
                        className={`inline-flex items-center justify-center rounded-2xl px-4 py-3 text-sm font-semibold transition-all ${
                          deletingId === currentText._id
                            ? "cursor-wait bg-slate-200 text-slate-500"
                            : "bg-red-50 text-red-700 hover:bg-red-100"
                        }`}
                      >
                        {deletingId === currentText._id ? "Deleting..." : "Delete"}
                      </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {loadingFiles ? (
              <div className='flex items-center justify-center py-12'>
                <svg
                  className='h-8 w-8 animate-spin text-blue-600'
                  xmlns='http://www.w3.org/2000/svg'
                  fill='none'
                  viewBox='0 0 24 24'
                >
                  <circle
                    className='opacity-25'
                    cx='12'
                    cy='12'
                    r='10'
                    stroke='currentColor'
                    strokeWidth='4'
                  ></circle>
                  <path
                    className='opacity-75'
                    fill='currentColor'
                    d='M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z'
                  ></path>
                </svg>
              </div>
            ) : nearbyFiles.length === 0 && nearbyTexts.length === 0 ? (
              <div className='rounded-2xl border border-dashed border-blue-200 bg-white px-6 py-14 text-center'>
                <div className='mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-blue-50 text-blue-700'>
                  <svg
                    className='h-7 w-7'
                    fill='none'
                    stroke='currentColor'
                    viewBox='0 0 24 24'
                  >
                    <path
                      strokeLinecap='round'
                      strokeLinejoin='round'
                      strokeWidth='2'
                      d='M20 13V6a2 2 0 00-2-2H6a2 2 0 00-2 2v7m16 0v5a2 2 0 01-2 2H6a2 2 0 01-2-2v-5m16 0h-2.586a1 1 0 00-.707.293l-2.414 2.414a1 1 0 01-.707.293h-3.172a1 1 0 01-.707-.293l-2.414-2.414A1 1 0 006.586 13H4'
                    />
                  </svg>
                </div>
                <p className='mt-4 text-xl font-bold text-slate-900'>
                  No shares in this zone yet
                </p>
                <p className='mt-3 text-slate-500'>
                  Drop the first file, share text, or wait for someone nearby.
                </p>
              </div>
            ) : nearbyFiles.length > 0 ? (
              <div className='space-y-4 max-h-[720px] overflow-y-auto pr-2 custom-scrollbar'>
                {nearbyFiles.map((currentFile) => (
                  <div
                    key={currentFile._id}
                    className='group rounded-xl border border-[color:var(--line)] bg-white p-5 shadow-sm transition-all duration-300 hover:border-blue-200 hover:shadow-md'
                  >
                    <div className='flex flex-col gap-4 md:flex-row md:items-center md:justify-between'>
                      <div className='flex items-start gap-4'>
                        <div className='relative rounded-xl bg-blue-50 p-3 text-blue-700'>
                          <svg
                            className='h-6 w-6'
                            fill='none'
                            stroke='currentColor'
                            viewBox='0 0 24 24'
                          >
                            <path
                              strokeLinecap='round'
                              strokeLinejoin='round'
                              strokeWidth='2'
                              d={getFileIcon(currentFile.filename)}
                            />
                          </svg>
                        </div>
                        <div>
                          <div className='flex flex-wrap items-center gap-2'>
                            <h3 className='text-lg font-bold text-slate-900 transition-colors group-hover:text-blue-700'>
                              {currentFile.filename}
                            </h3>
                            <span
                              className={`rounded-full px-3 py-1 text-xs font-semibold uppercase tracking-[0.15em] ${
                                currentFile.visibility !== "public"
                                  ? "bg-slate-900 text-white"
                                  : "bg-green-100 text-green-800"
                              }`}
                            >
                              {currentFile.visibility !== "public"
                                ? "🔒 End to end encrypted"
                                : room
                                ? "Open room · not end to end encrypted"
                                : "Visible to anyone nearby"}
                            </span>
                          </div>
                          <div className='mt-3 flex flex-wrap items-center gap-2 text-sm'>
                            <span className='rounded-full bg-blue-50 px-3 py-1 font-semibold text-blue-700'>
                              {formatRemainingTime(currentFile.remainingTime)}
                            </span>
                            <span className='rounded-full bg-slate-100 px-3 py-1 text-slate-600'>
                              {formatDistance(currentFile.distance)}
                            </span>
                            <span className='rounded-full bg-slate-100 px-3 py-1 text-slate-600'>
                              {formatSize(currentFile.size)}
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className='flex gap-2'>
                      <button
                        onClick={() => handleDownload(currentFile)}
                        disabled={
                          downloadingFile === currentFile._id ||
                          currentFile.remainingTime <= 0
                        }
                        className={`inline-flex items-center justify-center rounded-2xl px-4 py-3 font-semibold transition-all ${
                          downloadingFile === currentFile._id
                            ? "cursor-wait bg-slate-200 text-slate-500"
                            : currentFile.remainingTime <= 0
                            ? "cursor-not-allowed bg-slate-200 text-slate-500"
                            : "bg-blue-600 text-white shadow-sm hover:translate-y-[-1px] hover:bg-blue-700"
                        }`}
                      >
                        {downloadingFile === currentFile._id
                          ? "Downloading..."
                          : "Download"}
                      </button>
                      {readOwnerTokens()[currentFile._id] && (
                        <button
                          onClick={() => handleDelete(currentFile._id)}
                          disabled={deletingId === currentFile._id}
                          className='inline-flex items-center justify-center rounded-2xl bg-red-50 px-4 py-3 font-semibold text-red-700 transition hover:bg-red-100'
                        >
                          {deletingId === currentFile._id ? "Deleting..." : "Delete now"}
                        </button>
                      )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            ) : null}

            {!loadingFiles && nearbyFiles.length === 0 && nearbyTexts.length > 0 && (
              <div className='rounded-2xl border border-dashed border-blue-200 bg-white px-6 py-10 text-center'>
                <p className='text-lg font-bold text-slate-900'>
                  No files nearby
                </p>
                <p className='mt-2 text-sm text-slate-500'>
                  Shared text is visible above and will expire after 20 minutes.
                </p>
              </div>
            )}
          </div>
        </div>
      </div>

      {showPasswordPrompt && (
        <div className='fixed inset-0 z-50 flex items-center justify-center bg-black/35 px-4'>
          <div className='w-full max-w-sm rounded-2xl border border-[color:var(--line)] bg-white p-6 shadow-2xl'>
            <h3 className='mb-2 flex items-center gap-2 text-lg font-bold text-slate-900'>
              <svg
                className='h-5 w-5 text-slate-500'
                fill='none'
                stroke='currentColor'
                viewBox='0 0 24 24'
              >
                <path
                  strokeLinecap='round'
                  strokeLinejoin='round'
                  strokeWidth='2'
                  d='M12 17a2 2 0 002-2v-2a2 2 0 00-4 0v2a2 2 0 002 2zm6-2V9a6 6 0 10-12 0v6a2 2 0 002 2h8a2 2 0 002-2z'
                />
              </svg>
              Encrypted file
            </h3>
            <p className='mb-4 text-sm text-slate-500'>
              Enter the password from the sender. The file is decrypted on this device; its name
              appears once it's unlocked.
            </p>
            <input
              type='password'
              className='mb-3 w-full rounded-xl border border-[color:var(--line)] px-4 py-3 focus:outline-none focus:ring-2 focus:ring-blue-400'
              placeholder='Password'
              value={downloadPassword}
              onChange={(e) => setDownloadPassword(e.target.value)}
              autoFocus
            />
            <div className='flex gap-2'>
              <button
                className='flex-1 rounded-xl bg-blue-600 py-3 font-semibold text-white transition hover:bg-blue-700'
                onClick={handlePrivateDownload}
                disabled={!downloadPassword || downloadingFile}
              >
                Download
              </button>
              <button
                className='flex-1 rounded-xl bg-slate-100 py-3 font-semibold text-slate-700 transition hover:bg-slate-200'
                onClick={() => {
                  setShowPasswordPrompt(false);
                  setDownloadTarget(null);
                  setDownloadPassword("");
                }}
                disabled={downloadingFile}
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      <style>{`
        .custom-scrollbar::-webkit-scrollbar {
          width: 6px;
        }

        .custom-scrollbar::-webkit-scrollbar-track {
          background: #f3f4f6;
          border-radius: 3px;
        }

        .custom-scrollbar::-webkit-scrollbar-thumb {
          background: #2563eb;
          border-radius: 3px;
        }

        .custom-scrollbar::-webkit-scrollbar-thumb:hover {
          background: #1d4ed8;
        }
      `}</style>
    </div>
  );
};
