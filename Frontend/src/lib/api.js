import axios from "axios"

const TOKEN_STORAGE_KEY = "interviewpilot-token"

export function getStoredToken() {
    try {
        return localStorage.getItem(TOKEN_STORAGE_KEY)
    } catch {
        return null
    }
}

export function setStoredToken(token) {
    try {
        if (token) {
            localStorage.setItem(TOKEN_STORAGE_KEY, token)
        } else {
            localStorage.removeItem(TOKEN_STORAGE_KEY)
        }
    } catch {
        // ignore storage errors
    }
}

export function clearStoredToken() {
    setStoredToken(null)
}

export const api = axios.create({
    baseURL: import.meta.env.VITE_API_URL || "http://localhost:3000",
    withCredentials: true
})

api.interceptors.request.use((config) => {
    const token = getStoredToken()
    if (token) {
        config.headers = config.headers || {}
        config.headers.Authorization = `Bearer ${token}`
    }
    return config
})
