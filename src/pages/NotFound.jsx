import { Link } from "react-router-dom";

const NotFound = () => (
  <section className='mx-auto flex min-h-[80vh] max-w-[680px] flex-col items-center justify-center px-6 pb-16 pt-28 text-center'>
    <p className='caption-3 uppercase tracking-widest text-brand'>Error 404</p>
    <h1 className='heading-4 mt-3 text-ink'>This page expired, or never existed</h1>
    <p className='body-3 mt-4 text-ink-muted'>
      Like everything on Droplr, links don't last forever. Head back and start a new drop.
    </p>
    <div className='mt-8 flex flex-wrap justify-center gap-3'>
      <Link to='/zone' className='btn btn-primary button-md'>
        Start sharing nearby
      </Link>
      <Link to='/' className='btn btn-secondary button-md'>
        Back to home
      </Link>
    </div>
  </section>
);

export default NotFound;
