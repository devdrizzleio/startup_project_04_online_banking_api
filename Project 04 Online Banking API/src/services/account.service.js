import { getDriver } from '../config/neo4j.js';
import { v4 as uuidv4 } from 'uuid';

const accountService = {
  // Create a new account
  createAccount: async (userId, initialBalance = 0) => {
    const session = getDriver().session();
    try {
      const accountNumber = `ACC-${uuidv4().slice(0, 8)}`;
      const result = await session.run(
        `CREATE (a:Account {
          accountNumber: $accountNumber,
          userId: $userId,
          balance: $balance,
          createdAt: datetime()
        }) RETURN a`,
        { accountNumber, userId, balance: initialBalance }
      );
      return result.records[0].get('a').properties;
    } finally {
      await session.close();
    }
  },

  // Get account by account number
  getAccount: async (accountNumber) => {
    const session = getDriver().session();
    try {
      const result = await session.run(
        'MATCH (a:Account {accountNumber: $accountNumber}) RETURN a',
        { accountNumber }
      );
      if (result.records.length === 0) return null;
      return result.records[0].get('a').properties;
    } finally {
      await session.close();
    }
  },

  // Get accounts by user ID
  getAccountsByUser: async (userId) => {
    const session = getDriver().session();
    try {
      const result = await session.run(
        'MATCH (a:Account {userId: $userId}) RETURN a',
        { userId }
      );
      return result.records.map(record => record.get('a').properties);
    } finally {
      await session.close();
    }
  },

  // Update account balance (used within transaction)
  _updateBalance: async (session, accountNumber, newBalance) => {
    await session.run(
      'MATCH (a:Account {accountNumber: $accountNumber}) SET a.balance = $newBalance',
      { accountNumber, newBalance }
    );
  },

  // Transfer money between accounts (ACID transaction)
  transfer: async (fromAccount, toAccount, amount, description, idempotencyKey) => {
    const session = getDriver().session();
    const tx = await session.beginTransaction();
    try {
      // Check idempotency
      const idemCheck = await tx.run(
        'MATCH (t:Transaction {idempotencyKey: $key}) RETURN t',
        { key: idempotencyKey }
      );
      if (idemCheck.records.length > 0) {
        await tx.rollback();
        return { alreadyProcessed: true, transaction: idemCheck.records[0].get('t').properties };
      }

      // Get source account with lock (FOR UPDATE equivalent in Neo4j is not direct; we rely on transaction isolation)
      const fromRes = await tx.run(
        'MATCH (a:Account {accountNumber: $from}) RETURN a',
        { from: fromAccount }
      );
      if (fromRes.records.length === 0) throw new Error('Source account not found');
      const fromAcc = fromRes.records[0].get('a').properties;

      // Get destination account
      const toRes = await tx.run(
        'MATCH (a:Account {accountNumber: $to}) RETURN a',
        { to: toAccount }
      );
      if (toRes.records.length === 0) throw new Error('Destination account not found');
      const toAcc = toRes.records[0].get('a').properties;

      // Check sufficient balance
      if (fromAcc.balance < amount) throw new Error('Insufficient funds');

      // Update balances
      await tx.run(
        'MATCH (a:Account {accountNumber: $from}) SET a.balance = a.balance - $amount',
        { from: fromAccount, amount }
      );
      await tx.run(
        'MATCH (a:Account {accountNumber: $to}) SET a.balance = a.balance + $amount',
        { to: toAccount, amount }
      );

      // Create transaction record
      const transactionId = uuidv4();
      const createTxRes = await tx.run(
        `CREATE (t:Transaction {
          transactionId: $transactionId,
          fromAccount: $from,
          toAccount: $to,
          amount: $amount,
          description: $description,
          idempotencyKey: $idempotencyKey,
          createdAt: datetime()
        }) RETURN t`,
        { transactionId, from: fromAccount, to: toAccount, amount, description, idempotencyKey }
      );

      await tx.commit();
      return {
        success: true,
        transaction: createTxRes.records[0].get('t').properties
      };
    } catch (error) {
      await tx.rollback();
      throw error;
    } finally {
      await session.close();
    }
  },

  // Get transaction history for an account
  getTransactions: async (accountNumber) => {
    const session = getDriver().session();
    try {
      const result = await session.run(
        `MATCH (t:Transaction)
         WHERE t.fromAccount = $accountNumber OR t.toAccount = $accountNumber
         RETURN t ORDER BY t.createdAt DESC`,
        { accountNumber }
      );
      return result.records.map(record => record.get('t').properties);
    } finally {
      await session.close();
    }
  }
};

export default accountService;