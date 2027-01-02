const mongoose = require("mongoose")
const pdfParse = require("pdf-parse")
const {
    generateInterviewReport,
    generateResumeData,
    generateResumePdf,
    evaluateCandidateAnswer,
    resumeDataSchema
} = require("../services/ai.service")
const interviewReportModel = require("../models/interviewReport.model")

const MAX_JD_LENGTH = 5000
const MIN_JD_LENGTH = 20
const MIN_SELF_DESC_LENGTH = 15
const MAX_SELF_DESC_LENGTH = 5000
const MAX_QUESTION_LENGTH = 2000
const MAX_ANSWER_LENGTH = 10000

/**
 * @description Controller to generate interview report based on user self description, resume and job description.
 */
async function generateInterViewReportController(req, res) {
    try {
        let resumeText = ""
        if (req.file && req.file.buffer) {
            try {
                const parsed = await (new pdfParse.PDFParse(Uint8Array.from(req.file.buffer))).getText()
                resumeText = (parsed.text || "").trim()
            } catch (pdfErr) {
                console.warn("Failed to parse PDF:", pdfErr.message)
                return res.status(400).json({
                    message: "Could not read text from the uploaded PDF. Please upload a valid text-based PDF or use the self-description field."
                })
            }
        }

        const jobDescription = typeof req.body?.jobDescription === "string" ? req.body.jobDescription.trim() : ""
        const selfDescription = typeof req.body?.selfDescription === "string" ? req.body.selfDescription.trim() : ""

        if (jobDescription.length < MIN_JD_LENGTH || jobDescription.length > MAX_JD_LENGTH) {
            return res.status(400).json({
                message: `Job description must be between ${MIN_JD_LENGTH} and ${MAX_JD_LENGTH} characters.`
            })
        }

        if (selfDescription.length > MAX_SELF_DESC_LENGTH) {
            return res.status(400).json({
                message: `Self description must be ${MAX_SELF_DESC_LENGTH} characters or fewer.`
            })
        }

        if (!resumeText && selfDescription.length < MIN_SELF_DESC_LENGTH) {
            return res.status(400).json({
                message: "Please upload a readable PDF resume or provide a self-description (at least 15 characters)."
            })
        }

        const interViewReportByAi = await generateInterviewReport({
            resume: resumeText,
            selfDescription,
            jobDescription
        })

        const interviewReport = await interviewReportModel.create({
            user: req.user.id,
            resume: resumeText,
            selfDescription,
            jobDescription,
            ...interViewReportByAi
        })

        res.status(201).json({
            message: "Interview report generated successfully.",
            interviewReport
        })
    } catch (err) {
        console.error("Error generating interview report:", err)
        res.status(500).json({
            message: err.message || "Failed to generate interview report. Please check API connection."
        })
    }
}

/**
 * @description Controller to get interview report by interviewId.
 */
async function getInterviewReportByIdController(req, res) {
    try {
        const { interviewId } = req.params

        if (!mongoose.Types.ObjectId.isValid(interviewId)) {
            return res.status(400).json({
                message: "Invalid interview report ID."
            })
        }

        const interviewReport = await interviewReportModel.findOne({ _id: interviewId, user: req.user.id })

        if (!interviewReport) {
            return res.status(404).json({
                message: "Interview report not found."
            })
        }

        res.status(200).json({
            message: "Interview report fetched successfully.",
            interviewReport
        })
    } catch (err) {
        console.error("Error getting interview report:", err)
        res.status(500).json({
            message: err.message || "Failed to fetch interview report."
        })
    }
}

/**
 * @description Controller to get all interview reports of logged in user.
 */
async function getAllInterviewReportsController(req, res) {
    try {
        const rawLimit = Number.parseInt(req.query?.limit, 10)
        const rawPage = Number.parseInt(req.query?.page, 10)
        const limit = Number.isFinite(rawLimit) && rawLimit > 0 ? Math.min(rawLimit, 100) : 50
        const page = Number.isFinite(rawPage) && rawPage > 0 ? rawPage : 1
        const skip = (page - 1) * limit

        const query = interviewReportModel
            .find({ user: req.user.id })
            .sort({ createdAt: -1 })
            .select("-resume -selfDescription -jobDescription -__v -technicalQuestions -behavioralQuestions -skillGaps -preparationPlan -cachedResumeData -practiceAttempts -completedRoadmapTasks")

        const interviewReports = typeof query.skip === "function"
            ? await query.skip(skip).limit(limit)
            : await query

        res.status(200).json({
            message: "Interview reports fetched successfully.",
            interviewReports,
            pagination: { page, limit }
        })
    } catch (err) {
        console.error("Error getting all interview reports:", err)
        res.status(500).json({
            message: err.message || "Failed to fetch interview reports."
        })
    }
}

/**
 * @description Controller to toggle completion state of a study roadmap task.
 */
async function toggleRoadmapTaskController(req, res) {
    try {
        const { interviewId } = req.params
        const taskKey = typeof req.body?.taskKey === "string" ? req.body.taskKey.trim() : ""
        const completed = Boolean(req.body?.completed)

        if (!mongoose.Types.ObjectId.isValid(interviewId)) {
            return res.status(400).json({ message: "Invalid interview report ID." })
        }

        if (!/^\d{1,3}-\d{1,3}$/.test(taskKey)) {
            return res.status(400).json({ message: "Invalid roadmap task key." })
        }

        const report = await interviewReportModel.findOne({ _id: interviewId, user: req.user.id })
        if (!report) {
            return res.status(404).json({ message: "Interview report not found." })
        }

        const current = new Set(Array.isArray(report.completedRoadmapTasks) ? report.completedRoadmapTasks : [])
        if (completed) {
            current.add(taskKey)
        } else {
            current.delete(taskKey)
        }

        report.completedRoadmapTasks = [ ...current ]
        await report.save()

        res.status(200).json({
            message: "Roadmap progress updated.",
            completedRoadmapTasks: report.completedRoadmapTasks
        })
    } catch (err) {
        console.error("Error updating roadmap task:", err)
        res.status(500).json({ message: err.message || "Failed to update roadmap task." })
    }
}

/**
 * @description Controller to generate resume PDF based on user self description, resume and job description.
 *              Uses cached structured resume data when available unless ?refresh=true is provided.
 */
async function generateResumePdfController(req, res) {
    try {
        const { interviewReportId } = req.params
        const forceRefresh = req.query?.refresh === "true"

        if (!mongoose.Types.ObjectId.isValid(interviewReportId)) {
            return res.status(400).json({
                message: "Invalid interview report ID."
            })
        }

        const interviewReport = await interviewReportModel.findOne({ _id: interviewReportId, user: req.user.id })

        if (!interviewReport) {
            return res.status(404).json({
                message: "Interview report not found."
            })
        }

        const { resume, jobDescription, selfDescription, cachedResumeData } = interviewReport
        const useCache = !forceRefresh && cachedResumeData && typeof cachedResumeData === "object"

        const result = await generateResumePdf({
            resume,
            jobDescription,
            selfDescription,
            cachedData: useCache ? cachedResumeData : null
        })

        // Support both { pdfBuffer, resumeData } and raw Buffer (for simple mocks)
        const pdfBuffer = Buffer.isBuffer(result) ? result : result.pdfBuffer
        const resumeData = Buffer.isBuffer(result) ? null : result.resumeData

        if (!useCache && resumeData) {
            interviewReport.cachedResumeData = resumeData
            interviewReport.cachedResumeUpdatedAt = new Date()
            await interviewReport.save()
        }

        res.set({
            "Content-Type": "application/pdf",
            "Content-Disposition": `attachment; filename="resume_${interviewReportId}.pdf"`,
            "X-Resume-Cache": useCache ? "HIT" : "MISS"
        })

        res.send(pdfBuffer)
    } catch (err) {
        console.error("Error generating resume PDF:", err)
        res.status(500).json({
            message: err.message || "Failed to generate resume PDF."
        })
    }
}

/**
 * @description Controller to delete a single interview report owned by the logged in user.
 */
async function deleteInterviewReportController(req, res) {
    try {
        const { interviewId } = req.params

        if (!mongoose.Types.ObjectId.isValid(interviewId)) {
            return res.status(400).json({
                message: "Invalid interview report ID."
            })
        }

        const deleted = await interviewReportModel.findOneAndDelete({ _id: interviewId, user: req.user.id })

        if (!deleted) {
            return res.status(404).json({
                message: "Interview report not found."
            })
        }

        res.status(200).json({
            message: "Interview report deleted successfully.",
            deletedId: interviewId
        })
    } catch (err) {
        console.error("Error deleting interview report:", err)
        res.status(500).json({
            message: err.message || "Failed to delete interview report."
        })
    }
}

/**
 * @description Controller to evaluate a candidate's practiced answer using STAR criteria.
 *              Persists the attempt on the report when interviewReportId & questionIndex are provided.
 */
async function evaluateAnswerController(req, res) {
    try {
        const question = typeof req.body?.question === "string" ? req.body.question.trim() : ""
        const userAnswer = typeof req.body?.userAnswer === "string" ? req.body.userAnswer.trim() : ""
        const jobDescription = typeof req.body?.jobDescription === "string" ? req.body.jobDescription.trim().slice(0, MAX_JD_LENGTH) : ""
        const questionType = req.body?.questionType === "behavioral" ? "behavioral" : "technical"
        const interviewReportId = typeof req.body?.interviewReportId === "string" ? req.body.interviewReportId.trim() : ""
        const questionIndex = Number.isInteger(req.body?.questionIndex) ? req.body.questionIndex : null
        const durationSeconds = Number.isFinite(req.body?.durationSeconds) && req.body.durationSeconds >= 0
            ? Math.round(req.body.durationSeconds)
            : 0

        if (!question || !userAnswer) {
            return res.status(400).json({
                message: "Both question and your answer are required for evaluation."
            })
        }

        if (question.length > MAX_QUESTION_LENGTH) {
            return res.status(400).json({
                message: `Question must be ${MAX_QUESTION_LENGTH} characters or fewer.`
            })
        }

        if (userAnswer.length > MAX_ANSWER_LENGTH) {
            return res.status(400).json({
                message: `Answer must be ${MAX_ANSWER_LENGTH} characters or fewer.`
            })
        }

        const evaluation = await evaluateCandidateAnswer({
            question,
            userAnswer,
            questionType,
            jobDescription
        })

        let savedAttempt = null
        if (interviewReportId && questionIndex !== null && mongoose.Types.ObjectId.isValid(interviewReportId)) {
            const report = await interviewReportModel.findOne({ _id: interviewReportId, user: req.user.id })
            if (report) {
                const attempt = {
                    questionType,
                    questionIndex,
                    question,
                    userAnswer,
                    durationSeconds,
                    evaluation,
                    practicedAt: new Date()
                }
                if (!Array.isArray(report.practiceAttempts)) {
                    report.practiceAttempts = []
                }
                const existingIdx = report.practiceAttempts.findIndex(
                    a => a.questionType === questionType && a.questionIndex === questionIndex
                )
                if (existingIdx >= 0) {
                    report.practiceAttempts[existingIdx] = attempt
                } else {
                    report.practiceAttempts.push(attempt)
                }
                await report.save()
                savedAttempt = attempt
            }
        }

        res.status(200).json({
            message: "Answer evaluated successfully.",
            evaluation,
            savedAttempt
        })
    } catch (err) {
        console.error("Evaluation error:", err)
        res.status(500).json({
            message: err.message || "Failed to evaluate answer. Please try again."
        })
    }
}

/**
 * @description Controller to fetch cached structured resume data for the editable preview tab.
 */
async function getResumeDraftController(req, res) {
    try {
        const { interviewReportId } = req.params

        if (!mongoose.Types.ObjectId.isValid(interviewReportId)) {
            return res.status(400).json({ message: "Invalid interview report ID." })
        }

        const interviewReport = await interviewReportModel
            .findOne({ _id: interviewReportId, user: req.user.id })
            .select("cachedResumeData cachedResumeUpdatedAt")

        if (!interviewReport) {
            return res.status(404).json({ message: "Interview report not found." })
        }

        res.status(200).json({
            resumeData: interviewReport.cachedResumeData || null,
            cachedResumeUpdatedAt: interviewReport.cachedResumeUpdatedAt || null
        })
    } catch (err) {
        console.error("Error fetching resume draft:", err)
        res.status(500).json({ message: err.message || "Failed to fetch resume draft." })
    }
}

/**
 * @description Controller to generate (or regenerate) structured resume draft data via AI.
 */
async function generateResumeDraftController(req, res) {
    try {
        const { interviewReportId } = req.params

        if (!mongoose.Types.ObjectId.isValid(interviewReportId)) {
            return res.status(400).json({ message: "Invalid interview report ID." })
        }

        const interviewReport = await interviewReportModel.findOne({ _id: interviewReportId, user: req.user.id })

        if (!interviewReport) {
            return res.status(404).json({ message: "Interview report not found." })
        }

        const resumeData = await generateResumeData({
            resume: interviewReport.resume,
            jobDescription: interviewReport.jobDescription,
            selfDescription: interviewReport.selfDescription
        })

        interviewReport.cachedResumeData = resumeData
        interviewReport.cachedResumeUpdatedAt = new Date()
        await interviewReport.save()

        res.status(200).json({
            message: "Resume draft generated successfully.",
            resumeData,
            cachedResumeUpdatedAt: interviewReport.cachedResumeUpdatedAt
        })
    } catch (err) {
        console.error("Error generating resume draft:", err)
        res.status(500).json({ message: err.message || "Failed to generate resume draft." })
    }
}

/**
 * @description Controller to save user-edited structured resume draft data on the report.
 */
async function updateResumeDraftController(req, res) {
    try {
        const { interviewReportId } = req.params

        if (!mongoose.Types.ObjectId.isValid(interviewReportId)) {
            return res.status(400).json({ message: "Invalid interview report ID." })
        }

        const parsed = resumeDataSchema.safeParse(req.body?.resumeData)
        if (!parsed.success) {
            return res.status(400).json({
                message: "Invalid resume data format.",
                details: parsed.error.issues.slice(0, 5).map(i => `${i.path.join(".")}: ${i.message}`)
            })
        }

        const interviewReport = await interviewReportModel.findOne({ _id: interviewReportId, user: req.user.id })

        if (!interviewReport) {
            return res.status(404).json({ message: "Interview report not found." })
        }

        interviewReport.cachedResumeData = parsed.data
        interviewReport.cachedResumeUpdatedAt = new Date()
        await interviewReport.save()

        res.status(200).json({
            message: "Resume draft saved.",
            resumeData: parsed.data,
            cachedResumeUpdatedAt: interviewReport.cachedResumeUpdatedAt
        })
    } catch (err) {
        console.error("Error saving resume draft:", err)
        res.status(500).json({ message: err.message || "Failed to save resume draft." })
    }
}

/**
 * @description Controller to remove a saved mock practice attempt for a question.
 */
async function deletePracticeAttemptController(req, res) {
    try {
        const { interviewId, questionType, questionIndex } = req.params
        const parsedIndex = Number.parseInt(questionIndex, 10)

        if (!mongoose.Types.ObjectId.isValid(interviewId)) {
            return res.status(400).json({ message: "Invalid interview report ID." })
        }

        if ((questionType !== "technical" && questionType !== "behavioral") || !Number.isInteger(parsedIndex) || parsedIndex < 0) {
            return res.status(400).json({ message: "Invalid question reference." })
        }

        const report = await interviewReportModel.findOne({ _id: interviewId, user: req.user.id })
        if (!report) {
            return res.status(404).json({ message: "Interview report not found." })
        }

        report.practiceAttempts = (Array.isArray(report.practiceAttempts) ? report.practiceAttempts : []).filter(
            a => !(a.questionType === questionType && a.questionIndex === parsedIndex)
        )
        await report.save()

        res.status(200).json({
            message: "Practice attempt cleared.",
            practiceAttempts: report.practiceAttempts
        })
    } catch (err) {
        console.error("Error deleting practice attempt:", err)
        res.status(500).json({ message: err.message || "Failed to clear practice attempt." })
    }
}

module.exports = {
    generateInterViewReportController,
    getInterviewReportByIdController,
    getAllInterviewReportsController,
    deleteInterviewReportController,
    toggleRoadmapTaskController,
    deletePracticeAttemptController,
    generateResumePdfController,
    getResumeDraftController,
    generateResumeDraftController,
    updateResumeDraftController,
    evaluateAnswerController
}
