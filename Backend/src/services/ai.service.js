const fs = require("fs")
const { GoogleGenAI } = require("@google/genai")
const { z } = require("zod")
const { zodToJsonSchema } = require("zod-to-json-schema")
const puppeteer = require("puppeteer")
const sanitizeHtml = require("sanitize-html")

let aiClient = null

function getAiClient() {
    if (!aiClient) {
        const apiKey = process.env.GEMINI_API_KEY || process.env.GOOGLE_GENAI_API_KEY
        if (!apiKey) {
            throw new Error("GEMINI_API_KEY is not configured.")
        }
        aiClient = new GoogleGenAI({ apiKey })
    }
    return aiClient
}

const DEFAULT_MODELS = [ ...new Set([
    process.env.GEMINI_MODEL,
    "gemini-3.5-flash-lite",
    "gemini-3-flash-preview",
    "gemini-2.5-flash"
].filter(Boolean)) ]

const ALLOWED_RESUME_TAGS = [
    "html", "head", "body", "title", "style",
    "header", "footer", "main", "section", "article", "aside", "div", "span",
    "h1", "h2", "h3", "h4", "h5", "h6",
    "p", "ul", "ol", "li", "strong", "b", "em", "i", "u", "small", "br", "hr",
    "table", "thead", "tbody", "tfoot", "tr", "th", "td", "a"
]

function sanitizeResumeHtml(rawHtml) {
    const cleaned = sanitizeHtml(rawHtml, {
        allowedTags: ALLOWED_RESUME_TAGS,
        allowedAttributes: {
            "*": [ "class", "style" ],
            a: [ "href", "title" ]
        },
        allowedSchemes: [ "http", "https", "mailto" ],
        allowVulnerableTags: true,
        transformTags: {
            "*": (tagName, attribs) => {
                if (typeof attribs.style === "string") {
                    attribs.style = attribs.style
                        .replace(/@import[^;]*;?/gi, "")
                        .replace(/url\s*\([^)]*\)/gi, "none")
                }
                return { tagName, attribs }
            }
        }
    })

    // Strip CSS @import and url(...) directives to prevent external fetches from styles
    return cleaned.replace(/<style\b[^>]*>([\s\S]*?)<\/style>/gi, (match, css) => {
        const safeCss = css
            .replace(/@import[^;]*;?/gi, "")
            .replace(/url\s*\([^)]*\)/gi, "none")
        return `<style>${safeCss}</style>`
    })
}

async function generateStructuredContent({ prompt, schema }) {
    const jsonSchema = zodToJsonSchema(schema)
    delete jsonSchema.$schema

    let lastError = null
    for (const model of DEFAULT_MODELS) {
        try {
            const response = await getAiClient().models.generateContent({
                model,
                contents: prompt,
                config: {
                    responseMimeType: "application/json",
                    responseJsonSchema: jsonSchema,
                }
            })
            if (response && response.text) {
                return schema.parse(JSON.parse(response.text))
            }
        } catch (err) {
            lastError = err
            console.warn(`[AI Service] Model ${model} failed, trying next model:`, err.message || err)
        }
    }
    throw new Error(lastError ? `AI Generation Error: ${lastError.message}` : "Unable to generate content with available models")
}

const interviewReportSchema = z.object({
    matchScore: z.number().describe("A score between 0 and 100 indicating how well the candidate's profile matches the job description"),
    atsAnalysis: z.object({
        breakdown: z.object({
            keywordMatch: z.number().min(0).max(100).describe("Score for ATS keyword density and alignment (0-100)"),
            technicalSkills: z.number().min(0).max(100).describe("Score for hard technical skills match (0-100)"),
            softSkills: z.number().min(0).max(100).describe("Score for soft skills, communication and collaboration match (0-100)"),
            experienceLevel: z.number().min(0).max(100).describe("Score for seniority and experience alignment (0-100)")
        }).describe("Detailed percentage breakdown of the ATS evaluation"),
        matchedKeywords: z.array(z.string()).describe("List of critical keywords from the job description found on the candidate's profile"),
        missingKeywords: z.array(z.string()).describe("List of high-priority keywords from the job description that are missing on the profile"),
        recommendations: z.array(z.string()).describe("Actionable tips to improve the resume's ATS pass rate and keyword optimization")
    }).describe("In-depth ATS resume optimization and keyword comparison matrix"),
    technicalQuestions: z.array(z.object({
        question: z.string().describe("The technical question can be asked in the interview"),
        intention: z.string().describe("The intention of interviewer behind asking this question"),
        answer: z.string().describe("How to answer this question, what points to cover, what approach to take etc.")
    })).describe("Technical questions that can be asked in the interview along with their intention and how to answer them"),
    behavioralQuestions: z.array(z.object({
        question: z.string().describe("The behavioral question can be asked in the interview"),
        intention: z.string().describe("The intention of interviewer behind asking this question"),
        answer: z.string().describe("How to answer this question, what points to cover, what approach to take etc.")
    })).describe("Behavioral questions that can be asked in the interview along with their intention and how to answer them"),
    skillGaps: z.array(z.object({
        skill: z.string().describe("The skill which the candidate is lacking"),
        severity: z.enum([ "low", "medium", "high" ]).describe("The severity of this skill gap, i.e. how important is this skill for the job and how much it can impact the candidate's chances")
    })).describe("List of skill gaps in the candidate's profile along with their severity"),
    preparationPlan: z.array(z.object({
        day: z.number().describe("The day number in the preparation plan, starting from 1"),
        focus: z.string().describe("The main focus of this day in the preparation plan, e.g. data structures, system design, mock interviews etc."),
        tasks: z.array(z.string()).describe("List of tasks to be done on this day to follow the preparation plan, e.g. read a specific book or article, solve a set of problems, watch a video etc.")
    })).describe("A day-wise preparation plan for the candidate to follow in order to prepare for the interview effectively"),
    title: z.string().describe("The title of the job for which the interview report is generated"),
})

const answerEvaluationSchema = z.object({
    score: z.number().min(0).max(100).describe("Overall score from 0 to 100 on answer quality, clarity, and relevance"),
    feedback: z.string().describe("Constructive 2-3 sentence overview of the answer's strengths and weaknesses"),
    starChecklist: z.object({
        situation: z.boolean().describe("Did the candidate clearly set the situation or background context?"),
        task: z.boolean().describe("Did the candidate explain the exact task, problem, or objective?"),
        action: z.boolean().describe("Did the candidate describe specific personal actions, tools, and decisions?"),
        result: z.boolean().describe("Did the candidate share the measurable impact, outcome, or lesson learned?")
    }).describe("STAR framework compliance check"),
    strengths: z.array(z.string()).describe("2-3 specific things the candidate did very well"),
    improvements: z.array(z.string()).describe("2-3 specific suggestions to make this answer significantly stronger"),
    improvedAnswer: z.string().describe("An exemplary, polished model answer following STAR and industry best practices"),
    followUpQuestions: z.array(z.string()).default([]).describe("1-2 realistic interviewer follow-up questions probing specifics or gaps from the candidate's answer")
})

async function generateInterviewReport({ resume, selfDescription, jobDescription }) {
    const prompt = `Generate a comprehensive interview preparation report and deep ATS resume analysis for a candidate with the following details:
Resume Content: ${resume || "Not provided directly"}
Self Description: ${selfDescription || "Not provided"}
Target Job Description: ${jobDescription}

Perform a rigorous multi-factor evaluation:
1. Overall match score (0-100) and granular ATS percentage breakdown across:
   - keywordMatch: How closely candidate keywords match the job requirements.
   - technicalSkills: Alignment with required tech stack, languages, tools, frameworks.
   - softSkills: Communication, problem solving, teamwork, leadership.
   - experienceLevel: Alignment with required seniority, years, and scope.
2. Extract high-impact "matchedKeywords" present in candidate profile, and "missingKeywords" that are critical in the job description but absent from the profile.
3. Provide 2-3 actionable "recommendations" to optimize ATS passing rate.
4. Generate relevant technical and behavioral interview questions with interviewer intent and model answers.
5. Identify skill gaps with severity levels (low, medium, high).
6. Create an actionable day-by-day preparation roadmap.`

    return await generateStructuredContent({ prompt, schema: interviewReportSchema })
}

async function evaluateCandidateAnswer({ question, userAnswer, questionType = "technical", jobDescription = "" }) {
    const prompt = `You are an elite Tech Interview Coach evaluating a candidate's practice response.
Target Job Context: ${jobDescription || "Software Engineer / Professional Tech Role"}
Question Type: ${questionType}
Interview Question: "${question}"

Candidate's Practiced Answer:
"""
${userAnswer}
"""

Evaluate this response objectively:
1. Score from 0 to 100 based on depth, accuracy, clarity, and impact.
2. Evaluate adherence to the STAR framework (Situation, Task, Action, Result).
3. Identify top strengths and critical missed points/weaknesses.
4. Provide a refined, world-class version of the answer that the candidate can study and learn from.
5. Ask 1-2 sharp, realistic interviewer follow-up questions that probe specifics, trade-offs, or gaps in what the candidate actually wrote.`

    return await generateStructuredContent({ prompt, schema: answerEvaluationSchema })
}

function findSystemBrowserPath() {
    if (process.env.PUPPETEER_EXECUTABLE_PATH && fs.existsSync(process.env.PUPPETEER_EXECUTABLE_PATH)) {
        return process.env.PUPPETEER_EXECUTABLE_PATH
    }

    const candidates = [
        "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
        "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
        "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
        "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
        "/usr/bin/google-chrome",
        "/usr/bin/chromium",
        "/usr/bin/chromium-browser",
        "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
    ]

    return candidates.find(p => fs.existsSync(p)) || undefined
}

async function launchBrowser() {
    const baseOptions = {
        headless: true,
        args: [ "--no-sandbox", "--disable-setuid-sandbox", "--disable-dev-shm-usage" ]
    }

    if (process.env.PUPPETEER_EXECUTABLE_PATH) {
        return await puppeteer.launch({ ...baseOptions, executablePath: process.env.PUPPETEER_EXECUTABLE_PATH })
    }

    try {
        return await puppeteer.launch(baseOptions)
    } catch (err) {
        const systemPath = findSystemBrowserPath()
        if (!systemPath) throw err
        console.warn(`[PDF] Bundled Chrome unavailable; falling back to system browser: ${systemPath}`)
        return await puppeteer.launch({ ...baseOptions, executablePath: systemPath })
    }
}

const MAX_RENDERS_BEFORE_RECYCLE = 25
const BROWSER_IDLE_CLOSE_MS = 2 * 60 * 1000

let sharedBrowserPromise = null
let browserRenderCount = 0
let activePdfPages = 0
let idleCloseTimer = null

function clearIdleTimer() {
    if (idleCloseTimer) {
        clearTimeout(idleCloseTimer)
        idleCloseTimer = null
    }
}

async function closeSharedBrowser() {
    clearIdleTimer()
    const promise = sharedBrowserPromise
    sharedBrowserPromise = null
    browserRenderCount = 0
    if (!promise) return
    try {
        const browser = await promise
        if (browser && browser.isConnected()) {
            await browser.close()
        }
    } catch {
        // ignore close errors during shutdown/recycle
    }
}

function scheduleIdleClose() {
    clearIdleTimer()
    if (activePdfPages > 0) return
    idleCloseTimer = setTimeout(() => {
        if (activePdfPages === 0) {
            closeSharedBrowser()
        }
    }, BROWSER_IDLE_CLOSE_MS)
    if (typeof idleCloseTimer.unref === "function") {
        idleCloseTimer.unref()
    }
}

async function getSharedBrowser() {
    clearIdleTimer()

    if (sharedBrowserPromise) {
        try {
            const existing = await sharedBrowserPromise
            if (existing && existing.isConnected()) {
                return existing
            }
        } catch {
            // fall through and relaunch
        }
        sharedBrowserPromise = null
        browserRenderCount = 0
    }

    const launchPromise = launchBrowser().then((browser) => {
        browser.on("disconnected", () => {
            if (sharedBrowserPromise === launchPromise) {
                sharedBrowserPromise = null
                browserRenderCount = 0
                clearIdleTimer()
            }
        })
        return browser
    }).catch((err) => {
        if (sharedBrowserPromise === launchPromise) {
            sharedBrowserPromise = null
        }
        throw err
    })

    sharedBrowserPromise = launchPromise
    return await sharedBrowserPromise
}

async function generatePdfFromHtml(htmlContent) {
    const safeHtml = sanitizeResumeHtml(htmlContent)
    activePdfPages += 1
    let page = null
    try {
        const browser = await getSharedBrowser()
        page = await browser.newPage()
        await page.setJavaScriptEnabled(false)
        await page.setRequestInterception(true)
        page.on("request", (req) => {
            const url = req.url()
            if (url === "about:blank" || url.startsWith("data:")) {
                req.continue()
            } else {
                req.abort()
            }
        })

        await page.setContent(safeHtml, { waitUntil: "domcontentloaded", timeout: 15000 })
        browserRenderCount += 1
        return await page.pdf({
            format: "A4",
            margin: {
                top: "20mm",
                bottom: "20mm",
                left: "15mm",
                right: "15mm"
            }
        })
    } finally {
        if (page) {
            try { await page.close() } catch { /* ignore */ }
        }
        activePdfPages = Math.max(0, activePdfPages - 1)
        if (activePdfPages === 0) {
            if (browserRenderCount >= MAX_RENDERS_BEFORE_RECYCLE) {
                closeSharedBrowser()
            } else {
                scheduleIdleClose()
            }
        }
    }
}

const resumeDataSchema = z.object({
    name: z.string().describe("Candidate full name, or 'Candidate Name' if not provided"),
    email: z.string().optional().default("").describe("Email address if provided, else empty string"),
    phone: z.string().optional().default("").describe("Phone number if provided, else empty string"),
    portfolio: z.string().optional().default("").describe("Portfolio or personal website URL/label if provided, else empty string"),
    github: z.string().optional().default("").describe("GitHub username only (no full URL), if provided"),
    linkedin: z.string().optional().default("").describe("LinkedIn username only (no full URL), if provided"),
    leetcode: z.string().optional().default("").describe("LeetCode username only (no full URL), if provided"),
    education: z.array(z.object({
        institution: z.string(),
        location: z.string().optional().default(""),
        degree: z.string().describe("Degree, major, and GPA if provided"),
        dates: z.string().optional().default(""),
        courses: z.string().optional().default("").describe("Relevant coursework comma-separated if provided")
    })).default([]),
    skillsSummary: z.array(z.object({
        category: z.string().describe("Technical skill category e.g. Languages, Frameworks, Tools, Platforms (do NOT include Soft Skills)"),
        items: z.string().describe("Comma-separated list of technical skills")
    })).default([]),
    experience: z.array(z.object({
        organization: z.string(),
        location: z.string().optional().default(""),
        role: z.string(),
        dates: z.string().optional().default(""),
        bullets: z.array(z.object({
            title: z.string().optional().default("").describe("Short bold lead-in label for the bullet if appropriate"),
            description: z.string().describe("Impactful, concise bullet description")
        })).default([])
    })).default([]),
    projects: z.array(z.object({
        title: z.string().describe("Project title and brief focus area in parentheses if relevant"),
        description: z.string().describe("Concise description including tech stack and date if known")
    })).default([]),
    publications: z.array(z.object({
        title: z.string(),
        description: z.string()
    })).default([]),
    honorsAndAwards: z.array(z.string()).default([]),
    volunteerExperience: z.array(z.object({
        organization: z.string(),
        location: z.string().optional().default(""),
        role: z.string(),
        dates: z.string().optional().default("")
    })).default([])
})

function escapeHtml(value) {
    return String(value ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;")
}

function normalizeUrl(raw, fallbackPrefix = "https://") {
    const trimmed = String(raw || "").trim()
    if (!trimmed) return ""
    if (/^(https?:\/\/|mailto:)/i.test(trimmed)) return trimmed
    if (fallbackPrefix === "mailto:") return `mailto:${trimmed}`
    return `${fallbackPrefix}${trimmed.replace(/^\/+/, "")}`
}

function extractHandle(raw, domainPatterns = []) {
    let val = String(raw || "").trim()
    if (!val) return ""
    val = val.replace(/^https?:\/\/(www\.)?/i, "")
    for (const pattern of domainPatterns) {
        val = val.replace(pattern, "")
    }
    val = val.replace(/^@/, "").replace(/^\/+|\/+$/g, "")
    return val.split(/[/?#]/)[0] || ""
}

function isSoftSkillsCategory(category) {
    return /^soft\s*skills?$/i.test(String(category || "").trim())
}

function renderLatexStyleResumeHtml(data) {
    const name = escapeHtml(data.name || "Candidate")
    const email = String(data.email || "").trim()
    const phone = String(data.phone || "").trim()
    const portfolio = String(data.portfolio || "").trim()
    const githubHandle = extractHandle(data.github, [ /^github\.com\//i ])
    const linkedinHandle = extractHandle(data.linkedin, [ /^linkedin\.com\/in\//i, /^linkedin\.com\//i ])
    const leetcodeHandle = extractHandle(data.leetcode, [ /^leetcode\.com\/u\//i, /^leetcode\.com\//i ])

    const leftRows = [
        `<div class="candidate-name">${name}</div>`,
        portfolio ? `<div>Portfolio: <a href="${escapeHtml(normalizeUrl(portfolio))}">${escapeHtml(portfolio.replace(/^https?:\/\//i, ""))}</a></div>` : "",
        githubHandle ? `<div>GitHub: <a href="https://github.com/${escapeHtml(githubHandle)}">github.com/${escapeHtml(githubHandle)}</a></div>` : "",
        linkedinHandle ? `<div>LinkedIn: <a href="https://www.linkedin.com/in/${escapeHtml(linkedinHandle)}">linkedin.com/in/${escapeHtml(linkedinHandle)}</a></div>` : ""
    ].filter(Boolean).join("")

    const rightRows = [
        email ? `<div>Email: <a href="${escapeHtml(normalizeUrl(email, "mailto:"))}">${escapeHtml(email)}</a></div>` : "",
        phone ? `<div>Mobile: ${escapeHtml(phone)}</div>` : "",
        leetcodeHandle ? `<div>LeetCode: <a href="https://leetcode.com/u/${escapeHtml(leetcodeHandle)}">leetcode.com/u/${escapeHtml(leetcodeHandle)}</a></div>` : ""
    ].filter(Boolean).join("")

    const section = (title, body) => body ? `
        <section class="cv-section">
            <h2>${escapeHtml(title)}</h2>
            ${body}
        </section>` : ""

    const educationHtml = (data.education || []).length ? `
        <ul class="subhead-list">
            ${data.education.map(edu => `
                <li>
                    <div class="row">
                        <span class="bold">${escapeHtml(edu.institution)}</span>
                        <span>${escapeHtml(edu.location)}</span>
                    </div>
                    <div class="row italic">
                        <span>${escapeHtml(edu.degree)}</span>
                        <span>${escapeHtml(edu.dates)}</span>
                    </div>
                    ${edu.courses ? `<div class="courses"><em><strong>Courses:</strong> ${escapeHtml(edu.courses)}</em></div>` : ""}
                </li>
            `).join("")}
        </ul>` : ""

    const techSkills = (data.skillsSummary || []).filter(s => !isSoftSkillsCategory(s?.category))
    const skillsHtml = techSkills.length ? `
        <table class="skills-table">
            <tbody>
                ${techSkills.map(s => `
                    <tr>
                        <td class="skill-cat">&bull;&nbsp;&nbsp;<strong>${escapeHtml(s.category)}:</strong></td>
                        <td class="skill-items">${escapeHtml(s.items)}</td>
                    </tr>
                `).join("")}
            </tbody>
        </table>` : ""

    const experienceHtml = (data.experience || []).length ? `
        <ul class="subhead-list">
            ${data.experience.map(exp => `
                <li>
                    <div class="row">
                        <span class="bold">${escapeHtml(exp.organization)}</span>
                        <span>${escapeHtml(exp.location)}</span>
                    </div>
                    <div class="row italic">
                        <span>${escapeHtml(exp.role)}</span>
                        <span>${escapeHtml(exp.dates)}</span>
                    </div>
                    ${(exp.bullets || []).length ? `
                        <ul class="detail-list">
                            ${exp.bullets.map(b => b.title
                                ? `<li><strong>${escapeHtml(b.title)}:</strong> ${escapeHtml(b.description)}</li>`
                                : `<li>${escapeHtml(b.description)}</li>`
                            ).join("")}
                        </ul>` : ""}
                </li>
            `).join("")}
        </ul>` : ""

    const projectsHtml = (data.projects || []).length ? `
        <ul class="subhead-list compact-bullets">
            ${data.projects.map(p => `
                <li><strong>${escapeHtml(p.title)}:</strong> ${escapeHtml(p.description)}</li>
            `).join("")}
        </ul>` : ""

    const publicationsHtml = (data.publications || []).length ? `
        <ul class="subhead-list compact-bullets">
            ${data.publications.map(p => `
                <li><strong>${escapeHtml(p.title)}:</strong> ${escapeHtml(p.description)}</li>
            `).join("")}
        </ul>` : ""

    const awardsHtml = (data.honorsAndAwards || []).length ? `
        <ul class="subhead-list compact-bullets">
            ${data.honorsAndAwards.map(a => `<li>${escapeHtml(a)}</li>`).join("")}
        </ul>` : ""

    const volunteerHtml = (data.volunteerExperience || []).length ? `
        <ul class="subhead-list">
            ${data.volunteerExperience.map(v => `
                <li>
                    <div class="row">
                        <span class="bold">${escapeHtml(v.organization)}</span>
                        <span>${escapeHtml(v.location)}</span>
                    </div>
                    <div class="row italic">
                        <span>${escapeHtml(v.role)}</span>
                        <span>${escapeHtml(v.dates)}</span>
                    </div>
                </li>
            `).join("")}
        </ul>` : ""

    return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<style>
  @page {
    size: A4;
    margin: 12mm 14mm 12mm 14mm;
  }
  * {
    box-sizing: border-box;
    margin: 0;
    padding: 0;
  }
  body {
    font-family: "Times New Roman", "Liberation Serif", Georgia, serif;
    font-size: 9.6pt;
    line-height: 1.28;
    color: #000;
    background: #fff;
  }
  a {
    color: #000;
    text-decoration: none;
  }
  .cv-header {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    gap: 12pt;
    margin-bottom: 8pt;
    font-size: 9.4pt;
    line-height: 1.32;
  }
  .cv-header-right {
    text-align: right;
    white-space: nowrap;
  }
  .candidate-name {
    font-size: 19pt;
    font-weight: 700;
    line-height: 1.1;
    margin-bottom: 2pt;
    letter-spacing: -0.01em;
  }
  .cv-section {
    margin-top: 8pt;
  }
  .cv-section h2 {
    font-size: 11pt;
    font-weight: 600;
    font-variant: small-caps;
    letter-spacing: 0.04em;
    border-bottom: 0.9pt solid #000;
    padding-bottom: 1.5pt;
    margin-bottom: 4.5pt;
  }
  .subhead-list {
    list-style: none;
    padding-left: 10pt;
  }
  .subhead-list > li {
    position: relative;
    margin-bottom: 4.5pt;
    page-break-inside: avoid;
  }
  .subhead-list > li::before {
    content: "\\2022";
    position: absolute;
    left: -9pt;
    top: 0;
    font-size: 8.5pt;
  }
  .row {
    display: flex;
    justify-content: space-between;
    align-items: baseline;
    gap: 10pt;
    font-size: 9.6pt;
  }
  .bold { font-weight: 700; }
  .italic {
    font-style: italic;
    font-size: 9.1pt;
  }
  .courses {
    font-size: 8.4pt;
    margin-top: 1.5pt;
    line-height: 1.25;
  }
  .skills-table {
    width: 100%;
    border-collapse: collapse;
    font-size: 9.1pt;
    line-height: 1.3;
  }
  .skills-table td {
    vertical-align: top;
    padding: 1pt 0;
  }
  .skill-cat {
    width: 82pt;
    padding-left: 2pt;
    padding-right: 10pt;
    white-space: nowrap;
  }
  .skill-items {
    padding-left: 6pt;
  }
  .detail-list {
    list-style: none;
    padding-left: 11pt;
    margin-top: 2pt;
  }
  .detail-list li {
    position: relative;
    font-size: 9pt;
    line-height: 1.27;
    margin-bottom: 1.8pt;
  }
  .detail-list li::before {
    content: "\\25E6";
    position: absolute;
    left: -9pt;
    top: 0;
    font-size: 8pt;
  }
  .compact-bullets > li {
    font-size: 9pt;
    line-height: 1.28;
    margin-bottom: 3pt;
  }
</style>
</head>
<body>
  <header class="cv-header">
    <div>${leftRows}</div>
    <div class="cv-header-right">${rightRows}</div>
  </header>
  ${section("Education", educationHtml)}
  ${section("Skills Summary", skillsHtml)}
  ${section("Experience", experienceHtml)}
  ${section("Projects", projectsHtml)}
  ${section("Publications", publicationsHtml)}
  ${section("Honors and Awards", awardsHtml)}
  ${section("Volunteer Experience", volunteerHtml)}
</body>
</html>`
}

async function generateResumeData({ resume, selfDescription, jobDescription }) {
    const prompt = `Extract and tailor the candidate's resume data into a structured JSON object matching this classic academic LaTeX resume template:
- Header: name, email, phone, portfolio, github (username only), linkedin (username only), leetcode (username only)
- Education: institution, location, degree (with GPA if present), dates, courses
- Skills Summary: categorized TECHNICAL rows only (e.g. Languages, Frameworks, Tools, Platforms) prioritizing relevant skills from the job description. Do NOT include a Soft Skills category.
- Experience: organization, location, role, dates, bullets (short bold title + concise impactful description)
- Projects: title (with short focus tags in parentheses if helpful) + concise description mentioning tech stack and dates if known
- Publications, Honors and Awards, Volunteer Experience (ONLY include if actually present in candidate info)

IMPORTANT RULES:
- Do NOT fabricate fake companies, schools, GPAs, emails, phone numbers, awards, or publications.
- Leave optional fields empty string or empty array if not present in the source material.
- Rewrite bullet descriptions naturally and concisely to highlight alignment with the target job description without sounding AI-generated.
- Aim for a crisp 1-page (max 2-page) ATS-friendly resume.

Candidate Resume:
${resume || "Not provided directly"}

Candidate Self Description:
${selfDescription || "Not provided"}

Target Job Description:
${jobDescription}`

    return await generateStructuredContent({ prompt, schema: resumeDataSchema })
}

async function generateResumePdf({ resume, selfDescription, jobDescription, cachedData = null }) {
    const resumeData = cachedData || await generateResumeData({ resume, selfDescription, jobDescription })
    const html = renderLatexStyleResumeHtml(resumeData)
    const pdfBuffer = await generatePdfFromHtml(html)
    return { pdfBuffer, resumeData }
}

module.exports = {
    generateInterviewReport,
    generateResumeData,
    generateResumePdf,
    evaluateCandidateAnswer,
    sanitizeResumeHtml,
    renderLatexStyleResumeHtml,
    resumeDataSchema,
    closeSharedBrowser
}
