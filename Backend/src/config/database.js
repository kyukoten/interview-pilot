const mongoose = require("mongoose")

async function connectToDB() {
    const uri = process.env.MONGODB_URI || process.env.MONGO_URI
    if (!uri) {
        throw new Error("MONGODB_URI is not configured")
    }

    await mongoose.connect(uri)
    console.log("Connected to Database")
}

module.exports = connectToDB
