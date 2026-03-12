import { verifyToken } from '../utils/token.util.js';
import { getDriver } from '../config/neo4j.js';

// Protect routes - verify JWT token
const protect = async (req, res, next) => {
  const session = getDriver().session();
  try {
    let token;
    
    // Get token from Authorization header
    if (req.headers.authorization && req.headers.authorization.startsWith('Bearer')) {
      token = req.headers.authorization.split(' ')[1];
    }
    
    if (!token) {
      return res.status(401).json({
        success: false,
        message: 'You are not logged in. Please log in to access this resource.'
      });
    }
    
    // Verify token
    const decoded = verifyToken(token);
    
    if (!decoded) {
      return res.status(401).json({
        success: false,
        message: 'Invalid token or token expired'
      });
    }
    
    // Check if user still exists in Neo4j
    const result = await session.run(
      'MATCH (u:User {id: $id}) RETURN u',
      { id: decoded.id }
    );
    
    if (result.records.length === 0) {
      return res.status(401).json({
        success: false,
        message: 'The user belonging to this token no longer exists'
      });
    }
    
    const user = result.records[0].get('u').properties;
    
    // Check if user is active
    if (!user.isActive) {
      return res.status(401).json({
        success: false,
        message: 'Your account has been deactivated. Please contact support.'
      });
    }
    
    // Attach user to request (without password)
    delete user.password;
    req.user = user;
    next();
  } catch (error) {
    next(error);
  } finally {
    await session.close();
  }
};

// Restrict to specific roles
const restrictTo = (...roles) => {
  return (req, res, next) => {
    if (!roles.includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        message: 'You do not have permission to perform this action'
      });
    }
    next();
  };
};

export { protect, restrictTo };