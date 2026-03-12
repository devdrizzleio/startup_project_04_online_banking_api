const logger = (req, res, next) => {
  const start = Date.now();
  const requestId = Math.random().toString(36).substring(7);
  
  // Add request ID to headers for tracing
  req.requestId = requestId;
  
  // Log request
  console.log(`[${new Date().toISOString()}] [${requestId}] ➡️ ${req.method} ${req.originalUrl}`);
  
  // Log request body for non-GET requests (excluding passwords)
  if (req.method !== 'GET' && req.body) {
    const logBody = { ...req.body };
    if (logBody.password) logBody.password = '[REDACTED]';
    console.log(`[${requestId}] 📦 Body:`, JSON.stringify(logBody));
  }
  
  // Capture response
  res.on('finish', () => {
    const duration = Date.now() - start;
    const statusIcon = res.statusCode >= 400 ? '❌' : '✅';
    console.log(
      `[${new Date().toISOString()}] [${requestId}] ${statusIcon} ${req.method} ${req.originalUrl} ${res.statusCode} - ${duration}ms`
    );
  });
  
  next();
};

export { logger };