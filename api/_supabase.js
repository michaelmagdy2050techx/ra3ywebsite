// Shared helpers for the server functions (Vercel). Never sent to browsers.
// Needs two environment variables on Vercel:
//   SUPABASE_URL               e.g. https://abcd1234.supabase.co
//   SUPABASE_SERVICE_ROLE_KEY  Supabase → Project Settings → API keys → service_role (secret)

const URL_ = (process.env.SUPABASE_URL || "").replace(/\/+$/, "");
const KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || "";

function configured() { return Boolean(URL_ && KEY); }
// Names only (never values), so a missing Vercel setting is easy to spot.
function missing() {
  return ["SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY"].filter((n) => !process.env[n]);
}

async function sb(path, { method = "GET", body, headers = {} } = {}) {
  const res = await fetch(URL_ + path, {
    method,
    headers: Object.assign({
      apikey: KEY,
      Authorization: "Bearer " + KEY,
      "Content-Type": "application/json"
    }, headers),
    body: body === undefined ? undefined : JSON.stringify(body)
  });
  const text = await res.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch (e) { data = text; }
  return { ok: res.ok, status: res.status, data };
}

function send(res, status, obj) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  res.end(JSON.stringify(obj));
}

async function readBody(req) {
  if (req.body && typeof req.body === "object") return req.body;
  if (typeof req.body === "string") { try { return JSON.parse(req.body); } catch (e) { return {}; } }
  const chunks = [];
  for await (const c of req) chunks.push(c);
  try { return JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}"); } catch (e) { return {}; }
}

function clientIp(req) {
  const xf = String(req.headers["x-forwarded-for"] || "").split(",")[0].trim();
  return xf || (req.socket && req.socket.remoteAddress) || "unknown";
}

module.exports = { sb, send, readBody, clientIp, configured, missing, SUPABASE_URL: URL_ };
