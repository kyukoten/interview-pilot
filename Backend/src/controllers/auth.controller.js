const userModel = require("../models/user.model")
const bcrypt = require("bcryptjs")
const jwt = require("jsonwebtoken")
const tokenBlacklistModel = require("../models/blacklist.model")
const { extractToken } = require("../middlewares/auth.middleware")

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

function getCookieOptions({ includeMaxAge = true } = {}) {
    const rawSameSite = (process.env.COOKIE_SAME_SITE || "lax").toLowerCase()
    const sameSite = [ "lax", "strict", "none" ].includes(rawSameSite) ? rawSameSite : "lax"
    const secure = sameSite === "none" || process.env.NODE_ENV === "production"

    const options = {
        httpOnly: true,
        sameSite,
        secure
    }

    if (includeMaxAge) {
        options.maxAge = 24 * 60 * 60 * 1000
    }

    return options
}

async function registerUserController(req, res) {
    const username = typeof req.body?.username === "string" ? req.body.username.trim() : ""
    const email = typeof req.body?.email === "string" ? req.body.email.trim().toLowerCase() : ""
    const password = typeof req.body?.password === "string" ? req.body.password : ""

    if (!username || !email || !password) {
        return res.status(400).json({
            message: "Please provide username, email and password"
        })
    }

    if (!EMAIL_REGEX.test(email)) {
        return res.status(400).json({
            message: "Please provide a valid email address"
        })
    }

    if (password.length < 6) {
        return res.status(400).json({
            message: "Password must be at least 6 characters long"
        })
    }

    const isUserAlreadyExists = await userModel.findOne({
        $or: [ { username }, { email } ]
    })

    if (isUserAlreadyExists) {
        return res.status(409).json({
            message: "Account already exists with this email address or username"
        })
    }

    const hash = await bcrypt.hash(password, 10)
    const user = await userModel.create({ username, email, password: hash })

    const token = jwt.sign(
        { id: user._id, username: user.username },
        process.env.JWT_SECRET,
        { expiresIn: "1d" }
    )

    res.cookie("token", token, getCookieOptions())
    res.status(201).json({
        message: "User registered successfully",
        token,
        user: { id: user._id, username: user.username, email: user.email }
    })
}

async function loginUserController(req, res) {
    const email = typeof req.body?.email === "string" ? req.body.email.trim().toLowerCase() : ""
    const password = typeof req.body?.password === "string" ? req.body.password : ""

    if (!email || !password) {
        return res.status(400).json({ message: "Email and password are required" })
    }

    const user = await userModel.findOne({ email })

    if (!user) {
        return res.status(400).json({ message: "Invalid email or password" })
    }

    const isPasswordValid = await bcrypt.compare(password, user.password)
    if (!isPasswordValid) {
        return res.status(400).json({ message: "Invalid email or password" })
    }

    const token = jwt.sign(
        { id: user._id, username: user.username },
        process.env.JWT_SECRET,
        { expiresIn: "1d" }
    )

    res.cookie("token", token, getCookieOptions())
    res.status(200).json({
        message: "User logged in successfully.",
        token,
        user: { id: user._id, username: user.username, email: user.email }
    })
}

async function logoutUserController(req, res) {
    const token = extractToken(req)
    if (token) {
        try {
            jwt.verify(token, process.env.JWT_SECRET)
            await tokenBlacklistModel.create({ token })
        } catch (err) {
            if (err.code !== 11000 && err.name !== "JsonWebTokenError" && err.name !== "TokenExpiredError") {
                throw err
            }
        }
    }
    res.clearCookie("token", getCookieOptions({ includeMaxAge: false }))
    res.status(200).json({ message: "User logged out successfully" })
}

async function getMeController(req, res) {
    const user = await userModel.findById(req.user.id)
    if (!user) {
        return res.status(404).json({ message: "User not found" })
    }
    res.status(200).json({
        message: "User details fetched successfully",
        user: { id: user._id, username: user.username, email: user.email }
    })
}

module.exports = {
    registerUserController,
    loginUserController,
    logoutUserController,
    getMeController
}
