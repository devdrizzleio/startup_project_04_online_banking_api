import { v4 as uuidv4 } from 'uuid';
import bcrypt from 'bcryptjs';
import { getDriver } from '../config/neo4j.js';
import { generateToken } from '../utils/token.util.js';

// Register new user
const register = async (req, res, next) => {
  const session = getDriver().session();
  try {
    const { name, email, password } = req.body;
    
    // Check if user already exists
    const existingUser = await session.run(
      'MATCH (u:User {email: $email}) RETURN u',
      { email }
    );
    
    if (existingUser.records.length > 0) {
      return res.status(400).json({
        success: false,
        message: 'User already exists with this email'
      });
    }
    
    // Hash password
    const hashedPassword = await bcrypt.hash(password, 10);
    const userId = uuidv4();
    
    // Create user in Neo4j
    const result = await session.run(
      `CREATE (u:User {
        id: $id,
        name: $name,
        email: $email,
        password: $password,
        role: 'user',
        isActive: true,
        createdAt: datetime()
      }) RETURN u`,
      {
        id: userId,
        name,
        email,
        password: hashedPassword
      }
    );
    
    const user = result.records[0].get('u').properties;
    delete user.password; // Remove password from output
    
    // Generate token
    const token = generateToken(user.id);
    
    res.status(201).json({
      success: true,
      data: {
        user,
        token
      }
    });
  } catch (error) {
    next(error);
  } finally {
    await session.close();
  }
};

// Login user
const login = async (req, res, next) => {
  const session = getDriver().session();
  try {
    const { email, password } = req.body;
    
    // Find user
    const result = await session.run(
      'MATCH (u:User {email: $email}) RETURN u',
      { email }
    );
    
    if (result.records.length === 0) {
      return res.status(401).json({
        success: false,
        message: 'Invalid email or password'
      });
    }
    
    const user = result.records[0].get('u').properties;
    
    // Check if user is active
    if (!user.isActive) {
      return res.status(401).json({
        success: false,
        message: 'Account is deactivated. Please contact support.'
      });
    }
    
    // Verify password
    const isPasswordValid = await bcrypt.compare(password, user.password);
    
    if (!isPasswordValid) {
      return res.status(401).json({
        success: false,
        message: 'Invalid email or password'
      });
    }
    
    // Update last login
    await session.run(
      'MATCH (u:User {id: $id}) SET u.lastLogin = datetime()',
      { id: user.id }
    );
    
    // Generate token
    const token = generateToken(user.id);
    
    // Remove password from output
    delete user.password;
    
    res.status(200).json({
      success: true,
      data: {
        user,
        token
      }
    });
  } catch (error) {
    next(error);
  } finally {
    await session.close();
  }
};

// Get current user profile
const getProfile = async (req, res, next) => {
  const session = getDriver().session();
  try {
    const result = await session.run(
      'MATCH (u:User {id: $id}) RETURN u',
      { id: req.user.id }
    );
    
    const user = result.records[0].get('u').properties;
    delete user.password;
    
    res.status(200).json({
      success: true,
      data: user
    });
  } catch (error) {
    next(error);
  } finally {
    await session.close();
  }
};

// Logout (client side only - just for API completeness)
const logout = (req, res) => {
  res.status(200).json({
    success: true,
    message: 'Logged out successfully'
  });
};

export {
  register,
  login,
  getProfile,
  logout
};