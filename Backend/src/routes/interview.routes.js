const express = require("express")
const authMiddleware = require("../middlewares/auth.middleware")
const interviewController = require("../controllers/interview.controller")
const upload = require("../middlewares/file.middleware")
const { aiLimiter } = require("../middlewares/rateLimit.middleware")

const interviewRouter = express.Router()

/**
 * @route POST /api/interview/
 * @description Generate new interview report from self description, resume PDF and job description.
 * @access Private
 */
interviewRouter.post("/", authMiddleware.authUser, aiLimiter, upload.single("resume"), interviewController.generateInterViewReportController)

/**
 * @route GET /api/interview/report/:interviewId
 * @description Get interview report by interviewId.
 * @access Private
 */
interviewRouter.get("/report/:interviewId", authMiddleware.authUser, interviewController.getInterviewReportByIdController)

/**
 * @route GET /api/interview/
 * @description Get all interview reports of logged in user.
 * @access Private
 */
interviewRouter.get("/", authMiddleware.authUser, interviewController.getAllInterviewReportsController)

/**
 * @route PATCH /api/interview/:interviewId/roadmap
 * @description Toggle completion status of a study roadmap task.
 * @access Private
 */
interviewRouter.patch("/:interviewId/roadmap", authMiddleware.authUser, interviewController.toggleRoadmapTaskController)

/**
 * @route DELETE /api/interview/:interviewId/practice/:questionType/:questionIndex
 * @description Clear a saved mock practice attempt for a question.
 * @access Private
 */
interviewRouter.delete("/:interviewId/practice/:questionType/:questionIndex", authMiddleware.authUser, interviewController.deletePracticeAttemptController)

/**
 * @route DELETE /api/interview/:interviewId
 * @description Delete an interview report owned by the logged in user.
 * @access Private
 */
interviewRouter.delete("/:interviewId", authMiddleware.authUser, interviewController.deleteInterviewReportController)

/**
 * @route GET /api/interview/resume/:interviewReportId
 * @description Fetch cached structured resume draft data for editing.
 * @access Private
 */
interviewRouter.get("/resume/:interviewReportId", authMiddleware.authUser, interviewController.getResumeDraftController)

/**
 * @route POST /api/interview/resume/generate/:interviewReportId
 * @description Generate or regenerate structured resume draft data via AI.
 * @access Private
 */
interviewRouter.post("/resume/generate/:interviewReportId", authMiddleware.authUser, aiLimiter, interviewController.generateResumeDraftController)

/**
 * @route PUT /api/interview/resume/:interviewReportId
 * @description Save edited structured resume draft data on the report.
 * @access Private
 */
interviewRouter.put("/resume/:interviewReportId", authMiddleware.authUser, interviewController.updateResumeDraftController)

/**
 * @route POST /api/interview/resume/pdf/:interviewReportId
 * @description Generate tailored resume PDF from interview report.
 * @access Private
 */
interviewRouter.post("/resume/pdf/:interviewReportId", authMiddleware.authUser, aiLimiter, interviewController.generateResumePdfController)

/**
 * @route POST /api/interview/evaluate-answer
 * @description Evaluate candidate's practice response with STAR criteria and AI feedback.
 * @access Private
 */
interviewRouter.post("/evaluate-answer", authMiddleware.authUser, aiLimiter, interviewController.evaluateAnswerController)

module.exports = interviewRouter
