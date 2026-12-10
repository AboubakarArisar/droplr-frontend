import { Component, lazy, Suspense, useEffect } from "react";
import { BrowserRouter, Navigate, Route, Routes, useLocation } from "react-router-dom";
import App from "./App";
const Zone = lazy(() => import("./pages/Zone").then((m) => ({ default: m.Zone })));
const Room = lazy(() => import("./pages/Room").then((m) => ({ default: m.Room })));
const Inbox = lazy(() => import("./pages/Inbox").then((m) => ({ default: m.Inbox })));
const SendTo = lazy(() => import("./pages/Inbox").then((m) => ({ default: m.SendTo })));
import { Header } from "./components/Header";
import { Footer } from "./components/Footer";
import Privacy from "./pages/Privacy";
import Support from "./pages/Support";
import NotFound from "./pages/NotFound";

/** Top of page on a new route; to the section on a hash link like /#faq. */
const ScrollManager = () => {
  const { pathname, hash } = useLocation();

  useEffect(() => {
    // Room links carry their key in the hash (#k=...), which is never a section id.
    const target = hash && !/^#(k|pk)=/.test(hash) ? document.getElementById(hash.slice(1)) : null;
    if (target) target.scrollIntoView();
    else window.scrollTo({ top: 0, left: 0, behavior: "instant" });
  }, [pathname, hash]);

  return null;
};

/** Any crash shows this instead of an empty page. */
class Crash extends Component {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className='mx-auto max-w-md px-6 pb-24 pt-36 text-center'>
        <h1 className='heading-5 text-ink'>Something went wrong</h1>
        <p className='body-6 mt-3 text-ink-muted'>Droplr may have just been updated. Reloading usually fixes it.</p>
        <button type='button' onClick={() => window.location.reload()} className='btn btn-primary button-md mt-6'>
          Reload
        </button>
      </div>
    );
  }
}

export const AppRouter = () => (
  <BrowserRouter>
    <ScrollManager />
    {/* Site-wide grid backdrop; content sits on top. */}
    <div aria-hidden='true' className='site-grid-mask pointer-events-none fixed inset-0 -z-10 overflow-hidden'>
      <div className='hero-grid absolute inset-x-0 top-0 h-[calc(100%+56px)] will-change-transform motion-safe:animate-[grid-drift_8s_linear_infinite]' />
    </div>
    <Header />
    <main id='main' tabIndex={-1} className='min-h-screen outline-none'>
      <Crash>
      <Suspense fallback={<p role='status' className='body-6 pb-24 pt-36 text-center text-ink-muted'>Loading</p>}>
      <Routes>
        <Route path='/' element={<App />} />
        <Route path='/zone' element={<Zone />} />
        <Route path='/r/:code' element={<Room />} />
        <Route path='/inbox/:code' element={<Inbox />} />
        <Route path='/in/:code' element={<SendTo />} />
        <Route path='/privacy' element={<Privacy />} />
        <Route path='/support' element={<Support />} />
        {/* F06 AC-4: old pages fold into the landing page and the Privacy page. */}
        <Route path='/features' element={<Navigate to='/#benefits' replace />} />
        <Route path='/how' element={<Navigate to='/#how' replace />} />
        <Route path='/security' element={<Navigate to='/privacy' replace />} />
        <Route path='*' element={<NotFound />} />
      </Routes>
      </Suspense>
      </Crash>
    </main>
    <Footer />
  </BrowserRouter>
);
