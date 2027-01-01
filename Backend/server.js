require("dotenv").config()

const missingEnv = []
if (!process.env.MONGODB_URI && !process.env.MONGO_URI) {
    missingEnv.push("MONGODB_URI")
}
if (!process.env.JWT_SECRET) {
    missingEnv.push("JWT_SECRET")
}

if (missingEnv.length > 0) {
    console.error(`Missing required environment variables: ${missingEnv.join(", ")}`)
    process.exit(1)
}

if (!process.env.GEMINI_API_KEY && !process.env.GOOGLE_GENAI_API_KEY) {
    console.warn("Warning: GEMINI_API_KEY is not set. AI endpoints will fail until it is configured.")
}

const app = require("./src/app")
const connectToDB = require("./src/config/database")

const PORT = process.env.PORT || 3000

async function startServer() {
    try {
        await connectToDB()
        app.listen(PORT, () => {
            console.log(`Server is running on port ${PORT}`)
        })
    } catch (err) {
        console.error("Failed to start server:", err.message || err)
        process.exit(1)
    }
}

startServer()
