import { useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRightIcon, DownloadSimpleIcon, FileTextIcon, MapPinIcon } from "@phosphor-icons/react";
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

const Phone = ({ label, children }) => (
  <div className='w-40 shrink-0 rounded-3xl border border-edge bg-surface p-2 shadow-sm sm:w-56'>
    {/* inner radius = 24 − 8 (skill B3) */}
    <div className='rounded-2xl bg-subtle p-3'>
      <p className='caption-4 flex items-center gap-1 text-ink-muted'>
        <MapPinIcon size={12} weight='bold' aria-hidden='true' />
        {label}
      </p>
      <div className='mt-3 flex h-28 flex-col justify-end sm:h-36'>{children}</div>
    </div>
  </div>
);

const FileCard = ({ className = "", action }) => (
  <div className={`flex items-center gap-2 rounded-xl border border-edge bg-surface p-2 ${className}`}>
    <span className='flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-brand-soft text-brand'>
      <FileTextIcon size={16} weight='bold' aria-hidden='true' />
    </span>
    <span className='min-w-0 flex-1'>
      <span className='caption-3 block truncate text-ink'>Lecture 7 slides.pdf</span>
      <span className='caption-5 block text-ink-muted'>2.4 MB</span>
    </span>
    {action}
  </div>
);

/** F06 AC-3: a CSS illustration instead of a video. Decorative, so hidden from screen readers. */
const DropIllustration = () => (
  <div aria-hidden='true' className='relative mx-auto flex max-w-xl items-center justify-center gap-6 sm:gap-16'>
    <Phone label='You'>
      <FileCard />
      <span className='btn btn-primary button-xsm mt-2 w-full py-1.5'>Drop</span>
    </Phone>

    <div
      className='animate-drop-travel absolute left-1/2 top-1/2 w-36 -translate-x-full sm:w-48'
      style={{ "--travel-x": "calc(100% + 1.5rem)", "--travel-y": "0px" }}
    >
      <FileCard className='shadow-sm' />
    </div>

    <Phone label='120 m away'>
      <p className='caption-3 mb-2 text-ink-muted'>Nearby shares</p>
      <FileCard
        className='animate-drop-arrive'
        action={<DownloadSimpleIcon size={16} weight='bold' className='shrink-0 text-brand' />}
      />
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
