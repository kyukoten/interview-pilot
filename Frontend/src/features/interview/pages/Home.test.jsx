import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { MemoryRouter } from "react-router"
import { describe, expect, it, vi } from "vitest"
import { ThemeProvider } from "../../../context/ThemeContext.jsx"
import Home from "./Home.jsx"

const mockDeleteReport = vi.fn().mockResolvedValue(undefined)

vi.mock("../hooks/useInterview.js", () => ({
    useInterview: () => ({
        generating: false,
        loadingReports: false,
        generateReport: vi.fn(),
        deleteReport: mockDeleteReport,
        reports: [
            { _id: "rep1", title: "Frontend Engineer", matchScore: 86, createdAt: "2027-01-01T00:00:00.000Z" }
        ]
    })
}))

vi.mock("../../auth/hooks/useAuth.js", () => ({
    useAuth: () => ({
        user: { username: "alex" },
        handleLogout: vi.fn()
    })
}))

describe("Home delete confirmation modal", () => {
    it("opens themed confirmation modal and deletes only after confirming", async () => {
        const user = userEvent.setup()
        render(
            <ThemeProvider>
                <MemoryRouter>
                    <Home />
                </MemoryRouter>
            </ThemeProvider>
        )

        const deleteButtons = screen.getAllByRole("button", { name: /delete frontend engineer/i })
        await user.click(deleteButtons[0])

        expect(screen.getByRole("dialog")).toBeInTheDocument()
        expect(screen.getByText(/delete interview plan\?/i)).toBeInTheDocument()

        await user.click(screen.getByRole("button", { name: /^cancel$/i }))
        expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
        expect(mockDeleteReport).not.toHaveBeenCalled()

        await user.click(deleteButtons[0])
        await user.click(screen.getByRole("button", { name: /^delete$/i }))
        expect(mockDeleteReport).toHaveBeenCalledWith("rep1")
    })
})
