const fs = require('fs');
const path = require('path');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');

let mongoServer;

function resolveCachedMongodBinary() {
  if (process.env.MONGOMS_SYSTEM_BINARY) return;
  const cacheDir = path.join(__dirname, '../node_modules/.cache/mongodb-memory-server');
  if (!fs.existsSync(cacheDir)) return;
  const entries = fs.readdirSync(cacheDir);
  const bin = entries.find((name) => name.startsWith('mongod-'));
  if (bin) {
    process.env.MONGOMS_SYSTEM_BINARY = path.join(cacheDir, bin);
  }
}

async function connectTestDB() {
  resolveCachedMongodBinary();
  mongoServer = await MongoMemoryServer.create();
  const uri = mongoServer.getUri();
  await mongoose.connect(uri);
}

async function clearTestDB() {
  const collections = mongoose.connection.collections;
  for (const key of Object.keys(collections)) {
    await collections[key].deleteMany({});
  }
}

async function closeTestDB() {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.connection.dropDatabase();
    await mongoose.connection.close();
  }
  if (mongoServer) {
    await mongoServer.stop();
    mongoServer = null;
  }
}

module.exports = {
  connectTestDB,
  clearTestDB,
  closeTestDB
};
