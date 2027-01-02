const mongoose = require('mongoose');


const technicalQuestionSchema = new mongoose.Schema({
    question: {
        type: String,
        required: [ true, "Technical question is required" ]
    },
    intention: {
        type: String,
        required: [ true, "Intention is required" ]
    },
    answer: {
        type: String,
        required: [ true, "Answer is required" ]
    }
}, {
    _id: false
})

const behavioralQuestionSchema = new mongoose.Schema({
    question: {
        type: String,
        required: [ true, "Behavioral question is required" ]
    },
    intention: {
        type: String,
        required: [ true, "Intention is required" ]
    },
    answer: {
        type: String,
        required: [ true, "Answer is required" ]
    }
}, {
    _id: false
})

const skillGapSchema = new mongoose.Schema({
    skill: {
        type: String,
        required: [ true, "Skill is required" ]
    },
    severity: {
        type: String,
        enum: [ "low", "medium", "high" ],
        required: [ true, "Severity is required" ]
    }
}, {
    _id: false
})

const preparationPlanSchema = new mongoose.Schema({
    day: {
        type: Number,
        required: [ true, "Day is required" ]
    },
    focus: {
        type: String,
        required: [ true, "Focus is required" ]
    },
    tasks: [ {
        type: String,
        required: [ true, "Task is required" ]
    } ]
})

const atsAnalysisSchema = new mongoose.Schema({
    breakdown: {
        keywordMatch: { type: Number, default: 0 },
        technicalSkills: { type: Number, default: 0 },
        softSkills: { type: Number, default: 0 },
        experienceLevel: { type: Number, default: 0 }
    },
    matchedKeywords: [ { type: String } ],
    missingKeywords: [ { type: String } ],
    recommendations: [ { type: String } ]
}, {
    _id: false
})

const practiceAttemptSchema = new mongoose.Schema({
    questionType: {
        type: String,
        enum: [ "technical", "behavioral" ],
        required: true
    },
    questionIndex: {
        type: Number,
        required: true
    },
    question: {
        type: String,
        required: true
    },
    userAnswer: {
        type: String,
        required: true
    },
    durationSeconds: {
        type: Number,
        default: 0
    },
    evaluation: {
        score: { type: Number, min: 0, max: 100 },
        feedback: { type: String },
        starChecklist: {
            situation: { type: Boolean },
            task: { type: Boolean },
            action: { type: Boolean },
            result: { type: Boolean }
        },
        strengths: [ { type: String } ],
        improvements: [ { type: String } ],
        improvedAnswer: { type: String },
        followUpQuestions: [ { type: String } ]
    },
    practicedAt: {
        type: Date,
        default: Date.now
    }
}, {
    _id: false
})

const interviewReportSchema = new mongoose.Schema({
    jobDescription: {
        type: String,
        required: [ true, "Job description is required" ]
    },
    resume: {
        type: String,
    },
    selfDescription: {
        type: String,
    },
    matchScore: {
        type: Number,
        min: 0,
        max: 100,
    },
    atsAnalysis: atsAnalysisSchema,
    technicalQuestions: [ technicalQuestionSchema ],
    behavioralQuestions: [ behavioralQuestionSchema ],
    skillGaps: [ skillGapSchema ],
    preparationPlan: [ preparationPlanSchema ],
    completedRoadmapTasks: {
        type: [ String ],
        default: []
    },
    practiceAttempts: [ practiceAttemptSchema ],
    cachedResumeData: {
        type: mongoose.Schema.Types.Mixed,
        default: null
    },
    cachedResumeUpdatedAt: {
        type: Date,
        default: null
    },
    user: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "users"
    },
    title: {
        type: String,
        required: [ true, "Job title is required" ]
    }
}, {
    timestamps: true
})


const interviewReportModel = mongoose.model("InterviewReport", interviewReportSchema);

module.exports = interviewReportModel;  