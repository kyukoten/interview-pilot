import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it } from "vitest"
import { ThemeProvider } from "../context/ThemeContext.jsx"
import ThemeToggle from "./ThemeToggle.jsx"

describe("ThemeToggle", () => {
    it("toggles data-theme and persists preference in localStorage", async () => {
        const user = userEvent.setup()
        render(
            <ThemeProvider>
                <ThemeToggle />
            </ThemeProvider>
        )

        const btn = screen.getByRole("button", { name: /switch to dark theme/i })
        expect(document.documentElement.getAttribute("data-theme")).toBe("light")

        await user.click(btn)
        expect(document.documentElement.getAttribute("data-theme")).toBe("dark")
        expect(localStorage.getItem("interviewpilot-theme")).toBe("dark")
        expect(screen.getByRole("button", { name: /switch to light theme/i })).toBeInTheDocument()

        await user.click(screen.getByRole("button", { name: /switch to light theme/i }))
        expect(document.documentElement.getAttribute("data-theme")).toBe("light")
        expect(localStorage.getItem("interviewpilot-theme")).toBe("light")
    })
})
