import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import QRCode from "qrcode";
import * as api from "../api";
import { importRoomKey } from "../crypto";
import { RoomEntry } from "../components/RoomEntry";
import { Zone } from "./Zone";

const Message = ({ title, children }) => (
  <div className='mx-auto flex min-h-[80vh] w-full max-w-xl items-center px-6 pb-14 pt-28'>
    <div className='glass-panel w-full rounded-2xl p-8 text-center'>
      <h1 className='text-2xl font-bold text-slate-900'>{title}</h1>
      <p className='mt-3 leading-7 text-slate-600'>{children}</p>
      <RoomEntry className='mt-6 text-left' />
      <Link to='/' className='mt-6 inline-block font-semibold text-blue-700 hover:underline'>
        Go back home
      </Link>
    </div>
  </div>
);

const minutesLeft = (expiresAt) => Math.max(0, Math.ceil((expiresAt - Date.now()) / 60000));

const RoomHeader = ({ room, link }) => {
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
    <div className='mb-5 flex flex-col gap-5 rounded-2xl border border-[color:var(--line)] bg-white/85 p-5 shadow-sm md:flex-row md:items-center'>
      {qr && <img src={qr} alt='QR code to join this room' className='h-40 w-40 self-center rounded-xl border' />}
      <div className='min-w-0 flex-1'>
        <span
          className={`rounded-full px-3 py-1 text-xs font-semibold ${
            isPrivate ? "bg-slate-900 text-white" : "bg-amber-100 text-amber-800"
          }`}
        >
          {isPrivate ? "🔒 Private room · end to end encrypted" : "Open room · not end to end encrypted"}
        </span>
        <p className='mt-3 font-mono text-4xl font-bold tracking-[0.25em] text-slate-950'>{room.code}</p>
        <p className='mt-2 text-sm text-slate-600'>
          {isPrivate
            ? "Join by scanning the QR code or opening the link. The typed code alone can't open it."
            : "Anyone with the code can join and read what's shared here."}{" "}
          Closes in about {minutesLeft(room.expiresAt)} min if no one shares anything.
        </p>
        <div className='mt-4 flex flex-wrap gap-2'>
          <button onClick={copy} className='rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700'>
            {copied ? "Copied!" : "Copy link"}
          </button>
          {navigator.share && (
            <button
              onClick={() => navigator.share({ title: "Join my Droplr room", url: link }).catch(() => {})}
              className='rounded-xl bg-slate-100 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-200'
            >
              Share
            </button>
          )}
        </div>
      </div>
    </div>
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
  const onRoomInfo = useCallback((fresh) => setInfo(fresh), []);

  if (error) return <Message title="Couldn't open this room">{error}</Message>;
  if (info === undefined) return <p role='status' className='body-6 pb-24 pt-36 text-center text-ink-muted'>Opening room</p>;
  if (info === null) {
    return <Message title='Room not found'>This room doesn't exist or has closed. Rooms close after a while with no activity.</Message>;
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
  return <Zone key={code} room={room} header={<RoomHeader room={info} link={link} />} onRoomInfo={onRoomInfo} />;
};
