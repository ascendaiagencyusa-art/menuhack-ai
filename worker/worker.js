/* MenuHack AI — Gemini proxy (Cloudflare Worker, free tier).
   Keeps the Gemini API key secret (env.GEMINI_API_KEY) and only serves the MenuHack site. */
const ALLOWED_ORIGINS = [
  "https://ascendaiagencyusa-art.github.io",
  "http://localhost:8765",
  "http://localhost:8080"
];
// Fast model first; if it is busy or fails, try the next one.
const MODELS = ["gemini-flash-lite-latest", "gemini-flash-latest"];
const MAX_BODY = 4 * 1024 * 1024;   // 4 MB (images are resized to ~300 KB by the app)
const LIMIT_PER_MIN = 12;            // requests per IP per minute (per Worker instance)
const TIMEOUT_MS = 20000;
const hits = new Map();

function cors(origin) {
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Max-Age": "86400",
    "Vary": "Origin"
  };
}
function json(status, obj, origin) {
  return new Response(JSON.stringify(obj), {
    status,
    headers: { "Content-Type": "application/json", ...(origin ? cors(origin) : {}) }
  });
}
function rateLimited(ip) {
  const now = Date.now();
  const arr = (hits.get(ip) || []).filter((t) => now - t < 60000);
  arr.push(now);
  hits.set(ip, arr);
  if (hits.size > 5000) hits.clear();
  return arr.length > LIMIT_PER_MIN;
}
async function callModel(model, payload, key) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  try {
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": key },
      body: JSON.stringify(payload),
      signal: ctrl.signal
    });
    return { status: r.status, text: await r.text() };
  } catch (e) {
    return { status: 504, text: JSON.stringify({ error: { message: "Upstream timeout" } }) };
  } finally {
    clearTimeout(timer);
  }
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get("Origin") || "";
    const allowed = ALLOWED_ORIGINS.includes(origin);

    if (request.method === "OPTIONS") {
      return allowed ? new Response(null, { status: 204, headers: cors(origin) }) : new Response(null, { status: 403 });
    }
    if (request.method === "GET") return json(200, { ok: true, service: "menuhack-ai-proxy", key: env.GEMINI_API_KEY ? "present" : "missing" }, allowed ? origin : null);
    if (request.method !== "POST") return json(405, { error: { message: "Method not allowed" } }, allowed ? origin : null);
    if (!allowed) return json(403, { error: { message: "Origin not allowed" } });
    if (!env.GEMINI_API_KEY) return json(500, { error: { message: "Server key not configured" } }, origin);

    const len = Number(request.headers.get("Content-Length") || 0);
    if (len > MAX_BODY) return json(413, { error: { message: "Image too large" } }, origin);
    const ip = request.headers.get("CF-Connecting-IP") || "unknown";
    if (rateLimited(ip)) return json(429, { error: { message: "Too many requests — wait a minute (RESOURCE_EXHAUSTED)" } }, origin);

    let body;
    try { body = await request.json(); } catch { return json(400, { error: { message: "Bad JSON" } }, origin); }
    if (!body || !Array.isArray(body.contents)) return json(400, { error: { message: "Missing contents" } }, origin);

    const payload = {
      contents: body.contents.slice(0, 2),
      generationConfig: { responseMimeType: "application/json" }
    };
    let last;
    for (const model of MODELS) {
      last = await callModel(model, payload, env.GEMINI_API_KEY);
      if (last.status === 200) break;
      if (last.status === 400 || last.status === 403) break; // bad request or bad key: another model won't help
    }
    return new Response(last.text, { status: last.status, headers: { "Content-Type": "application/json", ...cors(origin) } });
  }
};
