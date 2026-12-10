import { useState } from "react";
import { useNavigate } from "react-router-dom";
import * as api from "../api";
import { newRoomKey } from "../crypto";

/** F05 AC-7: join with a code, or create a room. No location needed. */
export const RoomEntry = ({ className = "" }) => {
  const navigate = useNavigate();
  const [code, setCode] = useState("");
  const [creating, setCreating] = useState(null);
  const [error, setError] = useState(null);

  const cleanCode = code.toUpperCase().replace(/[^0-9A-Z]/g, "");

  const join = (event) => {
    event.preventDefault();
    if (cleanCode.length === 6) navigate(`/r/${cleanCode}`);
  };

  const create = async (mode) => {
    setCreating(mode);
    setError(null);
    try {
      const room = await api.createRoom(mode);
      // Private: the key exists only in this link's fragment, which is never sent to a server.
      navigate(mode === "private" ? `/r/${room.code}#k=${newRoomKey()}` : `/r/${room.code}`);
    } catch (err) {
      setError(err.message || "Couldn't create a room");
      setCreating(null);
    }
  };

  return (
    <div className={`rounded-2xl border border-[color:var(--line)] bg-white p-4 shadow-sm ${className}`}>
      <p className='text-sm font-bold text-slate-900'>No location? Use a room.</p>
      <form onSubmit={join} className='mt-3 flex gap-2'>
        <input
          value={code}
          onChange={(e) => setCode(e.target.value)}
          placeholder='Room code'
          aria-label='Room code'
          maxLength={8}
          autoCapitalize='characters'
          autoComplete='off'
          spellCheck='false'
          className='w-full rounded-xl border border-[color:var(--line)] px-4 py-3 font-mono uppercase tracking-[0.2em] outline-none focus:ring-2 focus:ring-blue-400'
        />
        <button
          type='submit'
          disabled={cleanCode.length !== 6}
          className='shrink-0 rounded-xl bg-slate-900 px-4 py-3 text-sm font-bold text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:bg-slate-300'
        >
          Join
        </button>
      </form>
      <div className='mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm'>
        <button
          onClick={() => create("private")}
          disabled={creating !== null}
          className='font-bold text-blue-700 hover:underline disabled:text-slate-400'
        >
          {creating === "private" ? "Creating..." : "Create a private room"}
        </button>
        <span className='text-slate-400'>·</span>
        <button
          onClick={() => create("open")}
          disabled={creating !== null}
          className='text-slate-600 hover:underline disabled:text-slate-400'
        >
          {creating === "open" ? "Creating..." : "Open room (join by typed code)"}
        </button>
      </div>
      {error && <p className='mt-2 text-sm text-red-600'>{error}</p>}
    </div>
  );
};
