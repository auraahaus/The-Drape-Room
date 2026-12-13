// Spam protection shared by the enquiry form endpoints.
// Invisible to real visitors: no puzzles, no checkboxes.
//
//  1. Signed form token: the page fetches a short-lived token from /api/form-token
//     when it loads. Bots that post straight to /api/inquiry don't have one.
//  2. Timing: a real person can't fill in the form within a few seconds of the
//     page loading; a token used too fast (or too old) is rejected.
//  3. Interaction: the page counts real key presses / taps in the form.
//  4. Content: links in the name, piles of links, and sales-pitch wording
//     (SEO, web design, backlinks...) are blocked or flagged.
//  5. Rate limit: a burst of submissions from one address is turned away.
//
// FORM_SECRET (optional env var) signs the tokens. If it isn't set, a secret is
// derived from RESEND_API_KEY, which is already a server-only secret.

const crypto = require("crypto");

const MIN_AGE_MS = 3 * 1000;          // faster than this is a bot
const MAX_AGE_MS = 12 * 60 * 60 * 1000; // tokens expire after 12 hours

function secret() {
  const base = process.env.FORM_SECRET || process.env.RESEND_API_KEY || "drape-room-form-fallback";
  return crypto.createHash("sha256").update("drape-room-form:" + base).digest();
}

function sign(payload) {
  return crypto.createHmac("sha256", secret()).update(payload).digest("base64url");
}

function issueToken(now = Date.now()) {
  const payload = now.toString(36) + "." + crypto.randomBytes(9).toString("base64url");
  return payload + "." + sign(payload);
}

// Returns "missing" | "invalid" | "too-fast" | "expired" | "ok"
function checkToken(token, now = Date.now()) {
  if (!token || typeof token !== "string") return "missing";
  const parts = token.split(".");
  if (parts.length !== 3) return "invalid";
  const payload = parts[0] + "." + parts[1];
  const expected = sign(payload);
  const a = Buffer.from(parts[2]);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return "invalid";
  const issued = parseInt(parts[0], 36);
  if (!Number.isFinite(issued)) return "invalid";
  const age = now - issued;
  if (age < MIN_AGE_MS) return "too-fast";
  if (age > MAX_AGE_MS) return "expired";
  return "ok";
}

// Best-effort per-address limit (each server instance keeps its own count).
const hits = new Map();
function rateLimited(ip, limit = 5, windowMs = 10 * 60 * 1000, now = Date.now()) {
  if (!ip) return false;
  const list = (hits.get(ip) || []).filter((t) => now - t < windowMs);
  list.push(now);
  hits.set(ip, list);
  if (hits.size > 5000) hits.clear();
  return list.length > limit;
}

const LINK_RE = /(https?:\/\/|www\.|\b[a-z0-9-]+\.(com|net|org|io|co|biz|info|xyz|ru|top|shop|site|online)\b)/gi;

const PITCH_PATTERNS = [
  /\bseo\b/i, /search engine/i, /back ?links?/i, /link ?building/i, /guest ?post/i,
  /domain authority/i, /first page of google/i, /google rank/i, /rank(ing)? (your|higher)/i,
  /web ?(site)? ?design(er)?/i, /redesign/i, /website (development|developer|audit|traffic)/i,
  /your website/i, /came across your (website|site|business)/i, /we noticed/i,
  /digital marketing/i, /marketing (agency|services|campaign)/i, /lead generation/i, /\bleads\b/i,
  /social media (management|marketing|growth)/i, /increase (your )?(traffic|sales|revenue)/i,
  /app development/i, /virtual assistant/i, /outsourc/i, /white ?label/i,
  /crypto|bitcoin|forex|investment opportunity/i, /\bloan\b|funding offer|merchant cash/i,
  /unsubscribe|opt[- ]out/i, /free (audit|consultation|trial)/i, /quick call|15[- ]minute call|book a call/i,
];

// score 0 = clean, 1 = possible pitch (deliver, flagged), 2+ = spam (drop)
function pitchScore(text) {
  let score = 0;
  for (const re of PITCH_PATTERNS) if (re.test(text)) score++;
  return score;
}

function linkCount(text) {
  return (text.match(LINK_RE) || []).length;
}

function clientIp(req) {
  const xf = req.headers["x-forwarded-for"];
  if (xf) return String(xf).split(",")[0].trim();
  return req.headers["x-real-ip"] || (req.socket && req.socket.remoteAddress) || "";
}

module.exports = { issueToken, checkToken, rateLimited, pitchScore, linkCount, clientIp };
