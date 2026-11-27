const axios = require("axios");

const VERIFY_URL = "https://www.google.com/recaptcha/api/siteverify";

// Returns true/false for Google's verdict, throws if Google can't be reached.
const isValidToken = async (token) => {
  const params = new URLSearchParams({
    secret: process.env.RECAPTCHA_SECRET_KEY || "",
    response: token,
  });
  const { data } = await axios.post(VERIFY_URL, params.toString(), {
    timeout: 10000,
  });

  if (!data.success) {
    console.warn("reCAPTCHA rejected:", data["error-codes"]);
  }
  return Boolean(data.success);
};

// Guards a route with the token the page sends as req.body.captchaToken.
const requireCaptcha = async (req, res, next) => {
  const reply = (status, message) =>
    res.status(status).json({ ok: false, message });

  const { captchaToken } = req.body;

  // Also what a tab still running the previous version of the site hits.
  if (!captchaToken) {
    return reply(400, "Security check missing. Please refresh the page and try again.");
  }

  try {
    if (!(await isValidToken(captchaToken))) {
      return reply(400, "Security check failed. Please try again.");
    }
  } catch (err) {
    console.error("reCAPTCHA unreachable:", err.message);
    return reply(503, "Security check is unavailable. Please try again in a minute.");
  }

  return next();
};

module.exports = { isValidToken, requireCaptcha };
