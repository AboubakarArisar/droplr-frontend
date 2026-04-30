import { Link } from "react-router-dom";

const NotFound = () => (
  <div className='flex min-h-[80vh] items-center justify-center px-6 py-10'>
    <div className='glass-panel w-full max-w-2xl rounded-2xl p-10 text-center'>
      <p className='text-sm font-semibold uppercase tracking-[0.25em] text-blue-700'>
        Lost Route
      </p>
      <h1 className='mt-4 text-7xl font-black tracking-tight text-slate-950'>404</h1>
      <h2 className='mt-4 text-2xl font-bold text-slate-900'>
        This page drifted out of range.
      </h2>
      <p className='mx-auto mt-3 max-w-lg text-base leading-7 text-slate-600'>
        The page you were looking for is not here anymore, but your drop zone is only one step away.
      </p>
      <Link
        to='/'
        className='mt-8 inline-flex items-center rounded-xl bg-blue-600 px-6 py-3 font-semibold text-white shadow-sm transition hover:translate-y-[-1px] hover:bg-blue-700 no-underline'
      >
        <svg
          xmlns='http://www.w3.org/2000/svg'
          height='24'
          width='24'
          fill='currentColor'
          className='mr-2'
          viewBox='0 0 24 24'
        >
          <path d='M10 20v-6h4v6h5v-8h3L12 3 2 12h3v8z' />
        </svg>
        Go to Home
      </Link>
    </div>
  </div>
);

export default NotFound;
