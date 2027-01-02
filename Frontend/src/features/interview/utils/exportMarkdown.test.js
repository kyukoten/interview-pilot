import { describe, expect, it } from "vitest"
import { buildReportMarkdown } from "./exportMarkdown.js"

describe("buildReportMarkdown", () => {
    it("includes ATS breakdown, keywords, questions, and checked roadmap tasks", () => {
        const report = {
            title: "Senior MERN Engineer",
            matchScore: 84,
            createdAt: "2027-01-01T00:00:00.000Z",
            skillGaps: [ { skill: "Redis", severity: "medium" } ],
            technicalQuestions: [
                { question: "Explain event loop", intention: "Depth", answer: "Libuv phases" }
            ],
            behavioralQuestions: [
                { question: "Describe a conflict", intention: "Teamwork", answer: "STAR story" }
            ],
            preparationPlan: [
                { day: 1, focus: "Backend", tasks: [ "Study Redis", "Review indexes" ] }
            ],
            completedRoadmapTasks: [ "1-0" ]
        }
        const atsData = {
            breakdown: { keywordMatch: 80, technicalSkills: 88, softSkills: 78, experienceLevel: 90 },
            matchedKeywords: [ "React", "Node.js" ],
            missingKeywords: [ "Redis" ],
            recommendations: [ "Add Redis metrics." ]
        }

        const md = buildReportMarkdown(report, atsData)
        expect(md).toContain("# Senior MERN Engineer")
        expect(md).toContain("## Overall Match: 84%")
        expect(md).toContain("**Matched Keywords:** React, Node.js")
        expect(md).toContain("**Missing Keywords:** Redis")
        expect(md).toContain("### 1. Explain event loop")
        expect(md).toContain("- [x] Study Redis")
        expect(md).toContain("- [ ] Review indexes")
    })
})
