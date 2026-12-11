import crypto from "node:crypto";
import { put, get, del } from "@vercel/blob";
import { json, authed, NO_AUTH, fail } from "./_lib.js";
const MAX = 4_400_000;
const SAFE = /^(image\/(jpeg|png|webp|gif)|application\/pdf|text\/csv|application\/vnd\.ms-excel|application\/vnd\.openxmlformats-officedocument\.[\w.]+)$/;
const clean = (s) => String(s || "file").replace(/[^\w.\- ()]/g, "_").slice(0, 100) || "file";
async function handler(req) {
  const q = new URL(req.url).searchParams;
  const id = q.get("id") || "";
  try {
    if (req.method === "POST") {
      if (!authed(req)) return NO_AUTH();
      const type = (req.headers.get("content-type") || "").split(";")[0].trim();
      if (!SAFE.test(type)) return json({ error: "Jenis file tidak didukung (pakai JPG, PNG, PDF, Excel, atau CSV)." }, 415);
      const buf = Buffer.from(await req.arrayBuffer());
      if (buf.length > MAX) return json({ error: "File maksimal 4,4 MB." }, 413);
      let name = "file"; try { name = decodeURIComponent(req.headers.get("x-file-name") || "file"); } catch {}
      const nid = crypto.randomUUID();
      await put("files/" + nid, buf, { access: "private", contentType: type, addRandomSuffix: false });
      return json({ id: nid, type, name: clean(name) });
    }
    if (!/^[0-9a-f-]{36}$/.test(id)) return json({ error: "Not found" }, 404);
    if (req.method === "GET") {
      const r = await get("files/" + id, { access: "private", ifNoneMatch: req.headers.get("if-none-match") || undefined }).catch(() => null);
      if (!r) return new Response("Not found", { status: 404 });
      if (r.statusCode === 304) return new Response(null, { status: 304, headers: { etag: r.blob.etag, "cache-control": "public, max-age=86400" } });
      const type = SAFE.test(r.blob.contentType) ? r.blob.contentType : "application/octet-stream";
      const inline = type.startsWith("image/") || type === "application/pdf";
      return new Response(r.stream, { headers: {
        "content-type": type, etag: r.blob.etag, "x-content-type-options": "nosniff",
        "content-disposition": (inline ? "inline" : "attachment") + '; filename="' + clean(q.get("name")) + '"',
        "cache-control": "public, max-age=86400" } });
    }
    if (req.method === "DELETE") {
      if (!authed(req)) return NO_AUTH();
      await del("files/" + id);
      return json({ ok: true });
    }
    return json({ error: "Method not allowed" }, 405);
  } catch (e) { return fail(e); }
}
export default { fetch: handler };
