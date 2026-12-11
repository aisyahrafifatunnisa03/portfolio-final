import { getStore } from "@netlify/blobs";
import crypto from "node:crypto";

const MAX_FILE = 4_500_000;
const json = (obj, status = 200) =>
  new Response(JSON.stringify(obj), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
  });

function secret() {
  return (Netlify.env.get("EDIT_PIN") || "") + "|" + (Netlify.env.get("TOKEN_SECRET") || "portfolio-aisyah");
}
function sign(exp) {
  return crypto.createHmac("sha256", secret()).update(String(exp)).digest("base64url");
}
function makeToken() {
  const exp = Date.now() + 12 * 3600 * 1000;
  return exp + "." + sign(exp);
}
function same(a, b) {
  const x = Buffer.from(String(a)), y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}
function authed(req) {
  const t = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
  const [exp, sig] = t.split(".");
  if (!exp || !sig || !/^\d+$/.test(exp) || Number(exp) < Date.now()) return false;
  if (!Netlify.env.get("EDIT_PIN")) return false;
  return same(sig, sign(exp));
}
const SAFE_TYPES = /^(image\/(jpeg|png|webp|gif)|application\/pdf|text\/csv|application\/vnd\.ms-excel|application\/vnd\.openxmlformats-officedocument\.[\w.]+)$/;

export default async (req) => {
  const url = new URL(req.url);
  const path = url.pathname.replace(/^\/api\/?/, "").replace(/\/$/, "");
  const site = getStore({ name: "site", consistency: "strong" });
  const files = getStore({ name: "files", consistency: "strong" });

  try {
    if (path === "data") {
      if (req.method === "GET") {
        const data = await site.get("data", { type: "json" });
        return json(data || {});
      }
      if (req.method === "PUT") {
        if (!authed(req)) return json({ error: "Sesi habis, masukkan PIN lagi." }, 401);
        const text = await req.text();
        if (text.length > 1_000_000) return json({ error: "Data terlalu besar." }, 413);
        let data;
        try { data = JSON.parse(text); } catch { return json({ error: "Data tidak valid." }, 400); }
        if (!data || typeof data !== "object" || Array.isArray(data)) return json({ error: "Data tidak valid." }, 400);
        await site.setJSON("data", data);
        return json({ ok: true });
      }
    }

    if (path === "login" && req.method === "POST") {
      const pin = Netlify.env.get("EDIT_PIN");
      if (!pin) return json({ error: "EDIT_PIN belum diatur di Netlify (Environment variables)." }, 500);
      let body = {};
      try { body = await req.json(); } catch {}
      if (!same(body.pin || "", pin)) {
        await new Promise((r) => setTimeout(r, 900));
        return json({ error: "PIN salah." }, 401);
      }
      return json({ token: makeToken() });
    }

    if (path === "file" && req.method === "POST") {
      if (!authed(req)) return json({ error: "Sesi habis, masukkan PIN lagi." }, 401);
      const type = (req.headers.get("content-type") || "").split(";")[0].trim();
      if (!SAFE_TYPES.test(type)) return json({ error: "Jenis file tidak didukung (pakai JPG, PNG, PDF, Excel, atau CSV)." }, 415);
      const buf = await req.arrayBuffer();
      if (buf.byteLength > MAX_FILE) return json({ error: "File maksimal 4,5 MB." }, 413);
      let name = "file";
      try { name = decodeURIComponent(req.headers.get("x-file-name") || "file"); } catch {}
      name = name.replace(/[^\w.\- ()]/g, "_").slice(0, 100) || "file";
      const id = crypto.randomUUID();
      await files.set(id, buf, { metadata: { type, name } });
      return json({ id, type, name });
    }

    const m = path.match(/^file\/([0-9a-f-]{36})$/);
    if (m) {
      if (req.method === "GET") {
        const entry = await files.getWithMetadata(m[1], { type: "stream" });
        if (!entry) return new Response("Not found", { status: 404 });
        const md = entry.metadata || {};
        const type = SAFE_TYPES.test(String(md.type)) ? String(md.type) : "application/octet-stream";
        const inline = type.startsWith("image/") || type === "application/pdf";
        const fname = String(md.name || "file").replace(/[^\w.\- ()]/g, "_");
        return new Response(entry.data, {
          headers: {
            "content-type": type,
            "content-disposition": (inline ? "inline" : "attachment") + '; filename="' + fname + '"',
            "cache-control": "public, max-age=31536000, immutable",
            "x-content-type-options": "nosniff",
          },
        });
      }
      if (req.method === "DELETE") {
        if (!authed(req)) return json({ error: "Sesi habis, masukkan PIN lagi." }, 401);
        await files.delete(m[1]);
        return json({ ok: true });
      }
    }
    return json({ error: "Not found" }, 404);
  } catch (err) {
    console.error(err);
    return json({ error: "Server error. Coba lagi." }, 500);
  }
};

export const config = { path: "/api/*" };
