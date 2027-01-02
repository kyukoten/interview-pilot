const jwt = require("jsonwebtoken")
const tokenBlacklistModel = require("../models/blacklist.model")

function extractToken(req) {
    const authHeader = req.headers?.authorization
    if (typeof authHeader === "string" && authHeader.startsWith("Bearer ")) {
        const bearer = authHeader.slice(7).trim()
        if (bearer) return bearer
    }
    return req.cookies?.token || null
}

async function authUser(req, res, next) {
    const token = extractToken(req)

    if (!token) {
        return res.status(401).json({
            message: "Token not provided."
        })
    }

    let decoded
    try {
        decoded = jwt.verify(token, process.env.JWT_SECRET)
    } catch {
        return res.status(401).json({
            message: "Invalid token."
        })
    }

    const isTokenBlacklisted = await tokenBlacklistModel.exists({ token })

    if (isTokenBlacklisted) {
        return res.status(401).json({
            message: "Token has been revoked."
        })
    }

    req.user = decoded
    next()
}

module.exports = { authUser, extractToken }
