import rateLimit from 'express-rate-limit';

// General API rate limiter
const apiLimiter = rateLimit({
  windowMs: parseInt(process.env.RATE_LIMIT_WINDOW_MS) || 15 * 60 * 1000,
  max: parseInt(process.env.RATE_LIMIT_MAX_REQUESTS) || 100,
  message: {
    success: false,
    message: 'Too many requests, please try again later.'
  },
  standardHeaders: true,
  legacyHeaders: false,
});

// Stricter limiter for auth endpoints (prevent brute force)
const authLimiter = rateLimit({
  windowMs: 60 * 60 * 1000, // 1 hour
  max: 10, // 10 attempts per hour
  skipSuccessfulRequests: true, // Don't count successful logins
  message: {
    success: false,
    message: 'Too many login attempts, please try again later.'
  }
});

// Transfer endpoint limiter (prevent abuse)
const transferLimiter = rateLimit({
  windowMs: 60 * 1000, // 1 minute
  max: 30, // 30 transfers per minute
  message: {
    success: false,
    message: 'Transfer rate limit exceeded. Please slow down.'
  }
});

export { apiLimiter, authLimiter, transferLimiter };