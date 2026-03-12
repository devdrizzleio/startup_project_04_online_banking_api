import neo4j from 'neo4j-driver';

let driver;

const connectNeo4j = () => {
  const uri = process.env.NEO4J_URI;
  const user = process.env.NEO4J_USER;
  const password = process.env.NEO4J_PASSWORD;

  driver = neo4j.driver(uri, neo4j.auth.basic(user, password), {
    maxConnectionPoolSize: 50,
    connectionTimeout: 30000,
  });

  return driver;
};

const getDriver = () => {
  if (!driver) {
    throw new Error('Neo4j driver not initialized. Call connectNeo4j first.');
  }
  return driver;
};

const closeDriver = async () => {
  if (driver) {
    await driver.close();
  }
};

export { connectNeo4j, getDriver, closeDriver };