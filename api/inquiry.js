// Vercel serverless function: POST /api/inquiry
// Sends the enquiry form to your inbox via Resend (https://resend.com).
//
// Environment variables (Vercel > Project > Settings > Environment Variables):
//   RESEND_API_KEY   required to send email. Without it, the site falls back to
//                    opening the visitor's email app (mailto), so nothing is lost.
//   INQUIRY_TO       where enquiries go. Default: events@thedraperoom.ca
//   INQUIRY_FROM     verified sender in Resend. Default: events@thedraperoom.ca
//                    (thedraperoom.ca is verified in Resend)

const MAX_LEN = 2000;
const guard = require("./_guard");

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

  // Spam protection (see api/_guard.js). Bots are told "ok" so they don't retry or adapt.
  const drop = (reason) => {
    console.log("[inquiry] blocked:", reason);
    return res.status(200).json({ ok: true });
  };

  // Honeypot: bots fill hidden fields.
  if (clean(body.company)) return drop("honeypot");

  // Too many submissions from one address.
  if (guard.rateLimited(guard.clientIp(req))) {
    console.log("[inquiry] rate limited");
    return res.status(429).json({ error: "Too many enquiries from this connection. Please email events@thedraperoom.ca or call (647) 334-5323." });
  }

  // Signed token from /api/form-token, used neither instantly nor after it expires.
  const tokenState = guard.checkToken(body.t);
  if (tokenState === "missing") {
    // The page couldn't fetch a token (or a bot posted directly): real visitors get the email fallback.
    return res.status(400).json({ fallback: true });
  }
  if (tokenState !== "ok") return drop("token " + tokenState);

  // A real visitor types or taps inside the form at least once.
  if (!(Number(body.i) >= 1)) return drop("no interaction");

  const data = {
    name: clean(body.name),
    email: clean(body.email),
    phone: clean(body.phone),
    smsConsent: clean(body.smsConsent) ? "Yes" : "No",
    date: clean(body.date),
    eventType: clean(body.eventType),
    package: clean(body.package) || clean(body.roomSize),
    hours: clean(body.hours),
    budget: clean(body.budget),
    source: clean(body.source),
    referrer: clean(body.referrer),
    venue: clean(body.venue),
    hall: clean(body.hall),
    times: clean(body.times),
    guests: clean(body.guests),
    palette: clean(body.palette),
    message: clean(body.message),
  };

  if (!data.name || !data.date || !data.eventType || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email) || data.phone.replace(/\D/g, "").length < 10 || !data.guests || !data.hours) {
    return res.status(400).json({ error: "Please include your name, a valid email, a 10-digit mobile number, the event date, event type, guest count and hours." });
  }

  // Content checks: links in the name, piles of links, sales pitches.
  const allText = [data.name, data.venue, data.hall, data.times, data.referrer, data.palette, data.message].join(" \n ");
  if (guard.linkCount(data.name) > 0) return drop("link in name");
  if (guard.linkCount(allText) > 2) return drop("too many links");
  const score = guard.pitchScore(allText);
  if (score >= 2) return drop("sales pitch (score " + score + ")");
  const flag = score === 1 ? "[Possible sales pitch] " : "";

  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) {
    // Not configured yet: tell the browser to use the mailto fallback.
    return res.status(503).json({ fallback: true });
  }

  const to = process.env.INQUIRY_TO || "events@thedraperoom.ca";
  const baseFrom = process.env.INQUIRY_FROM || "The Drape Room <events@thedraperoom.ca>";
  // Show the customer's name as the sender, e.g. "Jane Smith via The Drape Room".
  const fromMatch = baseFrom.match(/^\s*(.*?)\s*<([^>]+)>\s*$/);
  const fromAddress = fromMatch ? fromMatch[2] : baseFrom.trim();
  const brand = (fromMatch && fromMatch[1].replace(/"/g, "")) || "The Drape Room";
  const senderName = data.name.replace(/["<>\\@,;:]/g, "").replace(/\s+/g, " ").trim().slice(0, 60);
  const from = senderName ? `"${senderName} via ${brand}" <${fromAddress}>` : `"${brand}" <${fromAddress}>`;

  // When the client asks for a recommendation, add the room their guest count points to.
  const SUGGEST = { "Under 100": "The Booth (6 x 8 ft)", "100-200": "The Salon (8 x 10 ft)", "200-350": "The Grand (10 x 10 ft)", "350+": "The Grand (10 x 10 ft)" };
  const wantsRec = !data.package || /^recommend/i.test(data.package);
  const packageLine = wantsRec
    ? `Recommend for me${SUGGEST[data.guests] ? ` (guest count suggests ${SUGGEST[data.guests]})` : ""}`
    : data.package;

  const rows = [
    ["Name", data.name],
    ["Email", data.email],
    ["Mobile", data.phone],
    ["OK to text", data.smsConsent],
    ["Event date", data.date],
    ["Event type", data.eventType],
    ["Package", packageLine],
    ["Hours", data.hours],
    ["Budget", data.budget || "-"],
    ["Heard about us", (data.source || "-") + (data.referrer ? ` (${data.referrer})` : "")],
    ["Start / end time", data.times || "-"],
    ["Venue & city", data.venue || "-"],
    ["Hall or room", data.hall || "-"],
    ["Guest count", data.guests],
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
        subject: `${flag}Drape Room enquiry: ${data.eventType} on ${data.date} (${data.name})`,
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
