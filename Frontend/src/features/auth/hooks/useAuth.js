import { useContext } from "react"
import { AuthContext } from "../authContext"
import { login, register, logout } from "../services/auth.api"
import { setStoredToken, clearStoredToken } from "../../../lib/api"

export const useAuth = () => {
    const { user, setUser, loading } = useContext(AuthContext)

    const handleLogin = async ({ email, password }) => {
        try {
            const data = await login({ email, password })
            if (data?.user) {
                if (data.token) setStoredToken(data.token)
                setUser(data.user)
                return { success: true }
            }
            throw new Error("Login failed. Please check credentials.")
        } catch (err) {
            const errorMsg = err.response?.data?.message || err.message || "Invalid email or password"
            throw new Error(errorMsg)
        }
    }

    const handleRegister = async ({ username, email, password }) => {
        try {
            const data = await register({ username, email, password })
            if (data?.user) {
                if (data.token) setStoredToken(data.token)
                setUser(data.user)
                return { success: true }
            }
            throw new Error("Registration failed. Please try again.")
        } catch (err) {
            const errorMsg = err.response?.data?.message || err.message || "Registration failed"
            throw new Error(errorMsg)
        }
    }

    const handleLogout = async () => {
        try {
            await logout()
        } catch (err) {
            console.error("Logout error:", err)
        } finally {
            clearStoredToken()
            setUser(null)
        }
    }

    return { user, loading, handleRegister, handleLogin, handleLogout }
}
