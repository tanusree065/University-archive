const mongoose = require('mongoose');
const dns = require('dns');

const connectDB = async () => {
  const uri = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/university-archive';
  
  if (uri.startsWith('mongodb+srv')) {
    try {
      dns.setServers(['8.8.8.8', '8.8.4.4']);
    } catch (dnsErr) {
      console.warn(`Failed to set DNS servers: ${dnsErr.message}`);
    }
  }

  const maskedUri = uri.replace(/\/\/([^:]+):([^@]+)@/, '//***:***@');

  try {
    console.log(`Connecting to MongoDB at ${maskedUri}...`);
    
    const conn = await mongoose.connect(uri, {
      serverSelectionTimeoutMS: 5000
    });
    console.log(`MongoDB Connected: ${conn.connection.host}`);
  } catch (error) {
    console.warn(`MongoDB connection failed: ${error.message}`);
    console.log('Attempting to launch in-memory MongoDB server fallback...');
    
    try {
      
      const { MongoMemoryServer } = require('mongodb-memory-server');
      const mongoMS = await MongoMemoryServer.create();
      const memoryUri = mongoMS.getUri();
      
      console.log(`Starting in-memory DB at URI: ${memoryUri}`);
      const conn = await mongoose.connect(memoryUri);
      console.log(`MongoDB Connected (In-Memory Database): ${conn.connection.host}`);
    } catch (memError) {
      console.error(`MongoDB In-Memory fallback failed: ${memError.message}`);
      console.error('Please ensure a local MongoDB server is running on port 27017 or that mongodb-memory-server is installed.');
      process.exit(1);
    }
  }
};

module.exports = connectDB;
