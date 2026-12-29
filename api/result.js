// POST /api/result  { code: "12345678", last4: "5678" }
// Checks the code + last 4 phone digits in the database, then returns a
// download link that works for 10 minutes only (the results bucket stays private),
// and the report data when the lab entered the values.
const { sb, send, readBody, clientIp, configured, missing, SUPABASE_URL } = require("./_supabase");

const AR_DIGITS = "٠١٢٣٤٥٦٧٨٩";
function digits(v) {
  return String(v || "")
    .replace(/[٠-٩]/g, (d) => String(AR_DIGITS.indexOf(d)))
    .replace(/\D/g, "");
}

module.exports = async function handler(req, res) {
  if (req.method !== "POST") return send(res, 405, { error: "method" });
  if (!configured()) return send(res, 503, { error: "not_configured", missing: missing() });

  const body = await readBody(req);
  const code = digits(body.code);
  const last4 = digits(body.last4);
  if (!/^\d{8}$/.test(code) || !/^\d{4}$/.test(last4)) return send(res, 400, { error: "bad_input" });

  const r = await sb("/rest/v1/rpc/result_lookup", {
    method: "POST",
    body: { p_code: code, p_last4: last4, p_ip: clientIp(req) }
  });
  if (!r.ok || !Array.isArray(r.data) || !r.data[0]) return send(res, 502, { error: "server" });
  const row = r.data[0];

  if (row.status === "locked") return send(res, 429, { error: "locked" });
  if (row.status === "not_found") return send(res, 404, { error: "not_found" });
  if (row.status === "not_ready") return send(res, 200, { status: "not_ready", name: row.patient_name });
  if (row.status === "expired") return send(res, 200, { status: "expired", name: row.patient_name });
  if (row.status === "unpaid") return send(res, 200, { status: "unpaid", name: row.patient_name, due: Number(row.due) });
  if (row.status !== "ok") return send(res, 502, { error: "server" });

  // Values entered in the lab -> the page draws the report itself.
  let report = null;
  const rr = await sb("/rest/v1/rpc/result_report", { method: "POST", body: { p_code: code } });
  if (rr.ok && rr.data && ((rr.data.values || []).length || (rr.data.texts || []).length)) report = rr.data;

  let url = null, download = null;
  if (row.result_path) {
    const path = String(row.result_path).split("/").map(encodeURIComponent).join("/");
    const s = await sb("/storage/v1/object/sign/results/" + path, {
      method: "POST",
      body: { expiresIn: 600 }
    });
    const signed = s.ok && s.data && (s.data.signedURL || s.data.signedUrl);
    if (signed) {
      url = /^https?:/.test(signed) ? signed : SUPABASE_URL + "/storage/v1" + signed;
      download = url + (url.includes("?") ? "&" : "?") + "download=" + encodeURIComponent("result-" + code + ".pdf");
    }
  }
  if (!url && !report) {
    // Approved, but no values and no file yet: tell the patient to ask the lab.
    if (!row.result_path) return send(res, 200, { status: "no_file", name: row.patient_name });
    return send(res, 502, { error: "file" });
  }

  return send(res, 200, {
    status: "ok",
    name: row.patient_name,
    releasedAt: row.released_at,
    expiresAt: row.expires_at,
    url,
    download,
    report
  });
};
