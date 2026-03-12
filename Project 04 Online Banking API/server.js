import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import compression from 'compression';
import dotenv from 'dotenv';
import serverless from 'serverless-http';
import rateLimit from 'express-rate-limit';

import { connectNeo4j } from './src/config/neo4j.js';
import authRoutes from './src/routes/auth.routes.js';
import accountRoutes from './src/routes/account.routes.js';
import { errorHandler } from './src/middleware/errorHandler.middleware.js';
import { logger } from './src/middleware/logger.middleware.js';

dotenv.config();

const app = express();

// Connect to Neo4j (will be reused across warm Lambda invocations)
connectNeo4j();

// Middleware
app.use(helmet());
app.use(cors());
app.use(compression());
app.use(express.json());
app.use(logger);

// Rate limiter
const limiter = rateLimit({
  windowMs: parseInt(process.env.RATE_LIMIT_WINDOW_MS) || 15 * 60 * 1000,
  max: parseInt(process.env.RATE_LIMIT_MAX_REQUESTS) || 100,
});
app.use('/api', limiter);

// Routes
app.use('/api/auth', authRoutes);
app.use('/api/accounts', accountRoutes);

// Health check
app.get('/health', (req, res) => {
  res.json({ success: true, message: 'Banking API is running' });
});

// 404 handler
app.use('*', (req, res) => {
  res.status(404).json({ success: false, message: 'Route not found' });
});

// Error handler
app.use(errorHandler);

// Export for serverless
export const handler = serverless(app);

// For local development
if (process.env.NODE_ENV !== 'production') {
  const PORT = process.env.PORT || 3000;
  app.listen(PORT, () => {
    console.log(`🚀 Banking API running at http://localhost:${PORT}`);
  });
}