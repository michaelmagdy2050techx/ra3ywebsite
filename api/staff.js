// POST /api/staff   (admin only — the caller sends their own login token)
//   { action: "create",   email, password, full_name, role }
//   { action: "password", id, password }
// Creating logins needs the service key, so it happens here and not in the browser.
const { sb, send, readBody, configured, missing } = require("./_supabase");

const ROLES = ["admin", "reception", "tech"];

async function caller(req) {
  const token = String(req.headers.authorization || "").replace(/^Bearer\s+/i, "");
  if (!token) return null;
  const u = await sb("/auth/v1/user", { headers: { Authorization: "Bearer " + token } });
  if (!u.ok || !u.data || !u.data.id) return null;
  const s = await sb("/rest/v1/staff?select=id,role,active&id=eq." + encodeURIComponent(u.data.id));
  const me = s.ok && Array.isArray(s.data) ? s.data[0] : null;
  return me && me.active ? me : null;
}

module.exports = async function handler(req, res) {
  if (req.method !== "POST") return send(res, 405, { error: "method" });
  if (!configured()) return send(res, 503, { error: "not_configured", missing: missing() });

  const me = await caller(req);
  if (!me || me.role !== "admin") return send(res, 403, { error: "forbidden" });

  const b = await readBody(req);
  const password = String(b.password || "");
  if (password.length < 8) return send(res, 400, { error: "weak_password" });

  if (b.action === "create") {
    const email = String(b.email || "").trim().toLowerCase();
    const name = String(b.full_name || "").trim();
    const role = ROLES.includes(b.role) ? b.role : "reception";
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || name.length < 2) return send(res, 400, { error: "bad_input" });

    const u = await sb("/auth/v1/admin/users", {
      method: "POST",
      body: { email, password, email_confirm: true, user_metadata: { full_name: name } }
    });
    if (!u.ok || !u.data || !u.data.id) {
      const msg = JSON.stringify(u.data || "");
      return send(res, u.status === 422 || /already/i.test(msg) ? 409 : 502, { error: /already/i.test(msg) ? "exists" : "auth" });
    }
    const s = await sb("/rest/v1/staff", {
      method: "POST",
      headers: { Prefer: "return=representation" },
      body: { id: u.data.id, full_name: name, role }
    });
    if (!s.ok) {
      await sb("/auth/v1/admin/users/" + u.data.id, { method: "DELETE" });
      return send(res, 502, { error: "staff" });
    }
    await sb("/rest/v1/audit_log", { method: "POST", body: { actor: me.id, action: "staff.create", details: { id: u.data.id, role } } });
    return send(res, 200, { id: u.data.id });
  }

  if (b.action === "password") {
    const id = String(b.id || "");
    if (!/^[0-9a-f-]{36}$/i.test(id)) return send(res, 400, { error: "bad_input" });
    const u = await sb("/auth/v1/admin/users/" + id, { method: "PUT", body: { password } });
    if (!u.ok) return send(res, 502, { error: "auth" });
    await sb("/rest/v1/audit_log", { method: "POST", body: { actor: me.id, action: "staff.password", details: { id } } });
    return send(res, 200, { ok: true });
  }

  return send(res, 400, { error: "action" });
};
