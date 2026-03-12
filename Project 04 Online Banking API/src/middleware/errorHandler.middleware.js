const errorHandler = (err, req, res, next) => {
  console.error('Error:', err);
  
  // Neo4j connection errors
  if (err.code === 'SERVICE_UNAVAILABLE' || err.code === 'SESSION_EXPIRED') {
    return res.status(503).json({
      success: false,
      message: 'Database service unavailable. Please try again later.'
    });
  }
  
  // Neo4j constraint errors
  if (err.code === 'Neo.ClientError.Schema.ConstraintValidationFailed') {
    return res.status(400).json({
      success: false,
      message: 'Data validation failed. Possible duplicate entry.'
    });
  }
  
  // JWT errors
  if (err.name === 'JsonWebTokenError') {
    return res.status(401).json({
      success: false,
      message: 'Invalid token'
    });
  }
  
  if (err.name === 'TokenExpiredError') {
    return res.status(401).json({
      success: false,
      message: 'Token expired'
    });
  }
  
  // Default error
  const status = err.status || 500;
  const message = err.message || 'Internal Server Error';
  
  res.status(status).json({
    success: false,
    error: {
      message,
      ...(process.env.NODE_ENV === 'development' && { stack: err.stack })
    }
  });
};

export { errorHandler };