const mongoose = require("mongoose");
const Customer = require("../models/Customer");

const OLD_INDEX = "email_1_shopId_1";
const ALREADY_GONE = [26, 27]; // NamespaceNotFound, IndexNotFound

// Databases made by older versions allow only one customer without an email.
async function allowCustomersWithoutEmail() {
  try {
    await mongoose.connection.collection("customers").dropIndex(OLD_INDEX);
  } catch (error) {
    if (ALREADY_GONE.includes(error.code)) return;
    throw error;
  }
  await Customer.createIndexes();
}

module.exports = { allowCustomersWithoutEmail };
