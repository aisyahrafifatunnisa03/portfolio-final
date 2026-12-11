import crypto from "node:crypto";
export const env = (k) => process.env[k] || "";
export const json = (obj, status = 200) =>
  new Response(JSON.stringify(obj), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" } });
const secret = () => env("EDIT_PIN") + "|" + (env("TOKEN_SECRET") || "portfolio-aisyah");
const sign = (exp) => crypto.createHmac("sha256", secret()).update(String(exp)).digest("base64url");
export const makeToken = () => { const exp = Date.now() + 12 * 3600 * 1000; return exp + "." + sign(exp); };
export function same(a, b) { const x = Buffer.from(String(a)), y = Buffer.from(String(b)); return x.length === y.length && crypto.timingSafeEqual(x, y); }
export function authed(req) {
  const t = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
  const [exp, sig] = t.split(".");
  if (!exp || !sig || !/^\d+$/.test(exp) || Number(exp) < Date.now() || !env("EDIT_PIN")) return false;
  return same(sig, sign(exp));
}
export const NO_AUTH = () => json({ error: "Sesi habis, masukkan PIN lagi." }, 401);
export const fail = (err) => {
  console.error(err);
  const m = String((err && err.message) || err);
  if (/token|store|unauthori|forbidden|credential/i.test(m)) return json({ error: "Penyimpanan Blob belum terhubung ke project ini (Vercel → Storage)." }, 500);
  return json({ error: "Server error. Coba lagi." }, 500);
};
