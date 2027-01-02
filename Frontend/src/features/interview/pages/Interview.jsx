import React, { useState, useEffect } from 'react'
import '../style/interview.scss'
import { useInterview } from '../hooks/useInterview.js'
import { evaluateAnswer } from '../services/interview.api.js'
import ResumeEditorTab from '../components/ResumeEditorTab.jsx'
import { buildReportMarkdown, downloadMarkdownFile } from '../utils/exportMarkdown.js'
import { useNavigate, useParams } from 'react-router'
import ThemeToggle from '../../../components/ThemeToggle.jsx'

const FollowUpItem = ({ question, questionType, jobDescription }) => {
    const [ open, setOpen ] = useState(false)
    const [ answer, setAnswer ] = useState("")
    const [ grading, setGrading ] = useState(false)
    const [ result, setResult ] = useState(null)
    const [ err, setErr ] = useState("")

    const handleGrade = async () => {
        if (!answer.trim()) {
            setErr("Write a quick reply to this follow-up first.")
            return
        }
        setErr("")
        setGrading(true)
        try {
            const data = await evaluateAnswer({
                question,
                userAnswer: answer,
                questionType,
                jobDescription
            })
            setResult(data.evaluation)
        } catch (e) {
            setErr(e.response?.data?.message || e.message || "Failed to grade follow-up.")
        } finally {
            setGrading(false)
        }
    }

    return (
        <div className='followup-item'>
            <div className='followup-item__row'>
                <p className='followup-item__q'>{question}</p>
                <button
                    type='button'
                    className='followup-item__btn'
                    onClick={() => setOpen(o => !o)}
                >
                    {open ? 'Hide' : (result ? `Score: ${result.score}%` : 'Answer')}
                </button>
            </div>
            {open && (
                <div className='followup-item__body'>
                    <textarea
                        rows={2}
                        value={answer}
                        onChange={(e) => setAnswer(e.target.value)}
                        placeholder='Draft a brief follow-up reply…'
                        disabled={grading}
                        maxLength={10000}
                    />
                    {err && <p className='practice-box__error' role='alert'>{err}</p>}
                    <div className='followup-item__actions'>
                        <button
                            type='button'
                            className='button accent-button'
                            style={{ padding: '0.35rem 0.8rem', fontSize: '0.76rem' }}
                            onClick={handleGrade}
                            disabled={grading}
                        >
                            {grading ? 'Grading…' : (result ? 'Re-grade' : 'Grade follow-up')}
                        </button>
                    </div>
                    {result && (
                        <div className='followup-item__result'>
                            <span className={`q-card__practiced-badge ${
                                result.score >= 80 ? 'score--high' :
                                result.score >= 60 ? 'score--mid' : 'score--low'
                            }`}>
                                {result.score}/100
                            </span>
                            <p>{result.feedback}</p>
                        </div>
                    )}
                </div>
            )}
        </div>
    )
}

const QuestionCard = ({
    item,
    index,
    questionType = "technical",
    jobDescription = "",
    interviewReportId = "",
    savedAttempt = null,
    onAttemptSaved,
    onAttemptCleared
}) => {
    const [ open, setOpen ] = useState(index === 0)
    const [ activeTab, setActiveTab ] = useState('practice')
    const [ userAnswer, setUserAnswer ] = useState(savedAttempt?.userAnswer || "")
    const [ evaluating, setEvaluating ] = useState(false)
    const [ evaluation, setEvaluation ] = useState(savedAttempt?.evaluation || null)
    const [ error, setError ] = useState("")

    const [ timerSeconds, setTimerSeconds ] = useState(savedAttempt?.durationSeconds || 0)
    const [ timerRunning, setTimerRunning ] = useState(false)

    // Clean recorder state machine:
    // 'idle'      -> ready for a new take (0:00, shows Speak)
    // 'recording' -> mic & timer running (Pause | Done | Start over)
    // 'paused'    -> mic & timer paused mid-take (Resume | Done | Start over)
    // 'finished'  -> take ended or already saved (shows duration + Start over; no resume)
    const speechSupported = typeof window !== "undefined" &&
        Boolean(window.SpeechRecognition || window.webkitSpeechRecognition)
    const [ sessionState, setSessionState ] = useState(
        savedAttempt && (savedAttempt.userAnswer || savedAttempt.evaluation) ? 'finished' : 'idle'
    )
    const recognitionRef = React.useRef(null)
    const manualStopRef = React.useRef(false)

    const stopRecognition = () => {
        manualStopRef.current = true
        if (recognitionRef.current) {
            try { recognitionRef.current.stop() } catch { /* ignore */ }
            recognitionRef.current = null
        }
    }

    useEffect(() => {
        return () => {
            manualStopRef.current = true
            if (recognitionRef.current) {
                try { recognitionRef.current.stop() } catch { /* ignore */ }
            }
        }
    }, [])

    useEffect(() => {
        let interval = null
        if (timerRunning) {
            interval = setInterval(() => {
                setTimerSeconds(s => s + 1)
            }, 1000)
        }
        return () => clearInterval(interval)
    }, [ timerRunning ])

    const startRecording = ({ fresh = false } = {}) => {
        if (fresh) {
            setUserAnswer("")
            setEvaluation(null)
            setTimerSeconds(0)
        }
        setError("")

        if (!speechSupported) {
            setSessionState('recording')
            setTimerRunning(true)
            return
        }

        const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition
        const recognition = new SpeechRecognition()
        recognition.continuous = true
        recognition.interimResults = false
        recognition.lang = "en-US"
        manualStopRef.current = false

        recognition.onresult = (event) => {
            let added = ""
            for (let i = event.resultIndex; i < event.results.length; i++) {
                if (event.results[i].isFinal) {
                    added += `${event.results[i][0].transcript} `
                }
            }
            if (added.trim()) {
                setUserAnswer(prev => (prev ? `${prev.trim()} ${added.trim()}` : added.trim()))
            }
        }

        recognition.onerror = (event) => {
            const code = event?.error
            if (manualStopRef.current || code === "aborted") {
                return
            }
            if (code === "no-speech") {
                setError("No speech detected. Speak closer to your mic or try again.")
                return
            }
            const messages = {
                "not-allowed": "Microphone permission denied. Allow mic access in browser settings (or open http://127.0.0.1:5173 in Chrome).",
                "service-not-allowed": "Speech recognition is blocked by this browser. Try opening the app in Chrome or Edge.",
                "audio-capture": "No microphone found. Check that your mic is plugged in and not muted.",
                "network": "Speech recognition service could not be reached. Check your internet connection or use Chrome."
            }
            manualStopRef.current = true
            recognitionRef.current = null
            setSessionState(prev => (prev === 'recording' ? 'paused' : 'idle'))
            setTimerRunning(false)
            setError(messages[code] || `Microphone dictation error (${code || "unknown"}).`)
        }

        recognition.onend = () => {
            recognitionRef.current = null
            if (!manualStopRef.current) {
                setSessionState('paused')
                setTimerRunning(false)
            }
        }

        recognitionRef.current = recognition
        setSessionState('recording')
        setTimerRunning(true)
        recognition.start()
    }

    const handlePause = () => {
        stopRecognition()
        setSessionState('paused')
        setTimerRunning(false)
    }

    const handleDone = () => {
        stopRecognition()
        setSessionState('finished')
        setTimerRunning(false)
    }

    const handleStartOver = () => {
        stopRecognition()
        setSessionState('idle')
        setUserAnswer("")
        setEvaluation(null)
        setTimerSeconds(0)
        setTimerRunning(false)
        setError("")
        if (savedAttempt && onAttemptCleared) {
            onAttemptCleared()
        }
    }

    const formatTime = (secs) => {
        const m = Math.floor(secs / 60)
        const s = secs % 60
        return `${m}:${s < 10 ? '0' : ''}${s}`
    }

    const handleEvaluate = async () => {
        if (!userAnswer.trim()) {
            setError("Please write or speak your answer before grading.")
            return
        }
        stopRecognition()
        setTimerRunning(false)
        setSessionState('finished')
        setError("")
        setEvaluating(true)
        try {
            const data = await evaluateAnswer({
                question: item.question,
                userAnswer,
                questionType,
                jobDescription,
                interviewReportId,
                questionIndex: index,
                durationSeconds: timerSeconds
            })
            setEvaluation(data.evaluation)
            if (data.savedAttempt && onAttemptSaved) {
                onAttemptSaved(data.savedAttempt)
            }
        } catch (err) {
            setError(err.response?.data?.message || err.message || "Failed to evaluate answer")
        } finally {
            setEvaluating(false)
        }
    }

    const wordCount = userAnswer.trim().split(/\s+/).filter(Boolean).length

    return (
        <div className={`q-card ${open ? 'q-card--open' : ''}`}>
            <button
                type='button'
                className='q-card__header'
                onClick={() => setOpen(o => !o)}
                aria-expanded={open}
            >
                <span className='q-card__index'>{String(index + 1).padStart(2, '0')}</span>
                <span className='q-card__question'>{item.question}</span>
                {evaluation && (
                    <span className={`q-card__practiced-badge ${
                        evaluation.score >= 80 ? 'score--high' :
                        evaluation.score >= 60 ? 'score--mid' : 'score--low'
                    }`}>
                        {evaluation.score}%
                    </span>
                )}
                <span className={`q-card__chevron ${open ? 'q-card__chevron--open' : ''}`}>
                    <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="6 9 12 15 18 9" /></svg>
                </span>
            </button>

            {open && (
                <div className='q-card__body'>
                    <div className='q-card__tabs'>
                        <button
                            type="button"
                            className={`q-card__tab-btn ${activeTab === 'practice' ? 'q-card__tab-btn--active' : ''}`}
                            onClick={() => setActiveTab('practice')}
                        >
                            Practice &amp; grade {evaluation ? `(${evaluation.score}%)` : ''}
                        </button>
                        <button
                            type="button"
                            className={`q-card__tab-btn ${activeTab === 'guide' ? 'q-card__tab-btn--active' : ''}`}
                            onClick={() => setActiveTab('guide')}
                        >
                            Model answer
                        </button>
                    </div>

                    {activeTab === 'guide' ? (
                        <>
                            <div className='q-card__section'>
                                <span className='q-card__tag q-card__tag--intention'>Interviewer intent</span>
                                <p>{item.intention}</p>
                            </div>
                            <div className='q-card__section'>
                                <span className='q-card__tag q-card__tag--answer'>Model answer</span>
                                <p>{item.answer}</p>
                            </div>
                        </>
                    ) : (
                        <div className='practice-box'>
                            <div className='practice-box__header'>
                                <span>
                                    {sessionState === 'recording' && 'Listening… speak naturally and click Done when finished.'}
                                    {sessionState === 'paused' && 'Take paused — resume to continue or click Done to finish.'}
                                    {sessionState === 'finished' && 'Take finished — edit your answer if needed, then grade or start over.'}
                                    {sessionState === 'idle' && 'Answer first before peeking at the model answer (aim for ~2 min).'}
                                </span>
                                <div className='practice-box__controls'>
                                    <span className={`practice-box__timer ${sessionState === 'recording' ? 'practice-box__timer--live' : ''}`}>
                                        {sessionState === 'recording' ? '● ' : ''}{formatTime(timerSeconds)}
                                    </span>

                                    {sessionState === 'idle' && (
                                        <button
                                            type="button"
                                            onClick={() => startRecording({ fresh: true })}
                                            disabled={evaluating}
                                            className='practice-box__mic-btn'
                                            title={speechSupported ? 'Record your answer with microphone' : 'Start timed practice'}
                                        >
                                            {speechSupported && (
                                                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                                                    <path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3z" />
                                                    <path d="M19 10v2a7 7 0 0 1-14 0v-2" />
                                                    <line x1="12" y1="19" x2="12" y2="22" />
                                                </svg>
                                            )}
                                            {speechSupported ? 'Speak' : 'Start timer'}
                                        </button>
                                    )}

                                    {sessionState === 'recording' && (
                                        <>
                                            <button
                                                type="button"
                                                onClick={handlePause}
                                                className='practice-box__ctrl-btn practice-box__ctrl-btn--pause'
                                            >
                                                Pause
                                            </button>
                                            <button
                                                type="button"
                                                onClick={handleDone}
                                                className='practice-box__ctrl-btn practice-box__ctrl-btn--end'
                                            >
                                                Done
                                            </button>
                                            <button
                                                type="button"
                                                onClick={handleStartOver}
                                                className='practice-box__ctrl-btn practice-box__ctrl-btn--reset'
                                            >
                                                Start over
                                            </button>
                                        </>
                                    )}

                                    {sessionState === 'paused' && (
                                        <>
                                            <button
                                                type="button"
                                                onClick={() => startRecording({ fresh: false })}
                                                className='practice-box__ctrl-btn practice-box__ctrl-btn--resume'
                                            >
                                                Resume
                                            </button>
                                            <button
                                                type="button"
                                                onClick={handleDone}
                                                className='practice-box__ctrl-btn practice-box__ctrl-btn--end'
                                            >
                                                Done
                                            </button>
                                            <button
                                                type="button"
                                                onClick={handleStartOver}
                                                className='practice-box__ctrl-btn practice-box__ctrl-btn--reset'
                                            >
                                                Start over
                                            </button>
                                        </>
                                    )}

                                    {sessionState === 'finished' && (
                                        <button
                                            type="button"
                                            onClick={handleStartOver}
                                            disabled={evaluating}
                                            className='practice-box__ctrl-btn practice-box__ctrl-btn--reset'
                                        >
                                            Start over
                                        </button>
                                    )}
                                </div>
                            </div>

                            <textarea
                                className='practice-box__textarea'
                                placeholder="Use STAR: Situation (context), Task (goal/problem), Action (your specific steps), and Result (quantified outcome)…"
                                value={userAnswer}
                                onChange={(e) => setUserAnswer(e.target.value)}
                                disabled={evaluating}
                                maxLength={10000}
                            />

                            {error && <p className='practice-box__error' role='alert'>{error}</p>}

                            <div className='practice-box__actions'>
                                <span className='practice-box__word-count'>{wordCount} {wordCount === 1 ? 'word' : 'words'}</span>
                                <div className='practice-box__btn-group'>
                                    <button
                                        type="button"
                                        className='button accent-button'
                                        style={{ padding: '0.45rem 1rem', fontSize: '0.8rem' }}
                                        onClick={handleEvaluate}
                                        disabled={evaluating || sessionState === 'recording'}
                                    >
                                        {evaluating ? 'Grading…' : (evaluation ? 'Re-grade with AI' : 'Grade with AI')}
                                    </button>
                                </div>
                            </div>

                            {evaluation && (
                                <div className='evaluation-card'>
                                    <div className='evaluation-card__header'>
                                        <div>
                                            <span className='evaluation-card__eyebrow'>STAR Evaluation</span>
                                            <h3 className='evaluation-card__title'>Coach Score</h3>
                                        </div>
                                        <div className={`evaluation-card__score-badge ${
                                            evaluation.score >= 80 ? 'evaluation-card__score-badge--high' :
                                            evaluation.score >= 60 ? 'evaluation-card__score-badge--mid' :
                                            'evaluation-card__score-badge--low'
                                        }`}>
                                            <span>{evaluation.score}</span>
                                            <small>/100</small>
                                        </div>
                                    </div>

                                    <div>
                                        <span className='evaluation-card__label'>STAR Checklist</span>
                                        <div className='evaluation-card__star-grid'>
                                            <div className={`evaluation-card__star-item ${evaluation.starChecklist?.situation ? 'evaluation-card__star-item--yes' : 'evaluation-card__star-item--no'}`}>
                                                {evaluation.starChecklist?.situation ? '✓' : '✕'} Situation
                                            </div>
                                            <div className={`evaluation-card__star-item ${evaluation.starChecklist?.task ? 'evaluation-card__star-item--yes' : 'evaluation-card__star-item--no'}`}>
                                                {evaluation.starChecklist?.task ? '✓' : '✕'} Task
                                            </div>
                                            <div className={`evaluation-card__star-item ${evaluation.starChecklist?.action ? 'evaluation-card__star-item--yes' : 'evaluation-card__star-item--no'}`}>
                                                {evaluation.starChecklist?.action ? '✓' : '✕'} Action
                                            </div>
                                            <div className={`evaluation-card__star-item ${evaluation.starChecklist?.result ? 'evaluation-card__star-item--yes' : 'evaluation-card__star-item--no'}`}>
                                                {evaluation.starChecklist?.result ? '✓' : '✕'} Result
                                            </div>
                                        </div>
                                    </div>

                                    <div className='evaluation-card__feedback'>
                                        <strong>Feedback: </strong>
                                        {evaluation.feedback}
                                    </div>

                                    {evaluation.strengths?.length > 0 && (
                                        <div>
                                            <span className='evaluation-card__label evaluation-card__label--green'>Strengths</span>
                                            <ul className='evaluation-card__list'>
                                                {evaluation.strengths.map((str, idx) => (
                                                    <li key={idx}>{str}</li>
                                                ))}
                                            </ul>
                                        </div>
                                    )}

                                    {evaluation.improvements?.length > 0 && (
                                        <div>
                                            <span className='evaluation-card__label evaluation-card__label--amber'>Improvements</span>
                                            <ul className='evaluation-card__list'>
                                                {evaluation.improvements.map((imp, idx) => (
                                                    <li key={idx}>{imp}</li>
                                                ))}
                                            </ul>
                                        </div>
                                    )}

                                    {evaluation.improvedAnswer && (
                                        <div className='evaluation-card__improved'>
                                            <h4>Polished version</h4>
                                            <p>{evaluation.improvedAnswer}</p>
                                        </div>
                                    )}

                                    {evaluation.followUpQuestions?.length > 0 && (
                                        <div className='followup-box'>
                                            <span className='evaluation-card__label'>Interviewer follow-ups</span>
                                            <div className='followup-box__list'>
                                                {evaluation.followUpQuestions.slice(0, 2).map((fq, idx) => (
                                                    <FollowUpItem
                                                        key={idx}
                                                        question={fq}
                                                        questionType={questionType}
                                                        jobDescription={jobDescription}
                                                    />
                                                ))}
                                            </div>
                                        </div>
                                    )}
                                </div>
                            )}
                        </div>
                    )}
                </div>
            )}
        </div>
    )
}

const RoadMapDay = ({ day, completedSet, onToggleTask }) => (
    <div className='roadmap-day'>
        <div className='roadmap-day__header'>
            <span className='roadmap-day__badge'>Day {day.day}</span>
            <h3 className='roadmap-day__focus'>{day.focus}</h3>
        </div>
        <ul className='roadmap-day__tasks'>
            {(day.tasks || []).map((task, i) => {
                const taskKey = `${day.day}-${i}`
                const checked = completedSet.has(taskKey)
                return (
                    <li key={taskKey} className={checked ? 'roadmap-task--done' : ''}>
                        <label className='roadmap-task'>
                            <input
                                type='checkbox'
                                checked={checked}
                                onChange={() => onToggleTask(taskKey, !checked)}
                            />
                            <span>{task}</span>
                        </label>
                    </li>
                )
            })}
        </ul>
    </div>
)

const Interview = () => {
    const [ activeNav, setActiveNav ] = useState('technical')
    const [ exportedMsg, setExportedMsg ] = useState("")
    const {
        report,
        loadingReport,
        downloadingPdf,
        reportError,
        pdfError,
        getResumePdf,
        recordPracticeAttempt,
        removePracticeAttempt,
        toggleRoadmapItem
    } = useInterview()
    const { interviewId } = useParams()
    const navigate = useNavigate()

    if (loadingReport) {
        return (
            <main className='loading-screen'>
                <div className='loader-ring' aria-hidden="true" />
                <h2>Opening your interview brief…</h2>
            </main>
        )
    }

    if (reportError || !report) {
        return (
            <main className='loading-screen'>
                <h2>{reportError || "Interview report not found."}</h2>
                <button
                    type='button'
                    className='button primary-button'
                    onClick={() => navigate('/')}
                >
                    ← Back to workspace
                </button>
            </main>
        )
    }

    const technicalQuestions = report.technicalQuestions || []
    const behavioralQuestions = report.behavioralQuestions || []
    const preparationPlan = report.preparationPlan || []
    const skillGaps = report.skillGaps || []
    const practiceAttempts = Array.isArray(report.practiceAttempts) ? report.practiceAttempts : []
    const completedTasksArr = Array.isArray(report.completedRoadmapTasks) ? report.completedRoadmapTasks : []
    const completedTasksSet = new Set(completedTasksArr)
    const totalRoadmapTasks = preparationPlan.reduce((sum, day) => sum + (day.tasks?.length || 0), 0)
    const roadmapPct = totalRoadmapTasks > 0 ? Math.round((completedTasksArr.length / totalRoadmapTasks) * 100) : 0
    const totalQuestions = technicalQuestions.length + behavioralQuestions.length
    const avgPracticeScore = practiceAttempts.length > 0
        ? Math.round(practiceAttempts.reduce((sum, a) => sum + (a.evaluation?.score || 0), 0) / practiceAttempts.length)
        : null

    const getAttempt = (type, idx) =>
        practiceAttempts.find(a => a.questionType === type && a.questionIndex === idx) || null

    const scoreColor =
        report.matchScore >= 80 ? 'score--high' :
            report.matchScore >= 60 ? 'score--mid' : 'score--low'

    const atsData = report.atsAnalysis || {
        breakdown: {
            keywordMatch: Math.max(30, Math.round(report.matchScore * 0.95)),
            technicalSkills: report.matchScore,
            softSkills: Math.min(95, Math.round(report.matchScore * 1.05)),
            experienceLevel: Math.max(40, Math.round(report.matchScore * 0.9))
        },
        matchedKeywords: [],
        missingKeywords: skillGaps.filter(g => g.severity === 'high' || g.severity === 'medium').map(g => g.skill).slice(0, 8),
        recommendations: [
            "Naturally embed the missing technical keywords into your work experience bullet points.",
            "Use clear action verbs and quantify outcomes (e.g. 'Improved response time by 40% using Redis').",
            "Keep styling ATS-friendly by using clean linear hierarchy without complex multi-column tables."
        ]
    }

    const handleExportMarkdown = () => {
        const md = buildReportMarkdown(report, atsData)
        const slug = (report.title || "interview-plan").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")
        downloadMarkdownFile(`${slug || "interview-plan"}.md`, md)
        setExportedMsg("Exported .md")
        setTimeout(() => setExportedMsg(""), 2000)
    }

    const tabs = [
        { id: 'technical', label: 'Technical', count: technicalQuestions.length },
        { id: 'behavioral', label: 'Behavioral', count: behavioralQuestions.length },
        { id: 'ats', label: 'ATS Matrix', count: (atsData.matchedKeywords?.length || 0) + (atsData.missingKeywords?.length || 0) },
        { id: 'roadmap', label: 'Study Roadmap', count: `${preparationPlan.length}d` },
        { id: 'resume', label: 'Resume Editor', count: 'LaTeX' },
    ]

    return (
        <div className='report-shell'>
            {/* ── Sticky Top Header & Tab Bar ── */}
            <header className='report-topbar'>
                <div className='report-topbar__inner'>
                    <div className='report-topbar__row'>
                        <div className='report-topbar__left'>
                            <button
                                type='button'
                                className='report-topbar__back'
                                onClick={() => navigate('/')}
                            >
                                ← Workspace
                            </button>
                            <div className='report-topbar__heading'>
                                <h1>{report.title || "Interview Brief"}</h1>
                                {report.createdAt && (
                                    <p>Generated {new Date(report.createdAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}</p>
                                )}
                            </div>
                        </div>

                        <div className='report-topbar__actions'>
                            <ThemeToggle />
                            <button
                                type='button'
                                onClick={handleExportMarkdown}
                                className='button secondary-button topbar-export-btn'
                                title='Download study guide as Markdown'
                            >
                                {exportedMsg || 'Export .md'}
                            </button>
                            <span className={`report-topbar__score-pill ${scoreColor}`}>
                                {report.matchScore}% match
                            </span>
                            <div className='pdf-btn-split'>
                                <button
                                    type='button'
                                    onClick={() => { getResumePdf(interviewId) }}
                                    disabled={downloadingPdf}
                                    className='button primary-button'
                                    title={report.cachedResumeUpdatedAt ? 'Downloads cached LaTeX resume PDF instantly' : 'Generates tailored LaTeX resume PDF'}
                                >
                                    <svg width="14" height="14" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" /><polyline points="7 10 12 15 17 10" /><line x1="12" y1="15" x2="12" y2="3" /></svg>
                                    {downloadingPdf ? "Generating PDF…" : "Resume PDF"}
                                </button>
                                {report.cachedResumeUpdatedAt && (
                                    <button
                                        type='button'
                                        onClick={() => { getResumePdf(interviewId, { refresh: true }) }}
                                        disabled={downloadingPdf}
                                        className='button secondary-button pdf-refresh-btn'
                                        title='Regenerate tailored resume PDF with AI'
                                        aria-label='Regenerate resume PDF'
                                    >
                                        ↻
                                    </button>
                                )}
                            </div>
                        </div>
                    </div>

                    <nav className='report-topbar__tabs' aria-label='Report sections'>
                        {tabs.map(tab => (
                            <button
                                key={tab.id}
                                type='button'
                                className={`report-topbar__tab ${activeNav === tab.id ? 'report-topbar__tab--active' : ''}`}
                                onClick={() => setActiveNav(tab.id)}
                            >
                                {tab.label}
                                <span className='report-topbar__tab-count'>{tab.count}</span>
                            </button>
                        ))}
                    </nav>
                </div>
            </header>

            {pdfError && (
                <div className='pdf-error-bar'>
                    <p role='alert'>{pdfError}</p>
                </div>
            )}

            {/* ── 2-Column Content & Sticky Summary Rail (full width on Resume Editor) ── */}
            <div className={`report-body ${activeNav === 'resume' ? 'report-body--wide' : ''}`}>
                <main className='report-main'>
                    {activeNav === 'technical' && (
                        <>
                            <div className='section-intro'>
                                <h2>Technical questions</h2>
                                <span>{technicalQuestions.length} prompts</span>
                            </div>
                            <div className='q-list'>
                                {technicalQuestions.map((q, i) => (
                                    <QuestionCard
                                        key={`tech-${i}`}
                                        item={q}
                                        index={i}
                                        questionType="technical"
                                        jobDescription={report.jobDescription}
                                        interviewReportId={interviewId}
                                        savedAttempt={getAttempt("technical", i)}
                                        onAttemptSaved={recordPracticeAttempt}
                                        onAttemptCleared={() => removePracticeAttempt(interviewId, "technical", i)}
                                    />
                                ))}
                            </div>
                        </>
                    )}

                    {activeNav === 'behavioral' && (
                        <>
                            <div className='section-intro'>
                                <h2>Behavioral questions</h2>
                                <span>{behavioralQuestions.length} prompts</span>
                            </div>
                            <div className='q-list'>
                                {behavioralQuestions.map((q, i) => (
                                    <QuestionCard
                                        key={`beh-${i}`}
                                        item={q}
                                        index={i}
                                        questionType="behavioral"
                                        jobDescription={report.jobDescription}
                                        interviewReportId={interviewId}
                                        savedAttempt={getAttempt("behavioral", i)}
                                        onAttemptSaved={recordPracticeAttempt}
                                        onAttemptCleared={() => removePracticeAttempt(interviewId, "behavioral", i)}
                                    />
                                ))}
                            </div>
                        </>
                    )}

                    {activeNav === 'ats' && (
                        <section className='ats-section'>
                            <div className='section-intro'>
                                <h2>ATS resume analytics</h2>
                                <span>{atsData.matchedKeywords?.length || 0} matched &bull; {atsData.missingKeywords?.length || 0} missing</span>
                            </div>

                            <div className='ats-metrics-grid'>
                                <div className='ats-metric-card'>
                                    <div className='ats-metric-card__header'>
                                        <span>Keyword Density</span>
                                        <strong>{atsData.breakdown?.keywordMatch || 0}%</strong>
                                    </div>
                                    <div className='ats-progress-bar'>
                                        <div className='ats-progress-bar__fill ats-progress-bar__fill--keyword' style={{ width: `${atsData.breakdown?.keywordMatch || 0}%` }}></div>
                                    </div>
                                    <p className='ats-metric-card__sub'>Alignment with job keywords</p>
                                </div>

                                <div className='ats-metric-card'>
                                    <div className='ats-metric-card__header'>
                                        <span>Technical Skills</span>
                                        <strong>{atsData.breakdown?.technicalSkills || 0}%</strong>
                                    </div>
                                    <div className='ats-progress-bar'>
                                        <div className='ats-progress-bar__fill ats-progress-bar__fill--tech' style={{ width: `${atsData.breakdown?.technicalSkills || 0}%` }}></div>
                                    </div>
                                    <p className='ats-metric-card__sub'>Required tech stack coverage</p>
                                </div>

                                <div className='ats-metric-card'>
                                    <div className='ats-metric-card__header'>
                                        <span>Soft Skills &amp; Impact</span>
                                        <strong>{atsData.breakdown?.softSkills || 0}%</strong>
                                    </div>
                                    <div className='ats-progress-bar'>
                                        <div className='ats-progress-bar__fill ats-progress-bar__fill--soft' style={{ width: `${atsData.breakdown?.softSkills || 0}%` }}></div>
                                    </div>
                                    <p className='ats-metric-card__sub'>Communication &amp; ownership</p>
                                </div>

                                <div className='ats-metric-card'>
                                    <div className='ats-metric-card__header'>
                                        <span>Experience &amp; Scope</span>
                                        <strong>{atsData.breakdown?.experienceLevel || 0}%</strong>
                                    </div>
                                    <div className='ats-progress-bar'>
                                        <div className='ats-progress-bar__fill ats-progress-bar__fill--exp' style={{ width: `${atsData.breakdown?.experienceLevel || 0}%` }}></div>
                                    </div>
                                    <p className='ats-metric-card__sub'>Role seniority alignment</p>
                                </div>
                            </div>

                            <div className='ats-keyword-grid'>
                                <div className='ats-keyword-box'>
                                    <div className='ats-keyword-box__header'>
                                        <h3>Matched keywords</h3>
                                        <span className='ats-count-badge ats-count-badge--green'>{atsData.matchedKeywords?.length || 0}</span>
                                    </div>
                                    <p className='ats-keyword-box__desc'>Already visible in your resume or bio.</p>
                                    <div className='ats-keyword-tags'>
                                        {atsData.matchedKeywords && atsData.matchedKeywords.length > 0 ? (
                                            atsData.matchedKeywords.map((kw, i) => (
                                                <span key={i} className='kw-tag kw-tag--matched'>✓ {kw}</span>
                                            ))
                                        ) : (
                                            <span style={{ color: 'var(--text-muted)', fontSize: '0.82rem' }}>
                                                {report.atsAnalysis ? 'No direct keywords detected.' : 'Regenerate this report to compute matched keywords.'}
                                            </span>
                                        )}
                                    </div>
                                </div>

                                <div className='ats-keyword-box'>
                                    <div className='ats-keyword-box__header'>
                                        <h3>Missing keywords</h3>
                                        <span className='ats-count-badge ats-count-badge--amber'>{atsData.missingKeywords?.length || 0}</span>
                                    </div>
                                    <p className='ats-keyword-box__desc'>Weave these naturally into experience bullets.</p>
                                    <div className='ats-keyword-tags'>
                                        {atsData.missingKeywords && atsData.missingKeywords.length > 0 ? (
                                            atsData.missingKeywords.map((kw, i) => (
                                                <span key={i} className='kw-tag kw-tag--missing'>+ {kw}</span>
                                            ))
                                        ) : (
                                            <span style={{ color: 'var(--text-muted)', fontSize: '0.82rem' }}>No major keywords missing.</span>
                                        )}
                                    </div>
                                </div>
                            </div>

                            {atsData.recommendations && atsData.recommendations.length > 0 && (
                                <div className='ats-recommendations-card'>
                                    <h3>Recommendations</h3>
                                    <ul className='ats-recommendations-list'>
                                        {atsData.recommendations.map((rec, i) => (
                                            <li key={i}>{rec}</li>
                                        ))}
                                    </ul>
                                </div>
                            )}
                        </section>
                    )}

                    {activeNav === 'roadmap' && (
                        <>
                            <div className='section-intro'>
                                <h2>Study roadmap</h2>
                                <span>{completedTasksArr.length} / {totalRoadmapTasks} tasks done ({roadmapPct}%)</span>
                            </div>
                            <div className='roadmap-progress-strip'>
                                <div className='sidebar-mini-bar'>
                                    <div style={{ width: `${roadmapPct}%`, background: 'var(--success)' }} />
                                </div>
                            </div>
                            <div className='roadmap-list'>
                                {preparationPlan.map((day) => (
                                    <RoadMapDay
                                        key={day.day}
                                        day={day}
                                        completedSet={completedTasksSet}
                                        onToggleTask={(taskKey, completed) => toggleRoadmapItem(interviewId, taskKey, completed)}
                                    />
                                ))}
                            </div>
                        </>
                    )}

                    {activeNav === 'resume' && (
                        <ResumeEditorTab
                            interviewId={interviewId}
                            onDownloadPdf={getResumePdf}
                            downloadingPdf={downloadingPdf}
                        />
                    )}
                </main>

                {activeNav !== 'resume' && <aside className='summary-rail'>
                    <div className='match-score'>
                        <p className='match-score__label'>Overall match</p>
                        <div
                            className={`match-score__ring ${scoreColor}`}
                            style={{ '--score': Math.max(0, Math.min(100, report.matchScore || 0)) }}
                        >
                            <div className='match-score__ring-inner'>
                                <span className='match-score__value'>{report.matchScore}</span>
                                <span className='match-score__pct'>%</span>
                            </div>
                        </div>
                        <p className='match-score__sub'>
                            {report.matchScore >= 80 ? 'Strong match for this role' :
                             report.matchScore >= 60 ? 'Moderate match — close key gaps' :
                             'Needs focused preparation'}
                        </p>
                    </div>

                    <div className='sidebar-ats-breakdown'>
                        <div className='sidebar-ats-item'>
                            <span>Keywords</span>
                            <div className='sidebar-mini-bar'>
                                <div style={{ width: `${atsData.breakdown?.keywordMatch || 0}%`, background: 'var(--accent)' }} />
                            </div>
                            <span>{atsData.breakdown?.keywordMatch || 0}%</span>
                        </div>
                        <div className='sidebar-ats-item'>
                            <span>Technical</span>
                            <div className='sidebar-mini-bar'>
                                <div style={{ width: `${atsData.breakdown?.technicalSkills || 0}%`, background: 'var(--bar-tech)' }} />
                            </div>
                            <span>{atsData.breakdown?.technicalSkills || 0}%</span>
                        </div>
                        <div className='sidebar-ats-item'>
                            <span>Soft skills</span>
                            <div className='sidebar-mini-bar'>
                                <div style={{ width: `${atsData.breakdown?.softSkills || 0}%`, background: 'var(--success)' }} />
                            </div>
                            <span>{atsData.breakdown?.softSkills || 0}%</span>
                        </div>
                        <div className='sidebar-ats-item'>
                            <span>Experience</span>
                            <div className='sidebar-mini-bar'>
                                <div style={{ width: `${atsData.breakdown?.experienceLevel || 0}%`, background: 'var(--warning)' }} />
                            </div>
                            <span>{atsData.breakdown?.experienceLevel || 0}%</span>
                        </div>
                    </div>

                    <div className='summary-divider' />

                    <div className='practice-progress'>
                        <div className='practice-progress__head'>
                            <span>Practice progress</span>
                            <strong>{practiceAttempts.length}/{totalQuestions}</strong>
                        </div>
                        <div className='sidebar-mini-bar'>
                            <div style={{
                                width: `${totalQuestions > 0 ? Math.round((practiceAttempts.length / totalQuestions) * 100) : 0}%`,
                                background: 'var(--accent)'
                            }} />
                        </div>
                        <p className='practice-progress__sub'>
                            {avgPracticeScore !== null
                                ? `Average STAR score: ${avgPracticeScore}%`
                                : 'Grade an answer to save progress'}
                        </p>
                    </div>

                    <div className='summary-divider' />

                    <div className='skill-gaps'>
                        <p className='skill-gaps__label'>Skill gaps</p>
                        <div className='skill-gaps__list'>
                            {skillGaps.map((gap, i) => (
                                <span key={i} className={`skill-tag skill-tag--${gap.severity}`}>
                                    {gap.skill}
                                </span>
                            ))}
                        </div>
                    </div>
                </aside>}
            </div>
        </div>
    )
}

export default Interview
