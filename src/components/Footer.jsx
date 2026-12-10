import { Link } from "react-router-dom";
import { ArrowRightIcon, GithubLogoIcon, LockKeyIcon, TimerIcon } from "@phosphor-icons/react";

const COLUMNS = [
  {
    title: "Product",
    links: [
      { to: "/zone", label: "Share nearby" },
      { to: "/#receive", label: "Receive link" },
      { to: "/#how", label: "Rooms and QR codes" },
    ],
  },
  {
    title: "Learn",
    links: [
      { to: "/#how", label: "How it works" },
      { to: "/#use-cases", label: "Use cases" },
      { to: "/#faq", label: "FAQ" },
    ],
  },
  {
    title: "Trust",
    links: [
      { to: "/privacy", label: "Privacy" },
      { to: "/#privacy", label: "What we keep" },
      { to: "/support", label: "Support Droplr" },
    ],
  },
];

export const Footer = () => (
  <footer className='relative isolate overflow-hidden border-t border-edge bg-subtle'>
    <div className='mx-auto max-w-6xl px-6 pt-16'>
      <div className='grid gap-12 lg:grid-cols-[1.3fr_2fr]'>
        <div className='max-w-sm'>
          <Link to='/' className='inline-flex items-center gap-3' aria-label='Droplr home'>
            <img src='/logo-96.png' alt='' width='40' height='40' className='h-10 w-10 rounded-xl bg-white object-contain' />
            <span className='heading-6 text-ink'>droplr</span>
          </Link>
          <p className='body-5 mt-4 text-ink-muted'>
            Hand a file to anyone nearby, or anywhere with a link. No app, no account, and it's gone 20 minutes later.
          </p>
          <ul className='caption-2 mt-6 grid gap-2 text-ink-muted'>
            <li className='flex items-center gap-2'>
              <LockKeyIcon size={16} weight='bold' aria-hidden='true' className='text-brand' />
              Private drops are encrypted on your device
            </li>
            <li className='flex items-center gap-2'>
              <TimerIcon size={16} weight='bold' aria-hidden='true' className='text-brand' />
              Everything is deleted after 20 minutes
            </li>
          </ul>
          <Link to='/zone' className='btn btn-primary button-md mt-8'>
            Start sharing
            <ArrowRightIcon size={18} weight='bold' aria-hidden='true' />
          </Link>
        </div>

        <nav aria-label='Footer' className='grid grid-cols-2 gap-8 sm:grid-cols-3'>
          {COLUMNS.map((column) => (
            <div key={column.title}>
              <h2 className='caption-3 uppercase tracking-widest text-ink'>{column.title}</h2>
              <ul className='mt-4 grid gap-3'>
                {column.links.map((link) => (
                  <li key={link.label}>
                    <Link to={link.to} className='body-6 text-ink-muted transition-colors hover:text-ink'>
                      {link.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </nav>
      </div>

      <div className='caption-2 mt-16 flex flex-col gap-3 border-t border-edge py-6 text-ink-muted sm:flex-row sm:items-center sm:justify-between'>
        <p>© {new Date().getFullYear()} Droplr. Made for sharing, built to forget.</p>
        <a href='https://github.com/AboubakarArisar' className='inline-flex items-center gap-2 transition-colors hover:text-ink'>
          <GithubLogoIcon size={16} weight='bold' aria-hidden='true' />
          Built by Abou Bakar
        </a>
      </div>
    </div>

    {/* Oversized wordmark, cut off at the bottom: decoration only. */}
    <p
      aria-hidden='true'
      className='pointer-events-none -mb-[0.28em] select-none text-center text-[22vw] font-extrabold leading-none tracking-[-0.06em] text-ink/[0.04] lg:text-[17rem]'
    >
      droplr
    </p>
  </footer>
);
