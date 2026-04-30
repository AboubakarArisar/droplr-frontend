import { Link, NavLink } from "react-router-dom";
import { ThemeToggle } from "./ThemeToggle";

export const Header = () => {
  const navLinkClass = ({ isActive }) =>
    `rounded-lg px-4 py-2 transition ${
      isActive
        ? "bg-white text-blue-700 shadow-sm"
        : "text-slate-600 hover:bg-white/80 hover:text-blue-700"
    }`;

  return (
    <header className='sticky top-0 z-40 border-b border-blue-100/70 bg-white/90 shadow-sm shadow-blue-950/[0.03] backdrop-blur-xl'>
      <div className='mx-auto flex w-full max-w-7xl items-center justify-between px-5 py-3 md:px-8'>
        <Link
          to='/'
          className='flex items-center gap-3 rounded-xl transition hover:opacity-90'
          aria-label='Droplr home'
        >
          <img
            src='/logo.png'
            alt='Droplr'
            className='h-12 w-12 rounded-xl object-contain'
          />
      
        </Link>

        <div className='flex items-center gap-3'>
          <nav className='hidden items-center gap-1 rounded-xl border border-blue-100 bg-blue-50/70 p-1.5 text-sm font-bold md:flex'>
            <NavLink to='/features' className={navLinkClass}>
              Features
            </NavLink>
            <NavLink to='/how' className={navLinkClass}>
              How it works
            </NavLink>
            <NavLink to='/security' className={navLinkClass}>
              Security
            </NavLink>
          </nav>
          {/* <ThemeToggle /> */}
        </div>
      </div>
    </header>
  );
};
