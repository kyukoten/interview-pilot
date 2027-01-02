import { api } from "../../../lib/api"

/**
 * @description Service to generate interview report based on user self description, resume and job description.
 */
export const generateInterviewReport = async ({ jobDescription, selfDescription, resumeFile }) => {
    const formData = new FormData()
    formData.append("jobDescription", jobDescription)
    formData.append("selfDescription", selfDescription)
    if (resumeFile) { formData.append("resume", resumeFile) }

    const response = await api.post("/api/interview/", formData, {
        headers: {
            "Content-Type": "multipart/form-data"
        }
    })

    return response.data
}

/**
 * @description Service to get interview report by interviewId.
 */
export const getInterviewReportById = async (interviewId) => {
    const response = await api.get(`/api/interview/report/${interviewId}`)
    return response.data
}

/**
 * @description Service to get all interview reports of logged in user.
 */
export const getAllInterviewReports = async () => {
    const response = await api.get("/api/interview/")
    return response.data
}

/**
 * @description Service to clear a saved mock practice attempt for a question.
 */
export const deletePracticeAttempt = async ({ interviewId, questionType, questionIndex }) => {
    const response = await api.delete(`/api/interview/${interviewId}/practice/${questionType}/${questionIndex}`)
    return response.data
}

/**
 * @description Service to toggle a study roadmap task checkbox.
 */
export const toggleRoadmapTask = async ({ interviewId, taskKey, completed }) => {
    const response = await api.patch(`/api/interview/${interviewId}/roadmap`, {
        taskKey,
        completed
    })
    return response.data
}

/**
 * @description Service to delete an interview report owned by the logged in user.
 */
export const deleteInterviewReport = async (interviewId) => {
    const response = await api.delete(`/api/interview/${interviewId}`)
    return response.data
}

/**
 * @description Service to fetch cached structured resume draft data.
 */
export const getResumeDraft = async (interviewReportId) => {
    const response = await api.get(`/api/interview/resume/${interviewReportId}`)
    return response.data
}

/**
 * @description Service to generate or regenerate structured resume draft via AI.
 */
export const generateResumeDraft = async (interviewReportId) => {
    const response = await api.post(`/api/interview/resume/generate/${interviewReportId}`)
    return response.data
}

/**
 * @description Service to save user-edited structured resume draft data.
 */
export const updateResumeDraft = async ({ interviewReportId, resumeData }) => {
    const response = await api.put(`/api/interview/resume/${interviewReportId}`, {
        resumeData
    })
    return response.data
}

/**
 * @description Service to generate resume pdf based on user self description, resume content and job description.
 */
export const generateResumePdf = async ({ interviewReportId, refresh = false }) => {
    const query = refresh ? "?refresh=true" : ""
    const response = await api.post(`/api/interview/resume/pdf/${interviewReportId}${query}`, null, {
        responseType: "blob"
    })
    return response.data
}

/**
 * @description Service to evaluate candidate's practice answer using AI STAR criteria.
 */
export const evaluateAnswer = async ({
    question,
    userAnswer,
    questionType,
    jobDescription,
    interviewReportId,
    questionIndex,
    durationSeconds
}) => {
    const response = await api.post("/api/interview/evaluate-answer", {
        question,
        userAnswer,
        questionType,
        jobDescription,
        interviewReportId,
        questionIndex,
        durationSeconds
    })
    return response.data
}
