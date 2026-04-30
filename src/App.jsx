import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { config } from "./config";

const LOCATION_STORAGE_KEY = "droplr:last-location";

const calculateAverageLocation = (locations) => {
  if (locations.length === 0) return null;

  const avgLat =
    locations.reduce((sum, loc) => sum + loc.latitude, 0) / locations.length;
  const avgLng =
    locations.reduce((sum, loc) => sum + loc.longitude, 0) / locations.length;

  return { latitude: avgLat, longitude: avgLng };
};

const App = () => {
  const [location, setLocation] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(true);
  const [navigating, setNavigating] = useState(false);
  const [accuracy, setAccuracy] = useState(null);
  const [locationMethod, setLocationMethod] = useState(null);
  const navigate = useNavigate();

  const getGPSLocation = useCallback(() => {
    return new Promise((resolve, reject) => {
      if (!navigator.geolocation) {
        reject(new Error("Geolocation not supported"));
        return;
      }

      const options = {
        enableHighAccuracy: true,
        timeout: 20000,
        maximumAge: 30000,
      };

      const locationReadings = [];
      const highAccuracyReadings = [];
      let watchId = null;
      let timeoutId = null;

      const processLocation = (position) => {
        const { latitude, longitude, accuracy } = position.coords;
        const reading = { latitude, longitude, accuracy };

        locationReadings.push(reading);

        if (accuracy <= 50) {
          highAccuracyReadings.push(reading);

          if (highAccuracyReadings.length >= 3) {
            const avgLocation = calculateAverageLocation(highAccuracyReadings);
            const avgAccuracy =
              highAccuracyReadings.reduce((sum, loc) => sum + loc.accuracy, 0) /
              highAccuracyReadings.length;

            if (navigator.geolocation.clearWatch) {
              navigator.geolocation.clearWatch(watchId);
            }
            if (timeoutId) clearTimeout(timeoutId);

            resolve({ location: avgLocation, accuracy: avgAccuracy });
          }
        }
      };

      const handleError = (geoError) => {
        if (navigator.geolocation.clearWatch) {
          navigator.geolocation.clearWatch(watchId);
        }
        if (timeoutId) clearTimeout(timeoutId);
        reject(geoError);
      };

      watchId = navigator.geolocation.watchPosition(
        processLocation,
        handleError,
        options
      );

      timeoutId = setTimeout(() => {
        if (locationReadings.length > 0) {
          const sortedReadings = [...locationReadings].sort(
            (firstReading, secondReading) =>
              firstReading.accuracy - secondReading.accuracy
          );
          const bestReadings = sortedReadings.slice(0, 3);
          const avgLocation = calculateAverageLocation(bestReadings);
          const avgAccuracy =
            bestReadings.reduce((sum, loc) => sum + loc.accuracy, 0) /
            bestReadings.length;

          if (navigator.geolocation.clearWatch) {
            navigator.geolocation.clearWatch(watchId);
          }

          resolve({ location: avgLocation, accuracy: avgAccuracy });
        } else {
          if (navigator.geolocation.clearWatch) {
            navigator.geolocation.clearWatch(watchId);
          }

          reject(new Error("GPS timeout"));
        }
      }, 15000);
    });
  }, []);

  const getNetworkLocation = useCallback(async () => {
    try {
      const response = await fetch(`${config.apiUrl}/location/network`);
      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.message || "Network location lookup failed");
      }

      if (data.data?.latitude && data.data?.longitude) {
        return data.data;
      }
    } catch (err) {
      console.warn("Network location unavailable:", err.message);
    }

    return null;
  }, []);

  const getLocation = useCallback(async () => {
    setLoading(true);
    setError(null);

    try {
      const gpsLocation = await getGPSLocation();
      if (gpsLocation) {
        setLocationMethod("GPS");
        setLocation(gpsLocation.location);
        setAccuracy(gpsLocation.accuracy);
        setLoading(false);
        return;
      }
    } catch {
      console.log("GPS failed, trying fallback methods...");
    }

    try {
      const networkLocation = await getNetworkLocation();
      if (networkLocation) {
        setLocationMethod("Network");
        setLocation(networkLocation);
        setAccuracy(1000);
        setLoading(false);
        return;
      }
    } catch {
      console.log("Network location failed...");
    }

    setError(
      "Unable to detect location automatically. Please enable location access or try again."
    );
    setLoading(false);
  }, [getGPSLocation, getNetworkLocation]);

  useEffect(() => {
    getLocation();
  }, [getLocation]);

  const handleRetry = () => {
    getLocation();
  };

  const handleProceed = () => {
    if (!location) return;

    setNavigating(true);
    const payload = {
      latitude: location.latitude,
      longitude: location.longitude,
      accuracy,
      method: locationMethod,
    };

    sessionStorage.setItem(LOCATION_STORAGE_KEY, JSON.stringify(payload));
    navigate("/zone", { state: payload });
  };

  const getAccuracyText = (acc) => {
    if (acc <= 10) return "Excellent";
    if (acc <= 50) return "Good";
    if (acc <= 100) return "Fair";
    return "Poor";
  };

  const isApproximateLocation = locationMethod === "Network" || accuracy > 200;
  const canEnterZone = location && !error;

  const renderPrimaryCta = (extraClass = "") => (
    <button
      onClick={canEnterZone ? handleProceed : handleRetry}
      disabled={navigating}
      className={`group inline-flex items-center justify-center rounded-xl bg-blue-600 px-8 py-4 text-base font-bold text-white shadow-lg shadow-blue-600/20 transition hover:translate-y-[-1px] hover:bg-blue-700 disabled:cursor-wait disabled:bg-blue-400 cursor-pointer ${extraClass}`}
    >
      {navigating ? "Entering Drop Zone..." : "Enter Drop Zone"}
      {!navigating && (
        <svg
          className='ml-2 h-5 w-5 transition group-hover:translate-x-1'
          fill='none'
          stroke='currentColor'
          viewBox='0 0 24 24'
        >
          <path
            strokeLinecap='round'
            strokeLinejoin='round'
            strokeWidth='2'
            d='M13 7l5 5m0 0l-5 5m5-5H6'
          />
        </svg>
      )}
    </button>
  );

  return (
    <div className='min-h-screen bg-white'>
      <section className='relative overflow-hidden bg-[radial-gradient(circle_at_18%_10%,rgba(79,70,229,0.10),transparent_30%),radial-gradient(circle_at_82%_14%,rgba(37,99,235,0.10),transparent_28%)]'>
        <div className='mx-auto grid max-w-7xl gap-10 px-6 py-12 md:px-8 lg:grid-cols-[0.88fr_1.12fr] lg:items-center lg:py-16'>
          <div>
            <div className='mb-6 inline-flex items-center gap-2 rounded-full bg-blue-50 px-4 py-2 text-xs font-black uppercase tracking-[0.22em] text-blue-700'>
              <span className='flex h-6 w-6 items-center justify-center rounded-full bg-white text-blue-700 shadow-sm'>
                <svg
                  className='h-3.5 w-3.5'
                  fill='none'
                  stroke='currentColor'
                  viewBox='0 0 24 24'
                >
                  <path
                    strokeLinecap='round'
                    strokeLinejoin='round'
                    strokeWidth='2'
                    d='M13 10V3L4 14h7v7l9-11h-7z'
                  />
                </svg>
              </span>
              Nearby sharing. Instant connection.
            </div>

            <h1 className='max-w-3xl text-5xl font-black leading-[1.04] tracking-tight text-slate-950 md:text-6xl'>
              Share files <span className='text-blue-700'>instantly</span> with
              people around you.
            </h1>
            <p className='mt-5 max-w-xl text-xl leading-8 text-slate-600'>
              No signup. No links. Just open Droplr and drop.
            </p>

            <div className='mt-8 flex flex-col gap-4 sm:flex-row sm:items-center'>
              {renderPrimaryCta()}
              <a
                href='#demo'
                className='inline-flex items-center justify-center rounded-xl border border-[color:var(--line)] bg-white px-6 py-4 font-bold text-slate-700 transition hover:border-blue-200 hover:text-blue-700'
              >
                <span className='mr-2 flex h-7 w-7 items-center justify-center rounded-full bg-blue-50 text-blue-700'>
                  <svg
                    className='h-3.5 w-3.5'
                    fill='currentColor'
                    viewBox='0 0 20 20'
                  >
                    <path d='M6.5 5.5v9l7-4.5-7-4.5z' />
                  </svg>
                </span>
                Watch demo
              </a>
            </div>

            <div className='mt-9 grid max-w-xl gap-4 border-t border-[color:var(--line)] pt-7 sm:grid-cols-3'>
              {[
                ["500+ users", "Campus sharing"],
                ["Privacy-first", "No accounts"],
                ["Real-time", "Instant drops"],
              ].map(([title, body]) => (
                <div key={title}>
                  <p className='font-black text-slate-950'>{title}</p>
                  <p className='mt-1 text-sm leading-5 text-slate-500'>{body}</p>
                </div>
              ))}
            </div>
          </div>

          <div className='mx-auto w-full max-w-2xl rounded-3xl border border-blue-100 bg-white p-5 shadow-2xl shadow-blue-950/10 md:p-6'>
            <div className='rounded-2xl bg-slate-50 p-5'>
              <div className='flex items-center justify-between'>
                <div>
                  <p className='text-xs font-black uppercase tracking-[0.22em] text-blue-700'>
                    Live nearby sharing
                  </p>
                  <h2 className='mt-2 text-2xl font-black text-slate-950'>
                    Room A
                  </h2>
                </div>
                <span className='inline-flex items-center gap-2 rounded-full bg-green-50 px-3 py-1.5 text-sm font-bold text-green-700'>
                  <span className='h-2.5 w-2.5 rounded-full bg-green-500' />
                  Active
                </span>
              </div>

              <div className='mt-6 grid gap-4 md:grid-cols-[1fr_4rem_1fr] md:items-center'>
                <div className='rounded-2xl border border-[color:var(--line)] bg-white p-4 shadow-sm'>
                  <div className='flex items-center gap-3'>
                    <div className='flex h-12 w-12 items-center justify-center rounded-xl bg-blue-600 text-sm font-black text-white'>
                      A
                    </div>
                    <div>
                      <p className='text-sm font-semibold text-slate-500'>
                        Sender
                      </p>
                      <p className='font-black text-slate-950'>Drops file</p>
                    </div>
                  </div>
                  <div className='mt-4 rounded-xl bg-blue-50 p-3'>
                    <p className='text-sm font-bold text-blue-700'>
                      project-brief.pdf
                    </p>
                    <p className='mt-1 text-xs text-slate-500'>2.4 MB</p>
                  </div>
                </div>

                <div className='flex items-center justify-center text-blue-600'>
                  <svg
                    className='h-10 w-10 md:rotate-0 rotate-90'
                    fill='none'
                    stroke='currentColor'
                    viewBox='0 0 24 24'
                  >
                    <path
                      strokeLinecap='round'
                      strokeLinejoin='round'
                      strokeWidth='2'
                      d='M13 7l5 5m0 0l-5 5m5-5H6'
                    />
                  </svg>
                </div>

                <div className='rounded-2xl border border-blue-100 bg-white p-4 shadow-sm'>
                  <div className='flex items-center gap-3'>
                    <div className='flex h-12 w-12 items-center justify-center rounded-xl bg-blue-50 text-sm font-black text-blue-700'>
                      B
                    </div>
                    <div>
                      <p className='text-sm font-semibold text-slate-500'>
                        Nearby person
                      </p>
                      <p className='font-black text-slate-950'>Receives it</p>
                    </div>
                  </div>
                  <div className='mt-4 flex items-center justify-between rounded-xl bg-slate-50 p-3'>
                    <span className='text-sm font-bold text-slate-700'>Live now</span>
                    <span className='rounded-full bg-blue-600 px-3 py-1 text-xs font-black text-white'>
                      18:42
                    </span>
                  </div>
                </div>
              </div>

              <div className='mt-5 rounded-2xl border border-green-200 bg-green-50 p-4'>
                {loading ? (
                  <p className='font-bold text-slate-800'>Finding your zone...</p>
                ) : error ? (
                  <div className='flex items-center justify-between gap-4'>
                    <p className='text-sm font-semibold text-red-600'>{error}</p>
                    <button
                      onClick={handleRetry}
                      className='shrink-0 rounded-xl cursor-pointer bg-blue-600 px-4 py-2 text-sm font-bold text-white'
                    >
                      Retry
                    </button>
                  </div>
                ) : (
                  <div className='flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between'>
                    <div>
                      <p className='text-xs font-black uppercase tracking-[0.18em] text-green-700'>
                        {isApproximateLocation ? "Area detected" : "Ready"}
                      </p>
                      <p className='mt-1 font-black text-slate-950'>
                        {isApproximateLocation ? "Approximate zone found" : "Zone found"}
                      </p>
                    </div>
                    <div className='grid grid-cols-2 gap-2 text-sm'>
                      <div className='rounded-xl bg-white/80 px-3 py-2'>
                        <span className='block text-xs font-bold uppercase tracking-[0.14em] text-slate-400'>
                          Mode
                        </span>
                        <span className='font-black text-slate-950'>Nearby</span>
                      </div>
                      <div className='rounded-xl bg-white/80 px-3 py-2'>
                        <span className='block text-xs font-bold uppercase tracking-[0.14em] text-slate-400'>
                          Quality
                        </span>
                        <span className='font-black text-slate-950'>
                          {getAccuracyText(accuracy)}
                        </span>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className='bg-white'>
        <div className='mx-auto max-w-7xl px-6 py-14 md:px-8'>
          <div className='text-center'>
            <p className='text-sm font-black uppercase tracking-[0.2em] text-blue-700'>
              How it works
            </p>
            <h2 className='mt-2 text-3xl font-black text-slate-950 md:text-4xl'>
              How Droplr works
            </h2>
          </div>

          <div className='mt-8 grid gap-5 md:grid-cols-3'>
            {[
              ["Open Droplr", "Create a drop zone"],
              ["People nearby join", "Droplr scopes discovery"],
              ["Drop & share", "Files arrive instantly"],
            ].map(([title, body], index) => (
              <div
                key={title}
                className='rounded-2xl border border-[color:var(--line)] bg-white p-6 text-center shadow-sm'
              >
                <div className='mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-blue-50 text-lg font-black text-blue-700'>
                  {index + 1}
                </div>
                <h3 className='mt-5 text-xl font-black text-slate-950'>{title}</h3>
                <p className='mt-2 text-slate-600'>{body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section id='demo' className='bg-slate-50'>
        <div className='mx-auto grid max-w-7xl gap-8 px-6 py-14 md:px-8 lg:grid-cols-[0.85fr_1.15fr] lg:items-center'>
          <div>
            <p className='text-sm font-black uppercase tracking-[0.2em] text-blue-700'>
              Live demo
            </p>
            <h2 className='mt-3 text-3xl font-black text-slate-950 md:text-4xl'>
              See it in action
            </h2>
            <p className='mt-4 max-w-md leading-7 text-slate-600'>
              One person drops a file. People nearby see it immediately and the
              countdown starts.
            </p>
          </div>

          <div className='rounded-3xl border border-blue-100 bg-white p-6 shadow-xl shadow-blue-950/10'>
            <div className='grid gap-4 md:grid-cols-3 md:items-center'>
              {[
                ["1", "Drop file", "project-brief.pdf"],
                ["2", "Nearby sync", "Room A active"],
                ["3", "Receive", "18:42 remaining"],
              ].map(([step, title, body]) => (
                <div key={title} className='rounded-2xl bg-slate-50 p-5'>
                  <span className='flex h-9 w-9 items-center justify-center rounded-full bg-blue-600 text-sm font-black text-white'>
                    {step}
                  </span>
                  <h3 className='mt-5 font-black text-slate-950'>{title}</h3>
                  <p className='mt-1 text-sm text-slate-600'>{body}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      <section className='bg-white'>
        <div className='mx-auto max-w-7xl px-6 py-14 md:px-8'>
          <h2 className='text-center text-3xl font-black tracking-tight text-slate-950'>
            Built for real-life moments
          </h2>

          <div className='mt-8 grid gap-5 md:grid-cols-4'>
            {[
              ["Classrooms", "Share notes, slides, and assignments instantly."],
              ["Events", "Send files at meetups, hackathons, and workshops."],
              ["Offices", "Move documents quickly without email threads."],
              ["Friends nearby", "Share photos, videos, and quick text in seconds."],
            ].map(([title, body]) => (
              <div
                key={title}
                className='rounded-2xl border border-[color:var(--line)] bg-slate-50 p-6'
              >
                <div className='mb-5 flex h-12 w-12 items-center justify-center rounded-xl bg-blue-50 text-blue-700'>
                  <svg
                    className='h-6 w-6'
                    fill='none'
                    stroke='currentColor'
                    viewBox='0 0 24 24'
                  >
                    <path
                      strokeLinecap='round'
                      strokeLinejoin='round'
                      strokeWidth='2'
                      d='M7 8h10M7 12h7m-7 4h10M5 4h14a2 2 0 012 2v12a2 2 0 01-2 2H5a2 2 0 01-2-2V6a2 2 0 012-2z'
                    />
                  </svg>
                </div>
                <h3 className='text-lg font-black text-slate-950'>{title}</h3>
                <p className='mt-2 text-sm leading-6 text-slate-600'>{body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className='bg-slate-50'>
        <div className='mx-auto max-w-7xl px-6 py-14 md:px-8'>
          <div className='grid gap-5 md:grid-cols-2 lg:grid-cols-4'>
            {[
              "No accounts needed",
              "No links to share",
              "Files auto-expire",
              "Works instantly",
            ].map((benefit) => (
              <div
                key={benefit}
                className='rounded-2xl border border-[color:var(--line)] bg-white p-5 font-black text-slate-950 shadow-sm'
              >
                <span className='mr-2 text-blue-700'>✓</span>
                {benefit}
              </div>
            ))}
          </div>

          <div className='mt-8 grid gap-5 md:grid-cols-3'>
            {[
              "Used by 500+ students in campus sharing",
              "No accounts. Privacy-first",
              "Works in real-time",
            ].map((signal) => (
              <div
                key={signal}
                className='rounded-2xl border border-blue-100 bg-blue-50 p-5 text-center font-black text-blue-800'
              >
                {signal}
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className='bg-white'>
        <div className='mx-auto max-w-5xl px-6 py-16 text-center md:px-8'>
          <h2 className='text-4xl font-black tracking-tight text-slate-950'>
            Start sharing in seconds
          </h2>
          <p className='mx-auto mt-4 max-w-xl text-lg leading-8 text-slate-600'>
            Open your drop zone and share with the people around you right now.
          </p>
          <div className='mt-8 flex flex-col justify-center gap-4 sm:flex-row'>
            {renderPrimaryCta()}
            <button
              onClick={canEnterZone ? handleProceed : handleRetry}
              className='rounded-xl cursor-pointer border border-[color:var(--line)] bg-white px-8 py-4 font-bold text-slate-700 transition hover:border-blue-200 hover:text-blue-700'
            >
              Try it now
            </button>
          </div>
        </div>
      </section>
    </div>
  );
};

export default App;
