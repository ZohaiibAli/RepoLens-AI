const mongoose = require("mongoose");

const connectDB = async () => {
    try {
        const conn = await mongoose.connect(process.env.MONGO_URI);

        console.log(`MongoDB Connected: ${conn.connection.host}`);
    } catch (error) {
        console.error(error.message);

        // Vercel serverless environment mein process exit avoid karna better hai
        // process.exit(1);
    }
};

module.exports = connectDB;