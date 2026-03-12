#!/usr/bin/env node

import { getDriver } from '../src/config/neo4j.js';
import { connectNeo4j } from '../src/config/neo4j.js';
import { v4 as uuidv4 } from 'uuid';
import bcrypt from 'bcryptjs';
import dotenv from 'dotenv';

dotenv.config();

const seed = async () => {
  console.log('🌱 Starting database seeding...');
  
  // Connect to Neo4j
  const driver = connectNeo4j();
  const session = driver.session();
  
  try {
    // Clear existing data
    console.log('Clearing existing data...');
    await session.run('MATCH (n) DETACH DELETE n');
    console.log('✅ Existing data cleared');
    
    // Create users
    console.log('Creating users...');
    const users = [
      { 
        id: uuidv4(), 
        name: 'John Doe', 
        email: 'john@example.com', 
        password: 'password123', 
        role: 'user' 
      },
      { 
        id: uuidv4(), 
        name: 'Jane Smith', 
        email: 'jane@example.com', 
        password: 'password123', 
        role: 'user' 
      },
      { 
        id: uuidv4(), 
        name: 'Admin User', 
        email: 'admin@example.com', 
        password: 'admin123', 
        role: 'admin' 
      },
      { 
        id: uuidv4(), 
        name: 'Bob Wilson', 
        email: 'bob@example.com', 
        password: 'password123', 
        role: 'user' 
      },
      { 
        id: uuidv4(), 
        name: 'Alice Brown', 
        email: 'alice@example.com', 
        password: 'password123', 
        role: 'user' 
      }
    ];
    
    for (const user of users) {
      const hashedPassword = await bcrypt.hash(user.password, 10);
      await session.run(
        `CREATE (u:User {
          id: $id,
          name: $name,
          email: $email,
          password: $password,
          role: $role,
          isActive: true,
          createdAt: datetime()
        })`,
        {
          id: user.id,
          name: user.name,
          email: user.email,
          password: hashedPassword,
          role: user.role
        }
      );
    }
    console.log(`✅ Created ${users.length} users`);
    
    // Create accounts
    console.log('Creating bank accounts...');
    const accounts = [
      // John's accounts
      { accountNumber: 'ACC-12345678', userId: users[0].id, balance: 5432.10 },
      { accountNumber: 'ACC-87654321', userId: users[0].id, balance: 3210.98 },
      { accountNumber: 'ACC-11112222', userId: users[0].id, balance: 10000.00 },
      
      // Jane's accounts
      { accountNumber: 'ACC-11223344', userId: users[1].id, balance: 15750.50 },
      { accountNumber: 'ACC-44332211', userId: users[1].id, balance: 8320.25 },
      
      // Admin's accounts
      { accountNumber: 'ACC-99998888', userId: users[2].id, balance: 50000.00 },
      { accountNumber: 'ACC-88887777', userId: users[2].id, balance: 25000.00 },
      
      // Bob's accounts
      { accountNumber: 'ACC-55556666', userId: users[3].id, balance: 1250.00 },
      
      // Alice's accounts
      { accountNumber: 'ACC-77778888', userId: users[4].id, balance: 6789.45 },
      { accountNumber: 'ACC-66665555', userId: users[4].id, balance: 4321.00 }
    ];
    
    for (const acc of accounts) {
      await session.run(
        `CREATE (a:Account {
          accountNumber: $accountNumber,
          userId: $userId,
          balance: $balance,
          createdAt: datetime()
        })`,
        acc
      );
    }
    console.log(`✅ Created ${accounts.length} accounts`);
    
    // Create sample transactions
    console.log('Creating sample transactions...');
    const transactions = [
      // John paying Jane
      {
        transactionId: uuidv4(),
        fromAccount: 'ACC-12345678',
        toAccount: 'ACC-11223344',
        amount: 150.00,
        description: 'Dinner payment',
        status: 'completed'
      },
      // Jane paying John
      {
        transactionId: uuidv4(),
        fromAccount: 'ACC-44332211',
        toAccount: 'ACC-87654321',
        amount: 75.50,
        description: 'Movie tickets',
        status: 'completed'
      },
      // John's internal transfer
      {
        transactionId: uuidv4(),
        fromAccount: 'ACC-12345678',
        toAccount: 'ACC-11112222',
        amount: 500.00,
        description: 'Savings transfer',
        status: 'completed'
      },
      // Jane paying Bob
      {
        transactionId: uuidv4(),
        fromAccount: 'ACC-11223344',
        toAccount: 'ACC-55556666',
        amount: 200.00,
        description: 'Consulting fee',
        status: 'completed'
      },
      // Alice paying Jane
      {
        transactionId: uuidv4(),
        fromAccount: 'ACC-77778888',
        toAccount: 'ACC-44332211',
        amount: 45.99,
        description: 'Gift',
        status: 'completed'
      },
      // Admin paying John
      {
        transactionId: uuidv4(),
        fromAccount: 'ACC-99998888',
        toAccount: 'ACC-12345678',
        amount: 1000.00,
        description: 'Bonus payment',
        status: 'completed'
      },
      // Jane paying Alice
      {
        transactionId: uuidv4(),
        fromAccount: 'ACC-11223344',
        toAccount: 'ACC-66665555',
        amount: 89.99,
        description: 'Book purchase',
        status: 'completed'
      },
      // Bob paying Alice
      {
        transactionId: uuidv4(),
        fromAccount: 'ACC-55556666',
        toAccount: 'ACC-77778888',
        amount: 35.25,
        description: 'Coffee',
        status: 'completed'
      }
    ];
    
    for (const tx of transactions) {
      await session.run(
        `CREATE (t:Transaction {
          transactionId: $transactionId,
          fromAccount: $fromAccount,
          toAccount: $toAccount,
          amount: $amount,
          description: $description,
          status: $status,
          createdAt: datetime()
        })`,
        tx
      );
    }
    console.log(`✅ Created ${transactions.length} transactions`);
    
    // Create some pending transactions
    const pendingTransactions = [
      {
        transactionId: uuidv4(),
        fromAccount: 'ACC-12345678',
        toAccount: 'ACC-44332211',
        amount: 300.00,
        description: 'Pending payment',
        status: 'pending'
      }
    ];
    
    for (const tx of pendingTransactions) {
      await session.run(
        `CREATE (t:Transaction {
          transactionId: $transactionId,
          fromAccount: $fromAccount,
          toAccount: $toAccount,
          amount: $amount,
          description: $description,
          status: $status,
          createdAt: datetime()
        })`,
        tx
      );
    }
    
    // Create relationships between users and accounts for easier querying
    console.log('Creating relationships...');
    await session.run(
      `MATCH (u:User), (a:Account)
       WHERE u.id = a.userId
       CREATE (u)-[:OWNS]->(a)`
    );
    
    // Verify data
    const stats = await session.run(
      `MATCH (u:User) RETURN count(u) as userCount
       UNION ALL
       MATCH (a:Account) RETURN count(a) as accountCount
       UNION ALL
       MATCH (t:Transaction) RETURN count(t) as transactionCount`
    );
    
    console.log('\n📊 Database Statistics:');
    console.log(`Users: ${stats.records[0].get('userCount')}`);
    console.log(`Accounts: ${stats.records[1].get('accountCount')}`);
    console.log(`Transactions: ${stats.records[2].get('transactionCount')}`);
    
    console.log('\n✨ Database seeding completed successfully!');
    
  } catch (error) {
    console.error('❌ Seeding failed:', error);
    throw error;
  } finally {
    await session.close();
    await driver.close();
  }
};

// Run seeding
seed().catch(console.error);