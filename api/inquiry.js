// Vercel serverless function: POST /api/inquiry
// Sends the enquiry form to your inbox via Resend (https://resend.com).
//
// Environment variables (Vercel > Project > Settings > Environment Variables):
//   RESEND_API_KEY   required to send email. Without it, the site falls back to
//                    opening the visitor's email app (mailto), so nothing is lost.
//   INQUIRY_TO       where enquiries go. Default: events@thedraperoom.ca
//   INQUIRY_FROM     verified sender in Resend. Default: onboarding@resend.dev
//                    (works for testing; verify thedraperoom.ca in Resend for production)

const MAX_LEN = 2000;

function clean(v) {
  return String(v == null ? "" : v).replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, MAX_LEN);
}
function escapeHtml(s) {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

module.exports = async function handler(req, res) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Method not allowed" });
  }

  let body = req.body;
  if (typeof body === "string") {
    try { body = JSON.parse(body); } catch { body = {}; }
  }
  body = body || {};

  // Honeypot: bots fill hidden fields. Pretend success.
  if (clean(body.company)) return res.status(200).json({ ok: true });

  const data = {
    name: clean(body.name),
    email: clean(body.email),
    phone: clean(body.phone),
    date: clean(body.date),
    eventType: clean(body.eventType),
    roomSize: clean(body.roomSize),
    venue: clean(body.venue),
    guests: clean(body.guests),
    palette: clean(body.palette),
    message: clean(body.message),
  };

  if (!data.name || !data.date || !data.eventType || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email)) {
    return res.status(400).json({ error: "Please include your name, a valid email, the event date and event type." });
  }

  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) {
    // Not configured yet: tell the browser to use the mailto fallback.
    return res.status(503).json({ fallback: true });
  }

  const to = process.env.INQUIRY_TO || "events@thedraperoom.ca";
  const from = process.env.INQUIRY_FROM || "The Drape Room <onboarding@resend.dev>";

  const rows = [
    ["Name", data.name],
    ["Email", data.email],
    ["Phone", data.phone || "-"],
    ["Event date", data.date],
    ["Event type", data.eventType],
    ["Room size", data.roomSize || "-"],
    ["Venue & city", data.venue || "-"],
    ["Guest count", data.guests || "-"],
    ["Palette", data.palette || "-"],
    ["Message", data.message || "-"],
  ];

  const text = rows.map(([k, v]) => `${k}: ${v}`).join("\n");
  const html =
    `<h2 style="font-family:Georgia,serif;font-weight:normal">New Drape Room enquiry</h2>` +
    `<table cellpadding="6" style="border-collapse:collapse;font-family:Arial,sans-serif;font-size:14px">` +
    rows.map(([k, v]) => `<tr><td style="color:#777;vertical-align:top">${k}</td><td>${escapeHtml(v).replace(/\n/g, "<br>")}</td></tr>`).join("") +
    `</table>`;

  try {
    const r = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from,
        to: [to],
        reply_to: data.email,
        subject: `Drape Room enquiry: ${data.eventType} on ${data.date} (${data.name})`,
        text,
        html,
      }),
    });
    if (!r.ok) {
      console.error("Resend error", r.status, await r.text());
      return res.status(502).json({ fallback: true });
    }
    return res.status(200).json({ ok: true });
  } catch (err) {
    console.error("Send failed", err);
    return res.status(502).json({ fallback: true });
  }
};
