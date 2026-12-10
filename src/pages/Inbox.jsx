import { useCallback, useEffect, useMemo, useState } from "react";
import { useParams } from "react-router-dom";
import QRCode from "qrcode";
import { CheckIcon, LinkIcon, LockKeyIcon, ShareNetworkIcon, TrayArrowDownIcon } from "@phosphor-icons/react";
import toast from "react-hot-toast";
import * as api from "../api";
import { importPrivateKey, importPublicKey } from "../crypto";
import { BusyLabel } from "../components/Spinner";
import { Message } from "./Room";
import { Zone } from "./Zone";

const { inboxKeysKey } = api;

const readKeys = (code) => {
  try {
    return JSON.parse(localStorage.getItem(inboxKeysKey(code)));
  } catch {
    return null;
  }
};

const forgetKeys = (code) => {
  try {
    localStorage.removeItem(inboxKeysKey(code));
  } catch {
    // nothing to clean up
  }
};

const hoursLeft = (expiresAt) => Math.max(1, Math.round((expiresAt - Date.now()) / 3_600_000));

/** Room info for a code: undefined while loading, null if gone, "error: …" on failure. */
const useInboxInfo = (code) => {
  const [info, setInfo] = useState(undefined);
  useEffect(() => {
    api
      .getRoom(code)
      .then((room) => setInfo(room.mode === "inbox" ? room : null))
      .catch((err) => setInfo(err.code === "ROOM_NOT_FOUND" ? null : `error: ${err.message}`));
  }, [code]);
  return [info, setInfo];
};

const closeInbox = async (code) => {
  if (!window.confirm("Close this receive link? Everything in it is deleted, and the link stops working.")) return false;
  try {
    await api.endRoom(code);
    forgetKeys(code);
    return true;
  } catch (err) {
    toast.error(err.message || "Couldn't close it");
    return false;
  }
};

const InboxHeader = ({ info, pub, onClosed }) => {
  const [name, setName] = useState("");
  const [qr, setQr] = useState(null);
  const [copied, setCopied] = useState(false);
  const [closing, setClosing] = useState(false);
  // F12 AC-2: key and name sit in the fragment, which browsers never send to a server.
  const link = `${window.location.origin}/in/${info.code}#pk=${pub}${name.trim() ? `&n=${encodeURIComponent(name.trim())}` : ""}`;

  useEffect(() => {
    QRCode.toDataURL(link, { margin: 1, width: 240 }).then(setQr);
  }, [link]);

  const copy = async () => {
    await navigator.clipboard.writeText(link);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const close = async () => {
    setClosing(true);
    if (await closeInbox(info.code)) onClosed();
    else setClosing(false);
  };

  return (
    <section className='mb-6 flex flex-col gap-6 rounded-3xl border border-edge bg-surface p-4 sm:flex-row sm:items-center md:p-6'>
      <div className='self-center rounded-3xl bg-white p-2'>
        {qr ? (
          <img src={qr} alt='QR code of your receive link' width='160' height='160' className='h-40 w-40 rounded-2xl' />
        ) : (
          <span className='block h-40 w-40 animate-pulse rounded-2xl bg-neutral-200' />
        )}
      </div>
      <div className='min-w-0 flex-1'>
        <span className='caption-4 inline-flex items-center gap-1 rounded-md bg-emerald-500/15 px-2 py-1 text-emerald-700 dark:text-emerald-300'>
          <LockKeyIcon size={12} weight='bold' aria-hidden='true' />
          Receive link · encrypted end to end
        </span>
        <h1 className='heading-5 mt-3 text-ink'>Your receive link</h1>
        <p className='body-6 mt-2 text-ink-muted'>
          Anyone with it can send you files and notes from anywhere. Only this device can open them. Each item is deleted 20 minutes after it
          arrives, so keep this page open. The link works for about {hoursLeft(info.expiresAt)} more hours.
        </p>
        <label htmlFor='inbox-name' className='caption-3 mt-4 block text-ink'>
          Your name on the send page (optional)
        </label>
        <input
          id='inbox-name'
          value={name}
          onChange={(e) => setName(e.target.value.slice(0, 40))}
          placeholder='Sara'
          className='body-6 mt-1 w-full max-w-xs rounded-xl border border-edge bg-surface px-3 py-2 text-ink outline-none focus:border-brand focus:ring-2 focus:ring-brand/30'
        />
        <div className='mt-4 flex flex-wrap gap-2'>
          <button type='button' onClick={copy} className='btn btn-primary button-sm'>
            {copied ? <CheckIcon size={16} weight='bold' aria-hidden='true' /> : <LinkIcon size={16} weight='bold' aria-hidden='true' />}
            {copied ? "Copied" : "Copy link"}
          </button>
          {navigator.share && (
            <button
              type='button'
              onClick={() => navigator.share({ title: "Send me files on Droplr", url: link }).catch(() => {})}
              className='btn btn-secondary button-sm'
            >
              <ShareNetworkIcon size={16} weight='bold' aria-hidden='true' />
              Share
            </button>
          )}
          <button type='button' onClick={close} disabled={closing} className='btn button-sm text-red-600 hover:bg-red-500/10 dark:text-red-400'>
            <BusyLabel busy={closing} idle='Close inbox'>Closing</BusyLabel>
          </button>
        </div>
      </div>
    </section>
  );
};

/** F12 `/inbox/:code`: the receiver's page. */
export const Inbox = () => {
  const code = useParams().code.toUpperCase();
  const [info, setInfo] = useInboxInfo(code);
  const [keys] = useState(() => readKeys(code));
  const [privateKey, setPrivateKey] = useState(null); // null loading, false unusable
  const [closingLost, setClosingLost] = useState(false);

  useEffect(() => {
    if (keys?.priv) importPrivateKey(keys.priv).then(setPrivateKey, () => setPrivateKey(false));
  }, [keys]);

  const room = useMemo(() => ({ code, mode: "inbox", privateKey }), [code, privateKey]);
  const onRoomInfo = useCallback((fresh) => setInfo((prev) => (fresh === null ? "closed" : { ...prev, ...fresh })), [setInfo]);

  if (typeof info === "string" && info.startsWith("error: ")) return <Message title="Couldn't open this inbox">{info.slice(7)}</Message>;
  if (info === "closed") return <Message title='Inbox closed'>Everything sent to it has been deleted, and its link no longer works.</Message>;
  if (info === null) return <Message title='This receive link has expired'>Make a new one from the home page or the share screen.</Message>;
  if (info === undefined || (keys?.priv && privateKey === null)) {
    return <p role='status' className='body-6 pb-24 pt-36 text-center text-ink-muted'>Opening inbox</p>;
  }
  // F12 AC-8: without the private key nothing here can be read.
  if (!keys?.priv || privateKey === false || !info.host) {
    return (
      <div className='mx-auto flex min-h-[80vh] w-full max-w-xl items-center px-6 pb-14 pt-28'>
        <div className='w-full rounded-3xl border border-edge bg-surface p-6 text-center md:p-10'>
          <h1 className='heading-5 text-ink'>This device can't open this inbox</h1>
          <p className='body-6 mt-3 text-ink-muted'>
            Its key only exists in the browser that made the link. Open it there, or make a new link.
          </p>
          {info.host && (
            <button
              type='button'
              disabled={closingLost}
              onClick={async () => {
                setClosingLost(true);
                if (await closeInbox(code)) setInfo("closed");
                else setClosingLost(false);
              }}
              className='btn btn-secondary button-md mt-6'
            >
              <BusyLabel busy={closingLost} idle='Close this inbox'>Closing</BusyLabel>
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <Zone
      key={code}
      room={room}
      host
      header={<InboxHeader info={info} pub={keys.pub} onClosed={() => setInfo("closed")} />}
      onRoomInfo={onRoomInfo}
    />
  );
};

/** F12 `/in/:code#pk=…&n=…`: anyone sends sealed items here. */
export const SendTo = () => {
  const code = useParams().code.toUpperCase();
  const [info] = useInboxInfo(code);
  const fragment = new URLSearchParams(window.location.hash.slice(1));
  const encodedKey = fragment.get("pk");
  const name = (fragment.get("n") || "").slice(0, 40);
  const [publicKey, setPublicKey] = useState(null);

  useEffect(() => {
    if (encodedKey) importPublicKey(encodedKey).then(setPublicKey, () => setPublicKey(false));
  }, [encodedKey]);

  const room = useMemo(() => ({ code, mode: "inbox", publicKey }), [code, publicKey]);

  if (typeof info === "string") return <Message title="Couldn't open this link">{info.slice(7)}</Message>;
  if (info === null) return <Message title='This receive link has expired'>Ask the person for a new one.</Message>;
  if (!encodedKey || publicKey === false) {
    return <Message title='This link is incomplete'>Part of it is missing or damaged. Ask the person to send it again.</Message>;
  }
  if (info === undefined || !publicKey) return <p role='status' className='body-6 pb-24 pt-36 text-center text-ink-muted'>Opening</p>;

  return (
    <Zone
      key={code}
      room={room}
      header={
        <section className='mb-6 text-center'>
          <span className='mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-soft text-brand'>
            <TrayArrowDownIcon size={24} weight='bold' aria-hidden='true' />
          </span>
          <h1 className='heading-4 mt-4 text-ink'>{name ? <>Send files to <span className='normal-case'>{name}</span></> : "Send files privately"}</h1>
          <p className='body-6 mx-auto mt-3 max-w-md text-ink-muted'>
            Encrypted on this device so only the receiver can open it, not even Droplr. Each item is deleted 20 minutes after it arrives. No
            account needed.
          </p>
        </section>
      }
    />
  );
};
