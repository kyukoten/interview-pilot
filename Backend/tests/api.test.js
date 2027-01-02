const { test, describe, before, after } = require("node:test")
const assert = require("node:assert/strict")
const http = require("node:http")
const Module = require("node:module")
const path = require("node:path")

process.env.JWT_SECRET = "test_secret_ci_only"
process.env.GEMINI_API_KEY = "test_key_ci_only"
process.env.NODE_ENV = "test"
process.env.FRONTEND_URL = "http://127.0.0.1:5173"

const users = []
const blacklist = new Set()
const reports = []
let resumeAiCalls = 0

function makeId(prefix, n) {
    return (prefix + n.toString(16).padStart(24 - prefix.length, "0")).slice(0, 24)
}

const origLoad = Module._load
Module._load = function (request, parent, isMain) {
    const norm = String(request || "").replace(/\\/g, "/")
    if (norm === "puppeteer") {
        return { launch: async () => { throw new Error("stub") } }
    }
    if (norm === "pdf-parse") {
        return {
            PDFParse: class {
                constructor(buf) { this.buf = buf }
                async getText() {
                    const str = Buffer.from(this.buf).toString("utf8")
                    if (str.includes("CORRUPT")) throw new Error("Invalid PDF")
                    return { text: str.trim() }
                }
            }
        }
    }
    if (norm.endsWith("/models/user.model") || norm.endsWith("../models/user.model")) {
        return {
            findOne: async (query) => {
                if (query.$or) {
                    return users.find(u => query.$or.some(c =>
                        (c.username && u.username === c.username) || (c.email && u.email === c.email)
                    )) || null
                }
                return users.find(u => u.email === query.email) || null
            },
            findById: async (id) => users.find(u => u._id === id) || null,
            create: async (doc) => {
                const u = { _id: makeId("aa", users.length + 1), ...doc }
                users.push(u)
                return u
            }
        }
    }
    if (norm.endsWith("/models/blacklist.model") || norm.endsWith("../models/blacklist.model")) {
        return {
            create: async ({ token }) => {
                if (blacklist.has(token)) {
                    const err = new Error("dup")
                    err.code = 11000
                    throw err
                }
                blacklist.add(token)
                return { token }
            },
            exists: async ({ token }) => (blacklist.has(token) ? { _id: "1" } : null)
        }
    }
    if (norm.endsWith("/models/interviewReport.model") || norm.endsWith("../models/interviewReport.model")) {
        const attachSave = (r) => {
            r.save = async () => r
            return r
        }
        return {
            create: async (doc) => {
                const r = attachSave({
                    _id: makeId("bb", reports.length + 1),
                    createdAt: new Date().toISOString(),
                    practiceAttempts: [],
                    completedRoadmapTasks: [],
                    cachedResumeData: null,
                    cachedResumeUpdatedAt: null,
                    ...doc
                })
                reports.push(r)
                return r
            },
            findOne: (query) => {
                const found = reports.find(r => r._id === query._id && r.user === query.user)
                const value = found ? attachSave(found) : null
                const promise = Promise.resolve(value)
                promise.select = () => Promise.resolve(value)
                return promise
            },
            findOneAndDelete: async (query) => {
                const idx = reports.findIndex(r => r._id === query._id && r.user === query.user)
                if (idx < 0) return null
                return reports.splice(idx, 1)[0]
            },
            find: (query) => ({
                sort: () => ({
                    select: async () => reports.filter(r => r.user === query.user)
                })
            })
        }
    }
    if (norm.endsWith("/services/ai.service") || norm.endsWith("../services/ai.service")) {
        return {
            generateInterviewReport: async () => ({
                title: "Full-Stack Software Engineer",
                matchScore: 84,
                atsAnalysis: {
                    breakdown: { keywordMatch: 82, technicalSkills: 88, softSkills: 80, experienceLevel: 85 },
                    matchedKeywords: [ "React", "Node.js" ],
                    missingKeywords: [ "Redis" ],
                    recommendations: [ "Add Redis caching metrics." ]
                },
                technicalQuestions: [ { question: "Explain event loop", intention: "Depth", answer: "Phases..." } ],
                behavioralQuestions: [ { question: "Conflict story", intention: "Teamwork", answer: "STAR..." } ],
                skillGaps: [ { skill: "Redis", severity: "medium" } ],
                preparationPlan: [ { day: 1, focus: "Node internals", tasks: [ "Study event loop" ] } ]
            }),
            generateResumeData: async () => ({
                name: "Alice Dev",
                email: "alice@example.com",
                phone: "",
                portfolio: "",
                github: "",
                linkedin: "",
                leetcode: "",
                education: [],
                skillsSummary: [ { category: "Languages", items: "JavaScript, TypeScript" } ],
                experience: [],
                projects: [],
                publications: [],
                honorsAndAwards: [],
                volunteerExperience: []
            }),
            generateResumePdf: async ({ cachedData }) => {
                if (!cachedData) resumeAiCalls += 1
                const resumeData = cachedData || { name: "Alice Dev", email: "alice@example.com" }
                return { pdfBuffer: Buffer.from("%PDF-1.4 test"), resumeData }
            },
            resumeDataSchema: require(path.join(__dirname, "../node_modules/zod")).z.object({
                name: require(path.join(__dirname, "../node_modules/zod")).z.string(),
                email: require(path.join(__dirname, "../node_modules/zod")).z.string().optional().default(""),
                phone: require(path.join(__dirname, "../node_modules/zod")).z.string().optional().default(""),
                portfolio: require(path.join(__dirname, "../node_modules/zod")).z.string().optional().default(""),
                github: require(path.join(__dirname, "../node_modules/zod")).z.string().optional().default(""),
                linkedin: require(path.join(__dirname, "../node_modules/zod")).z.string().optional().default(""),
                leetcode: require(path.join(__dirname, "../node_modules/zod")).z.string().optional().default(""),
                education: require(path.join(__dirname, "../node_modules/zod")).z.array(require(path.join(__dirname, "../node_modules/zod")).z.any()).default([]),
                skillsSummary: require(path.join(__dirname, "../node_modules/zod")).z.array(require(path.join(__dirname, "../node_modules/zod")).z.any()).default([]),
                experience: require(path.join(__dirname, "../node_modules/zod")).z.array(require(path.join(__dirname, "../node_modules/zod")).z.any()).default([]),
                projects: require(path.join(__dirname, "../node_modules/zod")).z.array(require(path.join(__dirname, "../node_modules/zod")).z.any()).default([]),
                publications: require(path.join(__dirname, "../node_modules/zod")).z.array(require(path.join(__dirname, "../node_modules/zod")).z.any()).default([]),
                honorsAndAwards: require(path.join(__dirname, "../node_modules/zod")).z.array(require(path.join(__dirname, "../node_modules/zod")).z.string()).default([]),
                volunteerExperience: require(path.join(__dirname, "../node_modules/zod")).z.array(require(path.join(__dirname, "../node_modules/zod")).z.any()).default([])
            }),
            evaluateCandidateAnswer: async () => ({
                score: 88,
                feedback: "Strong answer with clear metrics.",
                starChecklist: { situation: true, task: true, action: true, result: true },
                strengths: [ "Quantified impact" ],
                improvements: [ "Mention trade-offs" ],
                improvedAnswer: "Polished answer...",
                followUpQuestions: [ "How would you handle cache invalidation?" ]
            })
        }
    }
    return origLoad.apply(this, arguments)
}

const app = require(path.join(__dirname, "../src/app.js"))

function httpReq(server, method, urlPath, { body, headers = {}, cookie } = {}) {
    return new Promise((resolve, reject) => {
        const port = server.address().port
        const finalHeaders = { ...headers }
        if (cookie) finalHeaders.Cookie = cookie
        let payload = null
        if (body !== undefined && !Buffer.isBuffer(body)) {
            payload = JSON.stringify(body)
            finalHeaders["Content-Type"] = "application/json"
            finalHeaders["Content-Length"] = Buffer.byteLength(payload)
        } else if (Buffer.isBuffer(body)) {
            payload = body
            finalHeaders["Content-Length"] = payload.length
        }

        const r = http.request({ host: "127.0.0.1", port, method, path: urlPath, headers: finalHeaders }, (res) => {
            const chunks = []
            res.on("data", c => chunks.push(c))
            res.on("end", () => {
                const raw = Buffer.concat(chunks)
                let json = null
                try { json = JSON.parse(raw.toString("utf8")) } catch { /* binary */ }
                resolve({ status: res.statusCode, headers: res.headers, raw, json })
            })
        })
        r.on("error", reject)
        if (payload) r.write(payload)
        r.end()
    })
}

describe("InterviewPilot API integration tests", () => {
    let server
    let cookieA = ""
    let cookieB = ""
    let reportIdA = ""

    before(async () => {
        server = app.listen(0, "127.0.0.1")
        await new Promise(resolve => server.once("listening", resolve))
    })

    after(() => {
        server.close()
    })

    test("health endpoint responds with JSON status", async () => {
        const res = await httpReq(server, "GET", "/api/health")
        // Without a live Mongo connection in unit tests, readyState is 0 (503 degraded)
        assert.ok(res.status === 200 || res.status === 503)
        assert.ok(res.json.status === "ok" || res.json.status === "degraded")
        assert.ok(res.json.db === "connected" || res.json.db === "disconnected")
    })

    test("security headers and JSON 404", async () => {
        const res = await httpReq(server, "GET", "/does-not-exist")
        assert.equal(res.status, 404)
        assert.equal(res.headers["x-content-type-options"], "nosniff")
    })

    test("register validates input, normalizes email, and rejects duplicates", async () => {
        const weak = await httpReq(server, "POST", "/api/auth/register", {
            body: { username: "alice", email: "alice@example.com", password: "123" }
        })
        assert.equal(weak.status, 400)

        const ok = await httpReq(server, "POST", "/api/auth/register", {
            body: { username: "alice", email: "  ALICE@Example.com ", password: "password123" }
        })
        assert.equal(ok.status, 201)
        assert.equal(ok.json.user.email, "alice@example.com")
        cookieA = ok.headers["set-cookie"][0].split(";")[0]

        const dup = await httpReq(server, "POST", "/api/auth/register", {
            body: { username: "alice", email: "alice@example.com", password: "password123" }
        })
        assert.equal(dup.status, 409)

        const okB = await httpReq(server, "POST", "/api/auth/register", {
            body: { username: "bob", email: "bob@example.com", password: "password123" }
        })
        assert.equal(okB.status, 201)
        cookieB = okB.headers["set-cookie"][0].split(";")[0]
    })

    test("create report, persist practice attempt, and prevent IDOR", async () => {
        const created = await httpReq(server, "POST", "/api/interview/", {
            cookie: cookieA,
            body: {
                jobDescription: "Senior Full-Stack Engineer building React, Node.js, MongoDB, and Redis APIs.",
                selfDescription: "2 years full-stack experience with React, Express, Node.js, and MongoDB."
            }
        })
        assert.equal(created.status, 201)
        reportIdA = created.json.interviewReport._id

        const idor = await httpReq(server, "GET", `/api/interview/report/${reportIdA}`, { cookie: cookieB })
        assert.equal(idor.status, 404)

        const graded = await httpReq(server, "POST", "/api/interview/evaluate-answer", {
            cookie: cookieA,
            body: {
                question: "Explain event loop",
                userAnswer: "Timers, I/O callbacks, poll, check, close phases.",
                questionType: "technical",
                interviewReportId: reportIdA,
                questionIndex: 0,
                durationSeconds: 45
            }
        })
        assert.equal(graded.status, 200)
        assert.equal(graded.json.savedAttempt.evaluation.score, 88)
        assert.equal(graded.json.savedAttempt.evaluation.followUpQuestions.length, 1)

        const fetched = await httpReq(server, "GET", `/api/interview/report/${reportIdA}`, { cookie: cookieA })
        assert.equal(fetched.json.interviewReport.practiceAttempts.length, 1)
        assert.equal(fetched.json.interviewReport.practiceAttempts[0].durationSeconds, 45)

        const idorClear = await httpReq(server, "DELETE", `/api/interview/${reportIdA}/practice/technical/0`, { cookie: cookieB })
        assert.equal(idorClear.status, 404)

        const cleared = await httpReq(server, "DELETE", `/api/interview/${reportIdA}/practice/technical/0`, { cookie: cookieA })
        assert.equal(cleared.status, 200)
        assert.equal(cleared.json.practiceAttempts.length, 0)
    })

    test("resume PDF caches generated data and respects ?refresh=true", async () => {
        const first = await httpReq(server, "POST", `/api/interview/resume/pdf/${reportIdA}`, { cookie: cookieA })
        assert.equal(first.status, 200)
        assert.equal(first.headers["x-resume-cache"], "MISS")
        assert.equal(resumeAiCalls, 1)

        const second = await httpReq(server, "POST", `/api/interview/resume/pdf/${reportIdA}`, { cookie: cookieA })
        assert.equal(second.status, 200)
        assert.equal(second.headers["x-resume-cache"], "HIT")
        assert.equal(resumeAiCalls, 1)

        const refreshed = await httpReq(server, "POST", `/api/interview/resume/pdf/${reportIdA}?refresh=true`, { cookie: cookieA })
        assert.equal(refreshed.status, 200)
        assert.equal(refreshed.headers["x-resume-cache"], "MISS")
        assert.equal(resumeAiCalls, 2)
    })

    test("resume draft GET / PUT / generate supports editing and persists cache", async () => {
        const fetched = await httpReq(server, "GET", `/api/interview/resume/${reportIdA}`, { cookie: cookieA })
        assert.equal(fetched.status, 200)
        assert.equal(fetched.json.resumeData.name, "Alice Dev")

        const badPut = await httpReq(server, "PUT", `/api/interview/resume/${reportIdA}`, {
            cookie: cookieA,
            body: { resumeData: { name: 123 } }
        })
        assert.equal(badPut.status, 400)

        const saved = await httpReq(server, "PUT", `/api/interview/resume/${reportIdA}`, {
            cookie: cookieA,
            body: { resumeData: { name: "Alice Updated", email: "alice@example.com", skillsSummary: [ { category: "Stack", items: "React, Node" } ] } }
        })
        assert.equal(saved.status, 200)
        assert.equal(saved.json.resumeData.name, "Alice Updated")

        const idorGet = await httpReq(server, "GET", `/api/interview/resume/${reportIdA}`, { cookie: cookieB })
        assert.equal(idorGet.status, 404)

        const afterPdf = await httpReq(server, "POST", `/api/interview/resume/pdf/${reportIdA}`, { cookie: cookieA })
        assert.equal(afterPdf.status, 200)
        assert.equal(afterPdf.headers["x-resume-cache"], "HIT")
    })

    test("roadmap task toggle validates key, persists state, and blocks IDOR", async () => {
        const badKey = await httpReq(server, "PATCH", `/api/interview/${reportIdA}/roadmap`, {
            cookie: cookieA,
            body: { taskKey: "bad!", completed: true }
        })
        assert.equal(badKey.status, 400)

        const idor = await httpReq(server, "PATCH", `/api/interview/${reportIdA}/roadmap`, {
            cookie: cookieB,
            body: { taskKey: "1-0", completed: true }
        })
        assert.equal(idor.status, 404)

        const check = await httpReq(server, "PATCH", `/api/interview/${reportIdA}/roadmap`, {
            cookie: cookieA,
            body: { taskKey: "1-0", completed: true }
        })
        assert.equal(check.status, 200)
        assert.deepEqual(check.json.completedRoadmapTasks, [ "1-0" ])

        const uncheck = await httpReq(server, "PATCH", `/api/interview/${reportIdA}/roadmap`, {
            cookie: cookieA,
            body: { taskKey: "1-0", completed: false }
        })
        assert.equal(uncheck.status, 200)
        assert.deepEqual(uncheck.json.completedRoadmapTasks, [])
    })

    test("delete report enforces ownership and invalid ID check", async () => {
        const badId = await httpReq(server, "DELETE", "/api/interview/not-an-id", { cookie: cookieA })
        assert.equal(badId.status, 400)

        const idorDel = await httpReq(server, "DELETE", `/api/interview/${reportIdA}`, { cookie: cookieB })
        assert.equal(idorDel.status, 404)

        const delOk = await httpReq(server, "DELETE", `/api/interview/${reportIdA}`, { cookie: cookieA })
        assert.equal(delOk.status, 200)

        const after = await httpReq(server, "GET", `/api/interview/report/${reportIdA}`, { cookie: cookieA })
        assert.equal(after.status, 404)
    })

    test("POST logout revokes token and GET logout is 404", async () => {
        const oldGet = await httpReq(server, "GET", "/api/auth/logout", { cookie: cookieA })
        assert.equal(oldGet.status, 404)

        const logout = await httpReq(server, "POST", "/api/auth/logout", { cookie: cookieA })
        assert.equal(logout.status, 200)

        const after = await httpReq(server, "GET", "/api/auth/get-me", { cookie: cookieA })
        assert.equal(after.status, 401)
    })

    test("Bearer Authorization header works for cross-origin / Incognito clients", async () => {
        const loginRes = await httpReq(server, "POST", "/api/auth/login", {
            body: { email: "bob@example.com", password: "password123" }
        })
        assert.equal(loginRes.status, 200)
        assert.ok(loginRes.json.token)

        const me = await httpReq(server, "GET", "/api/auth/get-me", {
            headers: { Authorization: `Bearer ${loginRes.json.token}` }
        })
        assert.equal(me.status, 200)
        assert.equal(me.json.user.username, "bob")

        const out = await httpReq(server, "POST", "/api/auth/logout", {
            headers: { Authorization: `Bearer ${loginRes.json.token}` }
        })
        assert.equal(out.status, 200)

        const revoked = await httpReq(server, "GET", "/api/auth/get-me", {
            headers: { Authorization: `Bearer ${loginRes.json.token}` }
        })
        assert.equal(revoked.status, 401)
    })
})
