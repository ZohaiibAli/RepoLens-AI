const mongoose = require("mongoose");

const connectDB = async () => {
    try {
        // MONGO_DB_NAME overrides the database in the URI, e.g. to keep tests isolated.
        const options = process.env.MONGO_DB_NAME ? { dbName: process.env.MONGO_DB_NAME } : {};
        const conn = await mongoose.connect(process.env.MONGO_URI, options);

        console.log(`MongoDB Connected: ${conn.connection.host}`);
    } catch (error) {
        console.error(error.message);

        // Vercel serverless environment mein process exit avoid karna better hai
        // process.exit(1);
    }
};

module.exports = connectDB;