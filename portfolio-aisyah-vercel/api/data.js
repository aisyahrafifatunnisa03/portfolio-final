import { put, get } from "@vercel/blob";
import { json, authed, NO_AUTH, fail } from "./_lib.js";
const PATH = "site/data.json";
async function handler(req) {
  try {
    if (req.method === "GET") {
      const r = await get(PATH, { access: "private", useCache: false }).catch((e) => { if (/not.?found/i.test(String(e && (e.name + e.message)))) return null; throw e; });
      if (!r || r.statusCode !== 200) return json({});
      return new Response(r.stream, { headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" } });
    }
    if (req.method === "PUT") {
      if (!authed(req)) return NO_AUTH();
      const text = await req.text();
      if (text.length > 1_000_000) return json({ error: "Data terlalu besar." }, 413);
      let d; try { d = JSON.parse(text); } catch { return json({ error: "Data tidak valid." }, 400); }
      if (!d || typeof d !== "object" || Array.isArray(d)) return json({ error: "Data tidak valid." }, 400);
      await put(PATH, JSON.stringify(d), { access: "private", allowOverwrite: true, addRandomSuffix: false, contentType: "application/json", cacheControlMaxAge: 60 });
      return json({ ok: true });
    }
    return json({ error: "Method not allowed" }, 405);
  } catch (e) { return fail(e); }
}
export default { fetch: handler };
