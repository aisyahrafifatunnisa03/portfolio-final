import { json, env, same, makeToken } from "./_lib.js";
async function handler(req) {
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
  const pin = env("EDIT_PIN");
  if (!pin) return json({ error: "EDIT_PIN belum diatur di Vercel (Settings → Environment Variables), lalu Redeploy." }, 500);
  let body = {}; try { body = await req.json(); } catch {}
  if (!same(body.pin || "", pin)) { await new Promise((r) => setTimeout(r, 900)); return json({ error: "PIN salah." }, 401); }
  return json({ token: makeToken() });
}
export default { fetch: handler };
