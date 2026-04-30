export const Footer = () => {
  return (
    <footer className='border-t border-blue-100 bg-slate-50 px-6 py-8 text-sm text-slate-500'>
      <div className='mx-auto flex max-w-7xl flex-col items-center justify-between gap-4 text-center md:flex-row md:text-left'>
        <div className='flex items-center gap-3'>
          <img
            src='/logo.png'
            alt='Droplr'
            className='h-10 w-10 rounded-xl object-contain'
          />
          <div>
            <p className='font-black text-slate-950'>droplr</p>
            <p>Fast, temporary sharing for people nearby.</p>
          </div>
        </div>

        <p>
          &copy; {new Date().getFullYear()} Droplr. Built by{" "}
          <a
            href='https://github.com/AboubakarAris'
            className='font-bold text-blue-700 transition hover:text-blue-800'
          >
            Abou Bakar
          </a>
          .
        </p>
      </div>
    </footer>
  );
};
