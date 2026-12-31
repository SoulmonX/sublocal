// Paste your Buy Me a Coffee, Ko-fi, or Razorpay Payment Page URL below
// (or set VITE_SUPPORT_URL in Cloudflare Pages → Settings → Environment variables)
export const SUPPORT_URL =
  (import.meta.env.VITE_SUPPORT_URL as string | undefined)?.trim() || 'https://buymeacoffee.com/hardiksolanki'
