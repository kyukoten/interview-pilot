const express = require("express")
const cookieParser = require("cookie-parser")
const cors = require("cors")
const helmet = require("helmet")
const mongoose = require("mongoose")
const multer = require("multer")

const app = express()

if (process.env.NODE_ENV === "production") {
    app.set("trust proxy", 1)
}

app.use(helmet())
app.use(express.json({ limit: "1mb" }))
app.use(cookieParser())
app.use(cors({
    origin: process.env.FRONTEND_URL || "http://localhost:5173",
    credentials: true
}))

const authRouter = require("./routes/auth.routes")
const interviewRouter = require("./routes/interview.routes")

app.get("/api/health", (req, res) => {
    const dbReady = mongoose.connection.readyState === 1
    res.status(dbReady ? 200 : 503).json({
        status: dbReady ? "ok" : "degraded",
        db: dbReady ? "connected" : "disconnected"
    })
})

app.use("/api/auth", authRouter)
app.use("/api/interview", interviewRouter)

app.use((req, res) => {
    res.status(404).json({ message: "Route not found." })
})

app.use((err, req, res, _next) => {
    if (err instanceof multer.MulterError) {
        const message = err.code === "LIMIT_FILE_SIZE"
            ? "PDF file must be 5 MB or smaller."
            : err.message
        return res.status(400).json({ message })
    }

    if (err.message === "Only PDF files are allowed") {
        return res.status(400).json({ message: err.message })
    }

    if (err.name === "CastError") {
        return res.status(400).json({ message: "Invalid ID format." })
    }

    if (err.code === 11000) {
        return res.status(409).json({ message: "Resource already exists." })
    }

    console.error("Unhandled error:", err)
    const status = err.status || err.statusCode || 500
    const message = process.env.NODE_ENV === "production" && status >= 500
        ? "Internal server error."
        : (err.message || "Internal server error.")

    return res.status(status).json({ message })
})

module.exports = app
