import { useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRightIcon, BellSimpleIcon, CheckIcon, DownloadSimpleIcon, FileTextIcon, MapPinIcon, TimerIcon } from "@phosphor-icons/react";
import { ReceiveLinkButton, RoomEntry } from "../RoomEntry";
import { PixelTrail } from "./PixelTrail";

/** The one primary action (skill A4), reused unchanged by the final CTA. */
export const PrimaryActions = () => {
  const [showCode, setShowCode] = useState(false);
  return (
    <div className='flex flex-col items-center gap-4'>
      <Link to='/zone' className='btn btn-primary button-md px-5 py-3'>
        Start sharing nearby
        <ArrowRightIcon size={18} weight='bold' aria-hidden='true' />
      </Link>
      {showCode ? (
        <RoomEntry create={false} autoFocus className='w-full max-w-xs' />
      ) : (
        <button
          type='button'
          onClick={() => setShowCode(true)}
          aria-expanded='false'
          className='caption-1 rounded text-ink-muted underline-offset-4 hover:text-ink hover:underline focus-visible:outline-2 focus-visible:outline-brand'
        >
          Have a room code?
        </button>
      )}
      <ReceiveLinkButton className='w-full max-w-xs' />
    </div>
  );
};

const Phone = ({ label, children, waves = false }) => (
  <div className='relative w-[8.5rem] shrink-0 sm:w-56'>
    {/* Broadcast waves leave the sender's phone when it drops. */}
    {waves &&
      [0, 1].map((i) => (
        <span
          key={i}
          className='drop-wave pointer-events-none absolute inset-0 -z-10 rounded-3xl border-2 border-brand'
          style={{ animationDelay: `${i * 0.25}s` }}
        />
      ))}
    <div className='rounded-3xl border border-edge bg-surface p-2 shadow-sm'>
      {/* inner radius = 24 − 8 (skill B3) */}
      <div className='rounded-2xl bg-subtle p-3'>
        <p className='caption-4 flex items-center gap-1 text-ink-muted'>
          <MapPinIcon size={12} weight='bold' aria-hidden='true' />
          {label}
        </p>
        <div className='mt-3 flex h-32 flex-col justify-end sm:h-40'>{children}</div>
      </div>
    </div>
  </div>
);

const FileCard = ({ className = "", action }) => (
  <div className={`flex items-center gap-2 rounded-xl border border-edge bg-surface p-2 ${className}`}>
    <span className='hidden h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-brand-soft text-brand sm:flex'>
      <FileTextIcon size={16} weight='bold' aria-hidden='true' />
    </span>
    <span className='min-w-0 flex-1'>
      <span className='caption-3 block truncate text-ink'>Lecture 7 slides.pdf</span>
      <span className='caption-5 block text-ink-muted'>2.4 MB</span>
    </span>
    {action}
  </div>
);

/** The arc between the phones: a locked file flies along it while the dashes flow. */
const AirPath = () => (
  <div className='relative aspect-square w-10 shrink-0 sm:w-40'>
    <svg viewBox='0 0 160 160' className='absolute inset-0 h-full w-full overflow-visible'>
      <path id='drop-arc' d='M0 110 Q80 20 160 110' fill='none' className='drop-dash stroke-brand' strokeWidth='2' strokeLinecap='round' />
      <g className='drop-packet'>
        <circle r='14' className='fill-brand' opacity='0.25' />
        <circle r='8' className='fill-brand' />
        <rect x='-3.5' y='-1' width='7' height='5.5' rx='1' fill='white' />
        <path d='M-2 -1 V-2.5 a2 2 0 0 1 4 0 V-1' fill='none' stroke='white' strokeWidth='1.3' />
        <animateMotion dur='5s' repeatCount='indefinite' calcMode='linear' keyPoints='0;0;1;1' keyTimes='0;0.18;0.52;1'>
          <mpath href='#drop-arc' />
        </animateMotion>
      </g>
    </svg>
    <span className='caption-5 absolute left-1/2 top-[22%] z-10 -translate-x-1/2 -translate-y-1/2 whitespace-nowrap rounded-full border border-edge bg-surface px-2 py-0.5 text-ink-muted'>
      120 m
    </span>
  </div>
);

/** F06 AC-3: a CSS illustration instead of a video. Decorative, so hidden from screen readers. 5 s loop. */
const DropIllustration = () => (
  <div aria-hidden='true' className='mx-auto flex max-w-2xl items-center justify-center'>
    <Phone label='You' waves>
      <FileCard className='drop-sent' />
      <span className='drop-press btn btn-primary button-xsm relative mt-2 w-full py-1.5'>
        <span className='drop-label-drop'>Drop</span>
        <span className='drop-label-sent absolute inset-0 flex items-center justify-center gap-1'>
          <CheckIcon size={14} weight='bold' />
          Sent
        </span>
      </span>
    </Phone>

    <AirPath />

    <Phone label='120 m away'>
      <div className='drop-toast caption-4 mb-auto flex items-center gap-1.5 rounded-lg bg-brand px-2 py-1.5 text-white'>
        <BellSimpleIcon size={12} weight='fill' />
        New drop<span className='hidden sm:inline'> nearby</span>
      </div>
      <div className='animate-drop-arrive'>
        <FileCard action={<DownloadSimpleIcon size={16} weight='bold' className='shrink-0 text-brand' />} />
        <div className='mt-2 flex items-center gap-2'>
          <span className='h-1 flex-1 overflow-hidden rounded-full bg-edge'>
            <span className='drop-timer block h-full origin-left rounded-full bg-brand' />
          </span>
          <span className='caption-5 flex items-center gap-1 text-ink-muted'>
            <TimerIcon size={11} weight='bold' />
            20:00
          </span>
        </div>
      </div>
    </Phone>
  </div>
);

export const Hero = () => (
  <section className='relative isolate px-6 pb-16 pt-32 md:pb-24 md:pt-40'>
    <div aria-hidden='true' className='hero-backdrop pointer-events-none absolute inset-x-0 top-0 -z-10 h-[820px]' />
    {/* Dark theme only: drifting pixel paths behind the headline. */}
    <img
      src='/img/hero-bg.webp'
      alt=''
      width='1600'
      height='800'
      fetchPriority='high'
      className='hero-art pointer-events-none absolute inset-x-0 top-0 -z-10 hidden h-[760px] w-full object-cover dark:block'
    />
    <PixelTrail />
    <div className='mx-auto flex max-w-[960px] flex-col items-center text-center'>
      <h1 className='heading-3 hero-gradient md:heading-1 pb-1'>
        Share files with people around you <br className='hidden md:block' />
        without apps or accounts
      </h1>
      <p className='body-3 mt-6 max-w-[680px] text-ink-muted md:title-2 md:font-normal'>
        Drop a file or a note and everyone within a few hundred meters gets it instantly. Or open a
        room and share its QR code. Everything is deleted after 20 minutes.
      </p>
      <div className='mt-8 w-full'>
        <PrimaryActions />
      </div>
      <p className='caption-2 mt-8 text-balance text-ink-muted'>{["No signup", "Any phone or laptop", "Deleted after 20 minutes"].map((item) => item.replaceAll(" ", " ")).join(" · ")}</p>
    </div>
    <div className='mt-16'>
      <DropIllustration />
    </div>
  </section>
);
