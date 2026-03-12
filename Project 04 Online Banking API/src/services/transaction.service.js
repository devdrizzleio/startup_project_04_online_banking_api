import { getDriver } from '../config/neo4j.js';
import { v4 as uuidv4 } from 'uuid';

const transactionService = {
  // Create a transaction record
  createTransaction: async (fromAccount, toAccount, amount, description, idempotencyKey) => {
    const session = getDriver().session();
    try {
      const transactionId = uuidv4();
      const result = await session.run(
        `CREATE (t:Transaction {
          transactionId: $transactionId,
          fromAccount: $fromAccount,
          toAccount: $toAccount,
          amount: $amount,
          description: $description,
          idempotencyKey: $idempotencyKey,
          status: 'completed',
          createdAt: datetime()
        }) RETURN t`,
        {
          transactionId,
          fromAccount,
          toAccount,
          amount,
          description,
          idempotencyKey
        }
      );
      return result.records[0].get('t').properties;
    } finally {
      await session.close();
    }
  },

  // Get transaction by idempotency key
  getTransactionByIdempotencyKey: async (idempotencyKey) => {
    const session = getDriver().session();
    try {
      const result = await session.run(
        'MATCH (t:Transaction {idempotencyKey: $key}) RETURN t',
        { key: idempotencyKey }
      );
      if (result.records.length === 0) return null;
      return result.records[0].get('t').properties;
    } finally {
      await session.close();
    }
  },

  // Get transactions for an account
  getAccountTransactions: async (accountNumber, limit = 50, offset = 0) => {
    const session = getDriver().session();
    try {
      const result = await session.run(
        `MATCH (t:Transaction)
         WHERE t.fromAccount = $accountNumber OR t.toAccount = $accountNumber
         RETURN t
         ORDER BY t.createdAt DESC
         SKIP $offset
         LIMIT $limit`,
        { accountNumber, offset, limit }
      );
      return result.records.map(record => record.get('t').properties);
    } finally {
      await session.close();
    }
  },

  // Get transaction statistics for an account
  getTransactionStats: async (accountNumber) => {
    const session = getDriver().session();
    try {
      const result = await session.run(
        `MATCH (t:Transaction)
         WHERE t.fromAccount = $accountNumber OR t.toAccount = $accountNumber
         RETURN 
           COUNT(t) as totalCount,
           SUM(CASE WHEN t.fromAccount = $accountNumber THEN t.amount ELSE 0 END) as totalSent,
           SUM(CASE WHEN t.toAccount = $accountNumber THEN t.amount ELSE 0 END) as totalReceived,
           AVG(t.amount) as averageAmount,
           MIN(t.createdAt) as firstTransaction,
           MAX(t.createdAt) as lastTransaction`,
        { accountNumber }
      );
      
      const record = result.records[0];
      return {
        totalCount: record.get('totalCount').toNumber(),
        totalSent: record.get('totalSent')?.toNumber() || 0,
        totalReceived: record.get('totalReceived')?.toNumber() || 0,
        averageAmount: record.get('averageAmount')?.toNumber() || 0,
        firstTransaction: record.get('firstTransaction'),
        lastTransaction: record.get('lastTransaction')
      };
    } finally {
      await session.close();
    }
  }
};

export default transactionService;