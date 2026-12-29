const env = require("./env");
const mongoose = require("mongoose");
const { startLocalMongod } = require("../utils/localMongod");
const { allowCustomersWithoutEmail } = require("../utils/customerEmailIndex");

mongoose.connection.on("disconnected", () => {
  console.warn("MongoDB disconnected. Mongoose will attempt to reconnect.");
});

mongoose.connection.on("reconnected", () => {
  console.log("MongoDB reconnected successfully");
});

// Throws on failure so the caller can decide whether to retry.
async function connectDB() {
  let uri = process.env.MONGODB_URI || env.mongodbUri;

  if (!uri) {
    throw new Error("MONGODB_URI is not set and no fallback URI is configured");
  }

  if (uri === "memory") {
    uri = await startLocalMongod();
    console.log("Using local embedded MongoDB (development)");
  }

  const conn = await mongoose.connect(uri, {
    serverSelectionTimeoutMS: 10000,
    socketTimeoutMS: 45000,
  });
  await allowCustomersWithoutEmail();
  console.log(`MongoDB connected successfully: ${conn.connection.host}/${conn.connection.name}`);
}

module.exports = connectDB;
