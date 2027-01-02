import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { MemoryRouter, Route, Routes } from "react-router"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { ThemeProvider } from "../../../context/ThemeContext.jsx"
import Interview from "./Interview.jsx"

const mockRemovePracticeAttempt = vi.fn()
const mockToggleRoadmapItem = vi.fn()

let mockReport = null

vi.mock("../hooks/useInterview.js", () => ({
    useInterview: () => ({
        report: mockReport,
        loadingReport: false,
        downloadingPdf: false,
        reportError: "",
        pdfError: "",
        getResumePdf: vi.fn(),
        recordPracticeAttempt: vi.fn(),
        removePracticeAttempt: mockRemovePracticeAttempt,
        toggleRoadmapItem: mockToggleRoadmapItem
    })
}))

function renderInterview() {
    return render(
        <ThemeProvider>
            <MemoryRouter initialEntries={[ "/interview/rep1" ]}>
                <Routes>
                    <Route path="/interview/:interviewId" element={<Interview />} />
                </Routes>
            </MemoryRouter>
        </ThemeProvider>
    )
}

describe("Interview workspace", () => {
    beforeEach(() => {
        mockRemovePracticeAttempt.mockClear()
        mockToggleRoadmapItem.mockClear()
        delete window.SpeechRecognition
        delete window.webkitSpeechRecognition

        mockReport = {
            _id: "rep1",
            title: "Full-Stack Engineer",
            matchScore: 78,
            createdAt: "2027-01-01T00:00:00.000Z",
            jobDescription: "React and Node.js",
            technicalQuestions: [
                {
                    question: "How does the Node.js event loop work?",
                    intention: "Check runtime fundamentals",
                    answer: "Timers, pending callbacks, poll, check, close."
                }
            ],
            behavioralQuestions: [],
            skillGaps: [ { skill: "Redis", severity: "medium" } ],
            preparationPlan: [
                { day: 1, focus: "Core Node", tasks: [ "Review libuv phases" ] }
            ],
            completedRoadmapTasks: [],
            practiceAttempts: []
        }
    })

    it("shows Practice & grade before Model answer and drives recorder states cleanly", async () => {
        const user = userEvent.setup()
        renderInterview()

        const practiceTab = screen.getByRole("button", { name: /practice & grade/i })
        expect(practiceTab.className).toContain("q-card__tab-btn--active")

        // idle -> recording -> paused -> resume -> finished -> start over
        await user.click(screen.getByRole("button", { name: /start timer/i }))
        expect(screen.getByRole("button", { name: /^pause$/i })).toBeInTheDocument()
        expect(screen.getByRole("button", { name: /^done$/i })).toBeInTheDocument()
        expect(screen.getByRole("button", { name: /start over/i })).toBeInTheDocument()
        expect(screen.getByRole("button", { name: /grade with ai/i })).toBeDisabled()

        await user.click(screen.getByRole("button", { name: /^pause$/i }))
        expect(screen.getByRole("button", { name: /^resume$/i })).toBeInTheDocument()

        await user.click(screen.getByRole("button", { name: /^resume$/i }))
        expect(screen.getByRole("button", { name: /^pause$/i })).toBeInTheDocument()

        await user.click(screen.getByRole("button", { name: /^done$/i }))
        expect(screen.queryByRole("button", { name: /^resume$/i })).not.toBeInTheDocument()
        expect(screen.queryByRole("button", { name: /start timer/i })).not.toBeInTheDocument()
        expect(screen.getByRole("button", { name: /start over/i })).toBeInTheDocument()
        expect(screen.getByRole("button", { name: /grade with ai/i })).toBeEnabled()

        await user.click(screen.getByRole("button", { name: /start over/i }))
        expect(screen.getByRole("button", { name: /start timer/i })).toBeInTheDocument()
    })

    it("clears persisted practice attempt when clicking Start over on a saved attempt", async () => {
        const user = userEvent.setup()
        mockReport.practiceAttempts = [
            {
                questionType: "technical",
                questionIndex: 0,
                question: "How does the Node.js event loop work?",
                userAnswer: "Saved answer",
                durationSeconds: 18,
                evaluation: {
                    score: 75,
                    feedback: "Good start",
                    starChecklist: { situation: true, task: true, action: true, result: false },
                    strengths: [ "Clear" ],
                    improvements: [ "Add metrics" ],
                    improvedAnswer: "Better answer"
                }
            }
        ]
        renderInterview()

        expect(screen.getByText("Saved answer")).toBeInTheDocument()
        await user.click(screen.getByRole("button", { name: /start over/i }))
        expect(mockRemovePracticeAttempt).toHaveBeenCalledWith("rep1", "technical", 0)
    })

    it("toggles study roadmap checkbox and persists state", async () => {
        const user = userEvent.setup()
        renderInterview()

        await user.click(screen.getByRole("button", { name: /study roadmap/i }))
        const checkbox = screen.getByRole("checkbox", { name: /review libuv phases/i })
        expect(checkbox).not.toBeChecked()

        await user.click(checkbox)
        expect(mockToggleRoadmapItem).toHaveBeenCalledWith("rep1", "1-0", true)
    })
})
