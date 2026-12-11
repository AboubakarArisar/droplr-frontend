import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { TrayArrowDownIcon } from "@phosphor-icons/react";
import * as api from "../api";
import { exportPublicKey, newInboxKeys, newRoomKey } from "../crypto";
import { saveInboxKey } from "../keystore";
import { BusyLabel } from "./Spinner";


export const ReceiveLinkButton = ({ className = "", compact = false }) => {
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  const create = async () => {
    setBusy(true);
    setError(null);
    try {
      const keys = await newInboxKeys();
      const room = await api.createRoom("inbox");
      // Audit M2: non-exportable, in IndexedDB, deleted once the link expires.
      await saveInboxKey(room.code, { privateKey: keys.privateKey, pub: await exportPublicKey(keys.publicKey), expiresAt: room.expiresAt });
      navigate(`/inbox/${room.code}`);
    } catch (err) {
      setError(err.code === "NETWORK" ? err.message : `Couldn't make a link. ${err.message || "Try again in a moment."}`);
      setBusy(false);
    }
  };

  const errorLine = error && (
    <p role='alert' className='caption-2 mt-2 text-red-600 dark:text-red-400'>
      {error}
    </p>
  );

  // One row for the share screen: what it is on the left, the button on the right.
  if (compact) {
    return (
      <div className={className}>
        <div className='flex items-center gap-3'>
          <span className='flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-soft text-brand'>
            <TrayArrowDownIcon size={20} weight='bold' aria-hidden='true' />
          </span>
          <div className='min-w-0 flex-1'>
            <p className='title-5 text-ink'>Receive from anywhere</p>
            <p className='caption-5 text-ink-muted'>A private link only you can open.</p>
          </div>
          <button type='button' onClick={create} disabled={busy} className='btn btn-secondary button-sm shrink-0'>
            <BusyLabel busy={busy} idle='Get link'>Making</BusyLabel>
          </button>
        </div>
        {errorLine}
      </div>
    );
  }

  return (
    <div className={className}>
      <button type='button' onClick={create} disabled={busy} className='btn btn-secondary button-md w-full'>
        <BusyLabel busy={busy} idle={<><TrayArrowDownIcon size={18} weight='bold' aria-hidden='true' />Get a receive link</>}>
          Making link
        </BusyLabel>
      </button>
      <p className='caption-5 mt-2 text-center text-ink-muted'>Anyone, anywhere, can send you files with it. Only you can open them.</p>
      {errorLine}
    </div>
  );
};

/**
 * Join a room by code (F05). `create` also offers new rooms; `autoFocus` for inline reveals.
 * `onJoin` runs just before leaving and `search` is added to the room URL (F09 shared items).
 */
export const RoomEntry = ({ create = true, autoFocus = false, className = "", onJoin, search = "" }) => {
  const navigate = useNavigate();
  const [code, setCode] = useState("");
  const [creating, setCreating] = useState(null);
  const [hostOnly, setHostOnly] = useState(false); // F08 AC-2
  const [error, setError] = useState(null);

  const cleanCode = code.toUpperCase().replace(/[^0-9A-Z]/g, "");

  const join = (event) => {
    event.preventDefault();
    if (cleanCode.length !== 6) {
      setError("Room codes have 6 characters, like K7QX2M.");
      return;
    }
    onJoin?.();
    navigate(`/r/${cleanCode}${search}`);
  };

  const createRoom = async (mode) => {
    setCreating(mode);
    setError(null);
    try {
      const room = await api.createRoom(mode, hostOnly);
      // Private: the key exists only in this link's fragment, which is never sent to a server.
      onJoin?.();
      navigate(mode === "private" ? `/r/${room.code}${search}#k=${newRoomKey()}` : `/r/${room.code}${search}`);
    } catch (err) {
      setError(err.code === "NETWORK" ? err.message : `Couldn't create a room. ${err.message || "Try again in a moment."}`);
      setCreating(null);
    }
  };

  return (
    <div className={className}>
      <form onSubmit={join} noValidate className='flex gap-2'>
        <label htmlFor='room-code' className='sr-only'>
          Room code
        </label>
        <input
          id='room-code'
          value={code}
          onChange={(e) => {
            setCode(e.target.value);
            setError(null);
          }}
          placeholder='Room code'
          maxLength={8}
          autoFocus={autoFocus}
          autoCapitalize='characters'
          autoComplete='off'
          spellCheck='false'
          aria-invalid={Boolean(error)}
          aria-describedby={error ? "room-code-error" : undefined}
          className='body-3 w-full min-w-0 rounded-xl border border-edge bg-surface px-3 py-2 font-mono uppercase tracking-widest text-ink outline-none transition duration-300 ease-brand placeholder:normal-case placeholder:tracking-normal placeholder:text-ink-muted focus:border-brand focus:ring-2 focus:ring-brand/30'
        />
        <button type='submit' className='btn btn-secondary button-md shrink-0'>
          Join
        </button>
      </form>
      {error && (
        <p id='room-code-error' role='alert' className='caption-2 mt-2 text-red-600 dark:text-red-400'>
          {error}
        </p>
      )}
      {create && (
        <div className='caption-1 mt-3 flex flex-wrap items-center gap-x-3 gap-y-1'>
          <button
            type='button'
            onClick={() => createRoom("private")}
            disabled={creating !== null}
            className='rounded text-brand hover:underline focus-visible:outline-2 focus-visible:outline-brand disabled:opacity-50'
          >
            <BusyLabel busy={creating === "private"} idle="Create a private room">Creating room</BusyLabel>
          </button>
          <span aria-hidden='true' className='text-ink-muted'>·</span>
          <button
            type='button'
            onClick={() => createRoom("open")}
            disabled={creating !== null}
            className='rounded text-ink-muted hover:text-ink hover:underline focus-visible:outline-2 focus-visible:outline-brand disabled:opacity-50'
          >
            <BusyLabel busy={creating === "open"} idle="Open room (join by typed code)">Creating room</BusyLabel>
          </button>
          <label className='flex w-full cursor-pointer items-center gap-2 text-ink-muted'>
            <input type='checkbox' role='switch' checked={hostOnly} onChange={(e) => setHostOnly(e.target.checked)} className='switch' />
            Only I can post in the new room
          </label>
        </div>
      )}
    </div>
  );
};
