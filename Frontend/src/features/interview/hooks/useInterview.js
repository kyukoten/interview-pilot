import {
    getAllInterviewReports,
    generateInterviewReport,
    getInterviewReportById,
    deleteInterviewReport,
    deletePracticeAttempt,
    toggleRoadmapTask,
    generateResumePdf
} from "../services/interview.api"
import { useCallback, useContext, useEffect } from "react"
import { InterviewContext } from "../interviewContext"
import { useParams } from "react-router"

export const useInterview = () => {
    const context = useContext(InterviewContext)
    const { interviewId } = useParams()

    if (!context) {
        throw new Error("useInterview must be used within an InterviewProvider")
    }

    const {
        generating, setGenerating,
        loadingReports, setLoadingReports,
        loadingReport, setLoadingReport,
        downloadingPdf, setDownloadingPdf,
        reportError, setReportError,
        pdfError, setPdfError,
        report, setReport,
        reports, setReports
    } = context

    const generateReport = async ({ jobDescription, selfDescription, resumeFile }) => {
        setGenerating(true)
        setReportError("")
        let response = null
        try {
            response = await generateInterviewReport({ jobDescription, selfDescription, resumeFile })
            if (response?.interviewReport) {
                setReport(response.interviewReport)
            }
        } catch (error) {
            console.error("Error generating report:", error)
            throw error
        } finally {
            setGenerating(false)
        }

        return response?.interviewReport
    }

    const getReportById = useCallback(async (id) => {
        setLoadingReport(true)
        setReportError("")
        setPdfError("")
        setReport(null)
        let response = null
        try {
            response = await getInterviewReportById(id)
            if (response?.interviewReport) {
                setReport(response.interviewReport)
            } else {
                setReportError("Interview report not found.")
            }
        } catch (error) {
            const msg = error.response?.data?.message || error.message || "Failed to load interview report."
            setReportError(msg)
        } finally {
            setLoadingReport(false)
        }
        return response?.interviewReport
    }, [ setLoadingReport, setPdfError, setReport, setReportError ])

    const getReports = useCallback(async () => {
        setLoadingReports(true)
        let response = null
        try {
            response = await getAllInterviewReports()
            if (response?.interviewReports) {
                setReports(response.interviewReports)
            }
        } catch (error) {
            console.error("Error fetching all reports:", error)
        } finally {
            setLoadingReports(false)
        }

        return response?.interviewReports
    }, [ setLoadingReports, setReports ])

    const deleteReport = async (id) => {
        await deleteInterviewReport(id)
        setReports(prev => prev.filter(r => r._id !== id))
        setReport(prev => (prev?._id === id ? null : prev))
    }

    const recordPracticeAttempt = useCallback((attempt) => {
        if (!attempt) return
        setReport(prev => {
            if (!prev) return prev
            const existing = Array.isArray(prev.practiceAttempts) ? [ ...prev.practiceAttempts ] : []
            const idx = existing.findIndex(
                a => a.questionType === attempt.questionType && a.questionIndex === attempt.questionIndex
            )
            if (idx >= 0) {
                existing[idx] = attempt
            } else {
                existing.push(attempt)
            }
            return { ...prev, practiceAttempts: existing }
        })
    }, [ setReport ])

    const removePracticeAttempt = useCallback(async (id, questionType, questionIndex) => {
        setReport(prev => {
            if (!prev) return prev
            const filtered = (Array.isArray(prev.practiceAttempts) ? prev.practiceAttempts : []).filter(
                a => !(a.questionType === questionType && a.questionIndex === questionIndex)
            )
            return { ...prev, practiceAttempts: filtered }
        })

        try {
            await deletePracticeAttempt({ interviewId: id, questionType, questionIndex })
        } catch (err) {
            console.error("Failed to clear saved practice attempt:", err)
        }
    }, [ setReport ])

    const toggleRoadmapItem = useCallback(async (id, taskKey, completed) => {
        setReport(prev => {
            if (!prev) return prev
            const current = new Set(Array.isArray(prev.completedRoadmapTasks) ? prev.completedRoadmapTasks : [])
            if (completed) current.add(taskKey)
            else current.delete(taskKey)
            return { ...prev, completedRoadmapTasks: [ ...current ] }
        })

        try {
            const data = await toggleRoadmapTask({ interviewId: id, taskKey, completed })
            if (Array.isArray(data?.completedRoadmapTasks)) {
                setReport(prev => (prev && prev._id === id
                    ? { ...prev, completedRoadmapTasks: data.completedRoadmapTasks }
                    : prev))
            }
        } catch (err) {
            // Revert optimistic toggle on error
            setReport(prev => {
                if (!prev) return prev
                const current = new Set(Array.isArray(prev.completedRoadmapTasks) ? prev.completedRoadmapTasks : [])
                if (completed) current.delete(taskKey)
                else current.add(taskKey)
                return { ...prev, completedRoadmapTasks: [ ...current ] }
            })
            throw err
        }
    }, [ setReport ])

    const getResumePdf = async (interviewReportId, { refresh = false } = {}) => {
        setDownloadingPdf(true)
        setPdfError("")
        let url = null
        let link = null
        try {
            const blobData = await generateResumePdf({ interviewReportId, refresh })
            url = window.URL.createObjectURL(new Blob([ blobData ], { type: "application/pdf" }))
            link = document.createElement("a")
            link.href = url
            link.setAttribute("download", `resume_${interviewReportId}.pdf`)
            document.body.appendChild(link)
            link.click()
            setReport(prev => (prev && prev._id === interviewReportId
                ? { ...prev, cachedResumeUpdatedAt: new Date().toISOString() }
                : prev))
        } catch (error) {
            let msg = "Failed to download tailored resume PDF. Please try again."
            if (error.response?.data instanceof Blob) {
                try {
                    const text = await error.response.data.text()
                    const parsed = JSON.parse(text)
                    if (parsed?.message) msg = parsed.message
                } catch {
                    // keep default message
                }
            } else if (error.response?.data?.message) {
                msg = error.response.data.message
            }
            setPdfError(msg)
        } finally {
            if (link && link.parentNode) {
                link.parentNode.removeChild(link)
            }
            if (url) {
                window.URL.revokeObjectURL(url)
            }
            setDownloadingPdf(false)
        }
    }

    useEffect(() => {
        if (interviewId) {
            getReportById(interviewId)
        } else {
            getReports()
        }
    }, [ interviewId, getReportById, getReports ])

    return {
        generating,
        loadingReports,
        loadingReport,
        downloadingPdf,
        reportError,
        pdfError,
        report,
        reports,
        generateReport,
        getReportById,
        getReports,
        deleteReport,
        recordPracticeAttempt,
        removePracticeAttempt,
        toggleRoadmapItem,
        getResumePdf
    }
}
