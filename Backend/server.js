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
const { closeSharedBrowser } = require("./src/services/ai.service")

const PORT = process.env.PORT || 3000

async function startServer() {
    try {
        await connectToDB()
        const server = app.listen(PORT, () => {
            console.log(`Server is running on port ${PORT}`)
        })

        const shutdown = async (signal) => {
            console.log(`Received ${signal}, shutting down gracefully...`)
            await closeSharedBrowser()
            server.close(() => process.exit(0))
            setTimeout(() => process.exit(0), 5000).unref()
        }

        process.once("SIGINT", () => shutdown("SIGINT"))
        process.once("SIGTERM", () => shutdown("SIGTERM"))
    } catch (err) {
        console.error("Failed to start server:", err.message || err)
        process.exit(1)
    }
}

startServer()
