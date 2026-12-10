import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import QRCode from "qrcode";
import { CheckIcon, CrownIcon, LinkIcon, LockKeyIcon, MegaphoneIcon, ShareNetworkIcon, UsersIcon } from "@phosphor-icons/react";
import * as api from "../api";
import { ask } from "../confirm";
import { importRoomKey } from "../crypto";
import { RoomEntry } from "../components/RoomEntry";
import { BusyLabel } from "../components/Spinner";
import toast from "react-hot-toast";
import { Zone } from "./Zone";

export const Message = ({ title, children }) => (
  <div className='mx-auto flex min-h-[80vh] w-full max-w-xl items-center px-6 pb-14 pt-28'>
    <div className='w-full rounded-3xl border border-edge bg-surface p-6 text-center md:p-10'>
      <h1 className='heading-5 text-ink'>{title}</h1>
      <p className='body-6 mt-3 text-ink-muted'>{children}</p>
      <RoomEntry className='mt-6 text-left' />
      <Link to='/' className='caption-1 mt-8 inline-block text-ink-muted hover:text-ink'>
        Back to home
      </Link>
    </div>
  </div>
);

const minutesLeft = (expiresAt) => Math.max(0, Math.ceil((expiresAt - Date.now()) / 60000));

/** F08 AC-8: the host's controls. */
const HostBar = ({ room, onChange }) => {
  const [busy, setBusy] = useState(null);

  const run = async (what, action) => {
    setBusy(what);
    try {
      await action();
    } catch (err) {
      toast.error(err.message || "Something went wrong");
    } finally {
      setBusy(null);
    }
  };

  const toggleHostOnly = () => run("hostOnly", async () => onChange(await api.updateRoom(room.code, { hostOnly: !room.hostOnly })));
  const end = async () => {
    if (!(await ask({ title: "End this room now?", body: "Everything shared in it is deleted for everyone, and the code stops working.", ok: "End room", danger: true }))) return;
    run("end", async () => {
      await api.endRoom(room.code);
      onChange(null);
    });
  };

  return (
    <div className='mt-4 flex flex-wrap items-center gap-2 rounded-2xl bg-subtle p-2 pl-3'>
      <span className='caption-3 mr-auto inline-flex items-center gap-1.5 text-ink'>
        <CrownIcon size={14} weight='bold' aria-hidden='true' className='text-brand' />
        You're the host
      </span>
      <label className='caption-1 flex cursor-pointer items-center gap-2 rounded-xl px-2 py-1 text-ink hover:bg-raised'>
        <input type='checkbox' checked={room.hostOnly} disabled={busy !== null} onChange={toggleHostOnly} className='h-4 w-4 accent-brand' />
        Only I can post
      </label>
      <button type='button' onClick={end} disabled={busy !== null} className='btn button-sm text-red-600 hover:bg-red-500/10 dark:text-red-400'>
        <BusyLabel busy={busy === "end"} idle='End room'>Ending</BusyLabel>
      </button>
    </div>
  );
};

const RoomHeader = ({ room, link, onChange }) => {
  const [qr, setQr] = useState(null);
  const [copied, setCopied] = useState(false);

  // Made here in the browser: the link (and a Private room's key) never goes to a QR service.
  useEffect(() => {
    QRCode.toDataURL(link, { margin: 1, width: 240 }).then(setQr);
  }, [link]);

  const copy = async () => {
    await navigator.clipboard.writeText(link);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const isPrivate = room.mode === "private";

  return (
    <section className='mb-6 flex flex-col gap-6 rounded-3xl border border-edge bg-surface p-4 sm:flex-row sm:items-center md:p-6'>
      {/* QR stays white in dark mode so phones can scan it. Inner radius 16 = 24 − 8. */}
      <div className='self-center rounded-3xl bg-white p-2'>
        {qr ? (
          <img src={qr} alt='QR code to join this room' width='160' height='160' className='h-40 w-40 rounded-2xl' />
        ) : (
          <span className='block h-40 w-40 animate-pulse rounded-2xl bg-neutral-200' />
        )}
      </div>
      <div className='min-w-0 flex-1'>
        <span
          className={`caption-4 inline-flex items-center gap-1 rounded-md px-2 py-1 ${
            isPrivate ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300" : "bg-amber-500/15 text-amber-700 dark:text-amber-300"
          }`}
        >
          {isPrivate ? <LockKeyIcon size={12} weight='bold' aria-hidden='true' /> : <UsersIcon size={12} weight='bold' aria-hidden='true' />}
          {isPrivate ? "Private room · encrypted end to end" : "Open room · not encrypted end to end"}
        </span>
        {room.hostOnly && (
          <span className='caption-4 ml-2 inline-flex items-center gap-1 rounded-md bg-brand-soft px-2 py-1 text-brand'>
            <MegaphoneIcon size={12} weight='bold' aria-hidden='true' />
            Host only
          </span>
        )}
        <h1 className='mt-3 font-mono text-4xl font-bold tracking-[0.25em] text-ink'>
          <span className='sr-only'>Room </span>
          {room.code}
        </h1>
        <p className='body-6 mt-2 text-ink-muted'>
          {isPrivate
            ? "Join by scanning the QR code or opening the link. The typed code alone can't open it."
            : "Anyone with the code can join and read what is shared here."}{" "}
          Closes in about {minutesLeft(room.expiresAt)} min if nobody shares anything.
        </p>
        <div className='mt-4 flex flex-wrap gap-2'>
          <button type='button' onClick={copy} className='btn btn-primary button-sm'>
            {copied ? <CheckIcon size={16} weight='bold' aria-hidden='true' /> : <LinkIcon size={16} weight='bold' aria-hidden='true' />}
            {copied ? "Copied" : "Copy link"}
          </button>
          {navigator.share && (
            <button
              type='button'
              onClick={() => navigator.share({ title: "Join my Droplr room", url: link }).catch(() => {})}
              className='btn btn-secondary button-sm'
            >
              <ShareNetworkIcon size={16} weight='bold' aria-hidden='true' />
              Share
            </button>
          )}
        </div>
        {room.host && <HostBar room={room} onChange={onChange} />}
      </div>
    </section>
  );
};

/** F05 `/r/:code`: a room, no location needed. Private rooms read their key from `#k=`. */
export const Room = () => {
  const { code: rawCode } = useParams();
  const code = rawCode.toUpperCase();
  const [info, setInfo] = useState(undefined); // undefined = loading, null = not found
  const [key, setKey] = useState(null);
  const [error, setError] = useState(null);
  const encodedKey = new URLSearchParams(window.location.hash.slice(1)).get("k");

  useEffect(() => {
    setInfo(undefined);
    api
      .getRoom(code)
      .then(setInfo)
      .catch((err) => (err.code === "ROOM_NOT_FOUND" ? setInfo(null) : setError(err.message)));
  }, [code]);

  useEffect(() => {
    if (!encodedKey) return;
    importRoomKey(encodedKey).then(setKey, () => setKey(false));
  }, [encodedKey]);

  // Stable identity, so the zone's polling doesn't restart every time the expiry moves.
  const room = useMemo(() => info && { code: info.code, mode: info.mode, key }, [info?.code, info?.mode, key]); // eslint-disable-line react-hooks/exhaustive-deps
  // Lists and events carry room info without `host`, so merge. null after a room was open = it ended.
  const onRoomInfo = useCallback((fresh) => setInfo((prev) => (fresh === null ? (prev ? "ended" : null) : { ...prev, ...fresh })), []);

  if (error) return <Message title="Couldn't open this room">{error}</Message>;
  if (info === "ended") {
    return <Message title='This room has ended'>Everything shared in it has been deleted. Join another room, or create one.</Message>;
  }
  if (info === undefined) return <p role='status' className='body-6 pb-24 pt-36 text-center text-ink-muted'>Opening room</p>;
  if (info === null) {
    return <Message title='Room not found'>This room doesn't exist or has closed. Rooms close after a while with no activity.</Message>;
  }
  // Audit M4: a link with a key is a private room, whatever the server says. If it reports another
  // mode, refuse rather than post in plaintext (fail closed).
  if (encodedKey && info.mode !== "private") {
    return (
      <Message title="This room can't be opened safely">
        The link is for a private room, but the server says this room isn't encrypted. Nothing was sent. Ask for a new link.
      </Message>
    );
  }
  if (info.mode === "private" && !key) {
    return (
      <Message title='This room is private'>
        {key === false
          ? "This link's key is damaged. Ask for the QR code or link again."
          : "Ask for the QR code or link. The code alone can't open a private room."}
      </Message>
    );
  }

  const link = `${window.location.origin}/r/${code}${info.mode === "private" ? `#k=${encodedKey}` : ""}`;
  return (
    <Zone
      key={code}
      room={room}
      host={Boolean(info.host)}
      hostOnly={info.hostOnly}
      pinnedId={info.pinnedDropId}
      header={<RoomHeader room={info} link={link} onChange={onRoomInfo} />}
      onRoomInfo={onRoomInfo}
    />
  );
};
