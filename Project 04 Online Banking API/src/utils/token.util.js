import jwt from 'jsonwebtoken';
import env from '../config/env.js';

const generateToken = (userId) => {
  return jwt.sign(
    { id: userId },
    env.jwt.secret,
    { expiresIn: env.jwt.expire }
  );
};

const verifyToken = (token) => {
  try {
    return jwt.verify(token, env.jwt.secret);
  } catch (error) {
    return null;
  }
};

export { generateToken, verifyToken };