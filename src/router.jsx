import { useEffect } from "react";
import { BrowserRouter, Routes, Route, useLocation } from "react-router-dom";
import App from "./App";
import { Zone } from "./pages/Zone";
import { Room } from "./pages/Room";
import { Header } from "./components/Header";
import { Footer } from "./components/Footer";
import Features from "./pages/Features";
import How from "./pages/How";
import Security from "./pages/Security";
import NotFound from "./pages/NotFound";

const ScrollToTop = () => {
  const { pathname } = useLocation();

  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: "instant" });
  }, [pathname]);

  return null;
};

export const AppRouter = () => {
  return (
    <>
      <BrowserRouter>
        <ScrollToTop />
        <Header />
        <Routes>
          <Route path='/' element={<App />} />
          <Route path='/zone' element={<Zone />} />
          <Route path='/r/:code' element={<Room />} />
          <Route path='/features' element={<Features />} />
          <Route path='/how' element={<How />} />
          <Route path='/security' element={<Security />} />
          <Route path='*' element={<NotFound />} />
        </Routes>
        <Footer />
      </BrowserRouter>
    </>
  );
};
