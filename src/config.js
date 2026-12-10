export const config = {
  // droplr-api on Cloudflare Workers (also at droplr-api.paperbench.workers.dev). VITE_DROPLR_API overrides it (renamed so Vercel's old VITE_API_URL, which points at Render, no longer applies) (e.g. http://localhost:8787/api).
  apiUrl: import.meta.env.VITE_DROPLR_API || "https://api.aboubakarisar.tech/api",
  expiryTime: 20 * 60 * 1000,
  maxFileSize: 100 * 1024 * 1024,
};
