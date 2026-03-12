import accountService from '../services/account.service.js';

const createAccount = async (req, res, next) => {
  try {
    const { initialBalance = 0 } = req.body;
    const userId = req.user.id; // from auth middleware
    const account = await accountService.createAccount(userId, initialBalance);
    res.status(201).json({ success: true, data: account });
  } catch (error) {
    next(error);
  }
};

const getAccounts = async (req, res, next) => {
  try {
    const userId = req.user.id;
    const accounts = await accountService.getAccountsByUser(userId);
    res.json({ success: true, data: accounts });
  } catch (error) {
    next(error);
  }
};

const getAccount = async (req, res, next) => {
  try {
    const { accountNumber } = req.params;
    const account = await accountService.getAccount(accountNumber);
    if (!account) {
      return res.status(404).json({ success: false, message: 'Account not found' });
    }
    // Optional: verify ownership (if not admin)
    if (account.userId !== req.user.id && req.user.role !== 'admin') {
      return res.status(403).json({ success: false, message: 'Forbidden' });
    }
    res.json({ success: true, data: account });
  } catch (error) {
    next(error);
  }
};

const transfer = async (req, res, next) => {
  try {
    const { fromAccount, toAccount, amount, description } = req.body;
    const idempotencyKey = req.headers['idempotency-key'] || req.body.idempotencyKey;
    if (!idempotencyKey) {
      return res.status(400).json({ success: false, message: 'Idempotency key required' });
    }

    const result = await accountService.transfer(
      fromAccount,
      toAccount,
      amount,
      description,
      idempotencyKey
    );

    if (result.alreadyProcessed) {
      return res.status(200).json({ success: true, data: result.transaction, note: 'Already processed' });
    }
    res.status(201).json({ success: true, data: result.transaction });
  } catch (error) {
    if (error.message === 'Insufficient funds' || error.message.includes('not found')) {
      return res.status(400).json({ success: false, message: error.message });
    }
    next(error);
  }
};

const getTransactions = async (req, res, next) => {
  try {
    const { accountNumber } = req.params;
    const account = await accountService.getAccount(accountNumber);
    if (!account) {
      return res.status(404).json({ success: false, message: 'Account not found' });
    }
    // Verify ownership
    if (account.userId !== req.user.id && req.user.role !== 'admin') {
      return res.status(403).json({ success: false, message: 'Forbidden' });
    }
    const transactions = await accountService.getTransactions(accountNumber);
    res.json({ success: true, data: transactions });
  } catch (error) {
    next(error);
  }
};

export {
  createAccount,
  getAccounts,
  getAccount,
  transfer,
  getTransactions
};