import { Link } from "react-router-dom";

export const Footer = () => (
  <footer className='border-t border-edge bg-subtle'>
    <div className='mx-auto flex max-w-6xl flex-col gap-6 px-6 py-10 md:flex-row md:items-center md:justify-between'>
      <div className='flex items-center gap-3'>
        <img src='/logo-96.png' alt='' width='32' height='32' className='h-8 w-8 rounded-lg object-contain' />
        <div>
          <p className='title-3 text-ink'>Droplr</p>
          <p className='caption-2 text-ink-muted'>Temporary sharing for people nearby.</p>
        </div>
      </div>

      <nav aria-label='Footer'>
        <ul className='flex flex-wrap gap-x-6 gap-y-2 caption-1 text-ink-muted'>
          <li><Link to='/#how' className='hover:text-ink'>How it works</Link></li>
          <li><Link to='/#faq' className='hover:text-ink'>FAQ</Link></li>
          <li><Link to='/privacy' className='hover:text-ink'>Privacy</Link></li>
          <li>
            <a href='https://github.com/AboubakarAris' className='hover:text-ink'>
              Built by Abou Bakar
            </a>
          </li>
        </ul>
      </nav>
    </div>
  </footer>
);
