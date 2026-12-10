export const config = {
  // droplr-api on Cloudflare Workers. VITE_API_URL overrides it (e.g. http://localhost:8787/api).
  apiUrl: import.meta.env.VITE_API_URL || "https://droplr-api.paperbench.workers.dev/api",
  expiryTime: 20 * 60 * 1000,
  maxFileSize: 100 * 1024 * 1024,
};
