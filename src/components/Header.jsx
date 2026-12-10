import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { ThemeToggle } from "./ThemeToggle";
import { DownloadSimpleIcon, HeartIcon } from "@phosphor-icons/react";
import { useInstall } from "../install";

const LINKS = [
  { to: "/#how", label: "How it works" },
  { to: "/#use-cases", label: "Use cases" },
  { to: "/#receive", label: "Receive" },
  { to: "/#faq", label: "FAQ" },
  { to: "/privacy", label: "Privacy" },
];

/** Hamburger lines that turn into an X (skill B7: the toggle animates, it doesn't swap). */
const MenuGlyph = ({ open }) => (
  <span aria-hidden='true' className='relative block h-4 w-5'>
    <span
      className={`absolute left-0 top-1 h-0.5 w-5 rounded-full bg-current transition-transform duration-500 ease-brand ${
        open ? "translate-y-1.5 rotate-45" : ""
      }`}
    />
    <span
      className={`absolute bottom-1 left-0 h-0.5 w-5 rounded-full bg-current transition-transform duration-500 ease-brand ${
        open ? "-translate-y-1.5 -rotate-45" : ""
      }`}
    />
  </span>
);

/** Shown only when the browser offers to install Droplr (Chrome, Edge, Samsung Internet). */
const InstallButton = () => {
  const install = useInstall();
  if (!install) return null;
  return (
    <button type='button' onClick={install} aria-label='Install Droplr as an app' className='btn button-sm px-2.5 text-ink hover:bg-raised'>
      <DownloadSimpleIcon size={18} weight='bold' aria-hidden='true' />
      <span className='hidden sm:inline'>Install</span>
    </button>
  );
};

export const Header = () => {
  const { pathname, hash } = useLocation();
  const [open, setOpen] = useState(false);
  const [lastPath, setLastPath] = useState(pathname + hash);

  // Close the menu whenever the route changes (set during render, no effect needed).
  if (lastPath !== pathname + hash) {
    setLastPath(pathname + hash);
    setOpen(false);
  }

  useEffect(() => {
    document.body.style.overflow = open ? "hidden" : "";
    return () => {
      document.body.style.overflow = "";
    };
  }, [open]);

  const isCurrent = (to) => (to.includes("#") ? pathname === "/" && hash === to.slice(1) : pathname === to);

  return (
    <>
      <a
        href='#main'
        className='btn btn-primary button-sm fixed left-4 top-4 z-[60] -translate-y-20 focus:translate-y-0'
      >
        Skip to content
      </a>

      {/* Floating, content sized, translucent over a blur (skill B7 navigation). */}
      <header className='fixed inset-x-0 top-3 z-50 flex justify-center px-3'>
        <nav
          aria-label='Main'
          className='flex items-center gap-1 rounded-2xl border border-edge bg-canvas/75 p-1.5 shadow-sm backdrop-blur-xl'
        >
          <Link to='/' aria-label='Droplr home' className='btn gap-2 px-2 py-1 text-ink hover:bg-raised'>
            <img src='/logo-96.png' alt='' width='28' height='28' className='h-7 w-7 rounded-lg object-contain' />
            <span className='title-3'>Droplr</span>
          </Link>

          <ul className='hidden items-center md:flex'>
            {LINKS.map((link) => (
              <li key={link.to}>
                <Link
                  to={link.to}
                  aria-current={isCurrent(link.to) ? "page" : undefined}
                  className={`btn title-4 px-3 py-2 hover:bg-raised hover:text-ink ${
                    isCurrent(link.to) ? "bg-raised text-ink" : "text-ink-muted"
                  }`}
                >
                  {link.label}
                </Link>
              </li>
            ))}
          </ul>

          <Link
            to='/support'
            aria-label='Support Droplr'
            aria-current={pathname === "/support" ? "page" : undefined}
            className='group btn button-sm px-2.5 text-pink-500 hover:bg-pink-500/10'
          >
            <HeartIcon size={18} weight='fill' aria-hidden='true' className='motion-safe:group-hover:animate-[heartbeat_0.8s_ease-in-out]' />
            <span className='hidden text-ink lg:inline'>Support</span>
          </Link>
          <ThemeToggle />
          <InstallButton />

          <Link to='/zone' className='btn btn-primary button-sm hidden sm:inline-flex'>
            Start sharing
          </Link>

          <button
            type='button'
            onClick={() => setOpen((value) => !value)}
            aria-expanded={open}
            aria-controls='mobile-menu'
            aria-label={open ? "Close menu" : "Open menu"}
            className='btn h-9 w-9 px-0 py-0 text-ink hover:bg-raised md:hidden'
          >
            <MenuGlyph open={open} />
          </button>
        </nav>
      </header>

      {/* Full height mobile panel; links arrive one by one, 60ms apart, under 400ms in total. */}
      <div
        id='mobile-menu'
        aria-hidden={!open}
        inert={!open}
        className={`fixed inset-0 z-40 bg-canvas/95 px-6 pt-24 backdrop-blur-2xl transition-[opacity,visibility] duration-500 ease-brand md:hidden ${
          open ? "visible opacity-100" : "pointer-events-none invisible opacity-0"
        }`}
      >
        <ul className='flex flex-col gap-2'>
          {[...LINKS, { to: "/support", label: "Support Droplr" }, { to: "/zone", label: "Start sharing" }].map((link, i) => (
            <li
              key={link.to}
              style={{ transitionDelay: open ? `${Math.min(i * 60, 400)}ms` : "0ms" }}
              className={`transition duration-500 ease-brand ${open ? "translate-y-0 opacity-100" : "translate-y-6 opacity-0"}`}
            >
              <Link
                to={link.to}
                aria-current={isCurrent(link.to) ? "page" : undefined}
                className={`heading-5 block rounded-xl px-3 py-3 hover:bg-raised ${
                  isCurrent(link.to) ? "text-brand" : "text-ink"
                }`}
              >
                {link.label}
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </>
  );
};
