// Moved from the old landing page (F06 AC-1): only the zone screen asks for location now.
// Collects readings for up to 15 s and averages the best: three readings within 50 m end it early.

const average = (readings) => ({
  latitude: readings.reduce((sum, r) => sum + r.latitude, 0) / readings.length,
  longitude: readings.reduce((sum, r) => sum + r.longitude, 0) / readings.length,
  accuracy: readings.reduce((sum, r) => sum + r.accuracy, 0) / readings.length,
});

/** Resolves { latitude, longitude, accuracy }; rejects with the GeolocationPositionError or a timeout. */
export const locate = () =>
  new Promise((resolve, reject) => {
    if (!navigator.geolocation) {
      reject(new Error("This browser can't share its location."));
      return;
    }
    const readings = [];
    let timer;
    const finish = (result, error) => {
      navigator.geolocation.clearWatch(watchId);
      clearTimeout(timer);
      if (result) resolve(result);
      else reject(error);
    };
    const watchId = navigator.geolocation.watchPosition(
      ({ coords }) => {
        readings.push({ latitude: coords.latitude, longitude: coords.longitude, accuracy: coords.accuracy });
        const precise = readings.filter((r) => r.accuracy <= 50);
        if (precise.length >= 3) finish(average(precise.slice(0, 3)));
      },
      (error) => finish(null, error),
      { enableHighAccuracy: true, timeout: 20000, maximumAge: 30000 }
    );
    timer = setTimeout(() => {
      if (readings.length === 0) return finish(null, new Error("Location timed out."));
      finish(average([...readings].sort((a, b) => a.accuracy - b.accuracy).slice(0, 3)));
    }, 15000);
  });
