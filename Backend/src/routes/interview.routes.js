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
 * @route DELETE /api/interview/:interviewId
 * @description Delete an interview report owned by the logged in user.
 * @access Private
 */
interviewRouter.delete("/:interviewId", authMiddleware.authUser, interviewController.deleteInterviewReportController)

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
