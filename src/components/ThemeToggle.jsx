import { useEffect, useState } from "react";

const THEME_STORAGE_KEY = "droplr:theme";

const getInitialTheme = () => {
  if (typeof window === "undefined") return "light";

  const savedTheme = localStorage.getItem(THEME_STORAGE_KEY);
  if (savedTheme === "light" || savedTheme === "dark") return savedTheme;

  return window.matchMedia("(prefers-color-scheme: dark)").matches
    ? "dark"
    : "light";
};

export const ThemeToggle = () => {
  const [theme, setTheme] = useState(getInitialTheme);
  const isDark = theme === "dark";

  useEffect(() => {
    document.documentElement.classList.toggle("dark", isDark);
    document.documentElement.dataset.theme = theme;
    localStorage.setItem(THEME_STORAGE_KEY, theme);
  }, [isDark, theme]);

  return (
    <button
      type='button'
      aria-label={isDark ? "Switch to light theme" : "Switch to dark theme"}
      title={isDark ? "Light theme" : "Dark theme"}
      onClick={() => setTheme(isDark ? "light" : "dark")}
      className='flex h-11 w-11 cursor-pointer items-center justify-center rounded-xl border border-blue-100 bg-blue-50/70 text-blue-700 transition hover:border-blue-200 hover:bg-white hover:shadow-sm'
    >
      {isDark ? (
        <svg
          className='h-[18px] w-[18px]'
          fill='none'
          stroke='currentColor'
          viewBox='0 0 24 24'
        >
          <path
            strokeLinecap='round'
            strokeLinejoin='round'
            strokeWidth='2'
            d='M12 3v2m0 14v2m9-9h-2M5 12H3m15.364-6.364-1.414 1.414M7.05 16.95l-1.414 1.414m12.728 0-1.414-1.414M7.05 7.05 5.636 5.636M12 8a4 4 0 100 8 4 4 0 000-8z'
          />
        </svg>
      ) : (
        <svg
          className='h-[18px] w-[18px]'
          fill='currentColor'
          viewBox='0 0 24 24'
        >
          <path
            fillRule='evenodd'
            clipRule='evenodd'
            d='M21.53 15.93a9.75 9.75 0 11-13.46-13.46.75.75 0 01.86 1.2 8.25 8.25 0 0011.4 11.4.75.75 0 011.2.86z'
          />
        </svg>
      )}
    </button>
  );
};
