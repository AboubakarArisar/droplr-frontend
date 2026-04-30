export const config = {
  apiUrl: import.meta.env.VITE_API_URL || "http://localhost:5000/api",
  expiryTime: 20 * 60 * 1000,
};
