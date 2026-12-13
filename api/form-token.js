// GET /api/form-token: a short-lived signed token for the enquiry form.
// See api/_guard.js for how it is checked.
const { issueToken } = require("./_guard");

module.exports = function handler(req, res) {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return res.status(405).json({ error: "Method not allowed" });
  }
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Robots-Tag", "noindex");
  return res.status(200).json({ token: issueToken() });
};
