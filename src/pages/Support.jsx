import { useRef, useState } from "react";
import { ArrowSquareOutIcon, CheckIcon, CopyIcon, HeartIcon } from "@phosphor-icons/react";

// F13 AC-6: every payment detail lives here. Leave a field empty to hide it.
const SUPPORT = {
  patreon: "https://www.patreon.com/aboubakarisar/membership",
  bank: { title: "Abou Bakar", name: "JazzCash", iban: "", account: "03190839428" },
};

// F13 AC-2: only a real Patreon address is ever linked.
const patreonUrl = /^https:\/\/(www\.)?patreon\.com\/(c\/)?[\w.-]+(\/membership)?\/?$/.test(SUPPORT.patreon) ? SUPPORT.patreon : "";
const bank = SUPPORT.bank;
const hasBank = Boolean(bank.iban || bank.account);

const CopyRow = ({ label, value }) => {
  const [copied, setCopied] = useState(false);
  const text = useRef(null);
  if (!value) return null;
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value.replace(/\s+/g, ""));
    } catch {
      // Clipboard refused (old browser, in-app webview): select the number so it can be copied by hand.
      getSelection().selectAllChildren(text.current);
      if (!document.execCommand("copy")) return;
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };
  return (
    <div className='flex items-center justify-between gap-3 rounded-xl border border-edge px-4 py-3'>
      <div className='min-w-0'>
        <p className='caption-2 text-ink-muted'>{label}</p>
        <p ref={text} className='body-5 break-all font-mono text-ink'>{value}</p>
      </div>
      <button type='button' onClick={copy} className='btn btn-secondary button-sm shrink-0' aria-label={`Copy ${label}`}>
        {copied ? <CheckIcon size={16} weight='bold' aria-hidden='true' /> : <CopyIcon size={16} weight='bold' aria-hidden='true' />}
        <span aria-live='polite'>{copied ? "Copied" : "Copy"}</span>
      </button>
    </div>
  );
};

const Support = () => (
  <article className='mx-auto max-w-[680px] px-6 pb-24 pt-32'>
    <p className='caption-3 uppercase tracking-widest text-brand'>Support</p>
    <h1 className='heading-3 mt-3 text-ink'>Keep Droplr free</h1>
    <p className='body-3 mt-4 text-ink-muted'>
      Droplr has no ads, no accounts and no tracking, and it never will. If it saved you a cable or an email, you can
      help pay for the servers.
    </p>

    {!patreonUrl && !hasBank && <p className='body-5 mt-12 text-ink-muted'>Support options are coming soon.</p>}

    {patreonUrl && (
      <section className='mt-12 rounded-2xl border border-edge bg-subtle p-6'>
        <h2 className='heading-6 flex items-center gap-2 text-ink'>
          <HeartIcon size={20} weight='bold' aria-hidden='true' className='text-brand' />
          From anywhere
        </h2>
        <p className='body-6 mt-2 text-ink-muted'>Pay by card on Patreon, from $3 a month. Cancel anytime.</p>
        <a href={patreonUrl} target='_blank' rel='noopener noreferrer' className='btn btn-primary button-md mt-5'>
          Support on Patreon
          <ArrowSquareOutIcon size={18} weight='bold' aria-hidden='true' />
        </a>
      </section>
    )}

    {hasBank && (
      <section className='mt-6 rounded-2xl border border-edge bg-subtle p-6'>
        <h2 className='heading-6 flex items-center gap-3 text-ink'>
          <span className='grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-white p-1.5'>
            <img src='/jazzcash.svg' alt='' width='32' height='25' className='h-auto w-full' />
          </span>
          Send with JazzCash
        </h2>
        <p className='body-6 mt-3 text-ink-muted'>
          From the JazzCash app, or from any bank app to a JazzCash account.
          {bank.title && <> Account title: <span className='text-ink'>{bank.title}</span>.</>}
        </p>
        <div className='mt-5 grid gap-3'>
          <CopyRow label='IBAN' value={bank.iban} />
          <CopyRow label='JazzCash number' value={bank.account} />
        </div>
      </section>
    )}

    <p className='caption-2 mt-10 text-ink-muted'>Thank you. Every bit goes into keeping it running.</p>
  </article>
);

export default Support;
