import express from 'express';
import {
  createAccount,
  getAccounts,
  getAccount,
  transfer,
  getTransactions
} from '../controllers/account.controller.js';
import { protect } from '../middleware/auth.middleware.js';
import { transferLimiter } from '../middleware/rateLimiter.middleware.js';
import {
  validateCreateAccount,
  validateTransfer,
  validateAccountNumber
} from '../validators/account.validator.js';

const router = express.Router();

// All account routes are protected
router.use(protect);

router.route('/')
  .post(validateCreateAccount, createAccount)
  .get(getAccounts);

router.get('/:accountNumber', validateAccountNumber, getAccount);
router.get('/:accountNumber/transactions', validateAccountNumber, getTransactions);
router.post('/transfer', transferLimiter, validateTransfer, transfer);

export default router;