// api/middleware/rateLimit.js
const { rateLimit, ipKeyGenerator } = require("express-rate-limit");

const limiter = ({ windowMs, limit, message, ...options }) =>
  rateLimit({
    windowMs,
    limit,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    message: { message },
    ...options
  });

// Signed-in routes are limited per account, so users behind one IP do not collide.
const perUser = req => (req.user ? String(req.user._id) : ipKeyGenerator(req.ip));

exports.authLimiter = limiter({
  windowMs: 15 * 60 * 1000,
  limit: 40,
  message: "Too many sign-in attempts. Please wait a few minutes.",
  skipSuccessfulRequests: true
});

exports.aiLimiter = limiter({
  windowMs: 60 * 1000,
  limit: 20,
  keyGenerator: perUser,
  message: "You are sending AI requests too quickly. Please wait a moment."
});

exports.scanLimiter = limiter({
  windowMs: 60 * 60 * 1000,
  limit: Number(process.env.SCANS_PER_HOUR) || 15,
  keyGenerator: perUser,
  message: "Scan limit reached. Please try again later."
});
