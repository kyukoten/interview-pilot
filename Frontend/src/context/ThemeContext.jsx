import { useEffect, useState } from "react"
import { ThemeContext } from "./themeContext"

const STORAGE_KEY = "interviewpilot-theme"

function getInitialTheme() {
    try {
        const stored = localStorage.getItem(STORAGE_KEY)
        if (stored === "light" || stored === "dark") return stored
    } catch {
        // ignore storage errors
    }
    if (typeof window !== "undefined" && window.matchMedia?.("(prefers-color-scheme: dark)").matches) {
        return "dark"
    }
    return "light"
}

export const ThemeProvider = ({ children }) => {
    const [ theme, setTheme ] = useState(getInitialTheme)

    useEffect(() => {
        document.documentElement.setAttribute("data-theme", theme)
        try {
            localStorage.setItem(STORAGE_KEY, theme)
        } catch {
            // ignore storage errors
        }
    }, [ theme ])

    const toggleTheme = () => {
        setTheme(prev => (prev === "dark" ? "light" : "dark"))
    }

    return (
        <ThemeContext.Provider value={{ theme, toggleTheme }}>
            {children}
        </ThemeContext.Provider>
    )
}
