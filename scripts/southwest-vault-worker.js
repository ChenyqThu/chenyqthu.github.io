// Cloudflare Worker「southwest-2026-vault」源码，与 alaska-2026-vault 同款：口令在服务端校验。
// 加密变量：VAULT_PASSCODE（口令）、VAULT_DATA（{"replacements":{"[[TOKEN]]":"..."}}）。都不要写进仓库。
function allowedOrigin(origin) {
  if (!URL.canParse(origin)) return null;
  const u = new URL(origin);
  const local = u.protocol === "http:" && ["127.0.0.1", "localhost"].includes(u.hostname);
  return u.origin === "https://pages.chenge.ink" || local ? u.origin : null;
}

function headersFor(origin) {
  const headers = { "Vary": "Origin", "Cache-Control": "no-store, private", "Content-Type": "application/json; charset=utf-8" };
  if (!origin) return headers;
  return {
    ...headers,
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Max-Age": "86400"
  };
}

async function matches(provided, expected) {
  const digest = (s) => crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return crypto.subtle.timingSafeEqual(await digest(provided), await digest(expected));
}

export default {
  async fetch(request, env) {
    const origin = allowedOrigin(request.headers.get("Origin"));
    const reply = (status, payload) => new Response(JSON.stringify(payload), { status, headers: headersFor(origin) });
    if (request.method === "OPTIONS") return new Response(null, { status: origin ? 204 : 403, headers: headersFor(origin) });
    if (new URL(request.url).pathname !== "/unlock") return reply(404, { ok: false, error: "Not found" });
    if (request.method !== "POST") return reply(405, { ok: false, error: "Method not allowed" });
    if (!env.VAULT_PASSCODE || !env.VAULT_DATA) return reply(503, { ok: false, error: "Vault not configured" });
    const raw = await request.text();
    if (raw.length > 1024) return reply(400, { ok: false, error: "Payload too large" });
    const body = await new Response(raw).json().catch(() => null);
    const provided = typeof body?.passcode === "string" ? body.passcode.trim() : "";
    if (!provided || !(await matches(provided, env.VAULT_PASSCODE))) {
      await new Promise((resolve) => setTimeout(resolve, 450));
      return reply(401, { ok: false, error: "口令不对，请重试" });
    }
    return reply(200, { ok: true, vault: JSON.parse(env.VAULT_DATA) });
  }
};
