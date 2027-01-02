import React, { useState, useRef, useEffect } from 'react'
import "../style/home.scss"
import { useInterview } from '../hooks/useInterview.js'
import { useAuth } from '../../auth/hooks/useAuth.js'
import { useNavigate } from 'react-router'
import ThemeToggle from '../../../components/ThemeToggle.jsx'

const MAX_PDF_SIZE_BYTES = 5 * 1024 * 1024

const scoreClass = (score) =>
    score >= 80 ? 'score--high' : score >= 60 ? 'score--mid' : 'score--low'

const Home = () => {
    const { generating, loadingReports, generateReport, deleteReport, reports } = useInterview()
    const { user, handleLogout } = useAuth()
    const [ jobDescription, setJobDescription ] = useState("")
    const [ selfDescription, setSelfDescription ] = useState("")
    const [ selectedFile, setSelectedFile ] = useState(null)
    const [ isDragging, setIsDragging ] = useState(false)
    const [ validationError, setValidationError ] = useState("")
    const [ pendingDelete, setPendingDelete ] = useState(null)
    const [ deleting, setDeleting ] = useState(false)
    const resumeInputRef = useRef()
    const jdInputRef = useRef()

    const navigate = useNavigate()

    useEffect(() => {
        if (!pendingDelete) return
        const onKeyDown = (e) => {
            if (e.key === "Escape" && !deleting) {
                setPendingDelete(null)
            }
        }
        window.addEventListener("keydown", onKeyDown)
        return () => window.removeEventListener("keydown", onKeyDown)
    }, [ pendingDelete, deleting ])

    const onLogout = async () => {
        await handleLogout()
        navigate('/login')
    }

    const onDeleteReport = (e, id, title) => {
        e.stopPropagation()
        setPendingDelete({ id, title: title || "this interview plan" })
    }

    const confirmDeleteReport = async () => {
        if (!pendingDelete) return
        setDeleting(true)
        try {
            await deleteReport(pendingDelete.id)
            setPendingDelete(null)
        } catch (err) {
            setValidationError(err.response?.data?.message || "Failed to delete interview plan.")
        } finally {
            setDeleting(false)
        }
    }

    const validateAndSetFile = (file) => {
        if (!file) return

        const isPdf = file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf")
        if (!isPdf) {
            setValidationError("Only PDF resume files are supported.")
            return
        }

        if (file.size > MAX_PDF_SIZE_BYTES) {
            setValidationError("Resume PDF must be 5 MB or smaller.")
            return
        }

        setSelectedFile(file)
        setValidationError("")
    }

    const handleFileChange = (e) => {
        if (e.target.files && e.target.files[0]) {
            validateAndSetFile(e.target.files[0])
        }
    }

    const handleDragOver = (e) => {
        e.preventDefault()
        e.stopPropagation()
        if (!isDragging) setIsDragging(true)
    }

    const handleDragLeave = (e) => {
        e.preventDefault()
        e.stopPropagation()
        setIsDragging(false)
    }

    const handleDrop = (e) => {
        e.preventDefault()
        e.stopPropagation()
        setIsDragging(false)
        if (e.dataTransfer.files && e.dataTransfer.files[0]) {
            validateAndSetFile(e.dataTransfer.files[0])
        }
    }

    const handleRemoveFile = (e) => {
        e.preventDefault()
        e.stopPropagation()
        setSelectedFile(null)
        if (resumeInputRef.current) {
            resumeInputRef.current.value = ""
        }
    }

    const jdReady = jobDescription.trim().length >= 20
    const profileReady = Boolean(selectedFile) || selfDescription.trim().length >= 15

    const handleGenerateReport = async () => {
        setValidationError("")

        if (!jdReady) {
            setValidationError("Please paste a job description of at least 20 characters.")
            return
        }

        if (!profileReady) {
            setValidationError("Please upload a PDF resume or enter a short self-description (15+ characters).")
            return
        }

        try {
            const data = await generateReport({
                jobDescription,
                selfDescription,
                resumeFile: selectedFile
            })

            if (data?._id) {
                navigate(`/interview/${data._id}`)
            } else {
                setValidationError("Could not generate interview plan. Please verify backend connection and try again.")
            }
        } catch (err) {
            const errorMsg = err.response?.data?.message || err.message || "An unexpected error occurred while generating your plan."
            setValidationError(errorMsg)
        }
    }

    if (generating) {
        return (
            <main className='loading-screen'>
                <div className='loader-ring' aria-hidden="true" />
                <h2>Building your interview brief…</h2>
                <p className='loading-subtitle'>
                    Matching ATS keywords, identifying skill gaps, and preparing tailored questions.
                </p>
                <div className='loader-bar'>
                    <div className='loader-bar__inner' />
                </div>
            </main>
        )
    }

    return (
        <div className='workspace'>
            {/* ── Left Workspace Sidebar ── */}
            <aside className='sidebar'>
                <div className='sidebar__top'>
                    <div className='sidebar__brand'>
                        <span className='brand-mark' aria-hidden="true">
                            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                                <path d="M12 2L2 7l10 5 10-5-10-5z" />
                                <path d="M2 17l10 5 10-5" />
                                <path d="M2 12l10 5 10-5" />
                            </svg>
                        </span>
                        <span>InterviewPilot</span>
                    </div>

                    <button
                        type='button'
                        className='button sidebar__new-btn'
                        onClick={() => jdInputRef.current?.focus()}
                    >
                        + New analysis
                    </button>

                    <div className='sidebar__section'>
                        <span className='sidebar__label'>Recent plans</span>
                        {loadingReports && reports.length === 0 ? (
                            <p className='sidebar__empty'>Loading plans…</p>
                        ) : reports.length === 0 ? (
                            <p className='sidebar__empty'>Your generated interview briefs will appear here.</p>
                        ) : (
                            <ul className='sidebar__plan-list'>
                                {reports.map(r => (
                                    <li key={r._id} className='sidebar__plan-row'>
                                        <button
                                            type='button'
                                            className='sidebar__plan-btn'
                                            onClick={() => navigate(`/interview/${r._id}`)}
                                        >
                                            <span className='sidebar__plan-title'>{r.title || 'Untitled role'}</span>
                                            <span className={`sidebar__plan-score ${scoreClass(r.matchScore)}`}>
                                                {r.matchScore}%
                                            </span>
                                        </button>
                                        <button
                                            type='button'
                                            className='sidebar__plan-del'
                                            onClick={(e) => onDeleteReport(e, r._id, r.title)}
                                            aria-label={`Delete ${r.title || 'plan'}`}
                                            title='Delete plan'
                                        >
                                            ×
                                        </button>
                                    </li>
                                ))}
                            </ul>
                        )}
                    </div>
                </div>

                <div className='sidebar__footer'>
                    {user && (
                        <div className='sidebar__user'>
                            <span className='sidebar__avatar'>{(user.username || "?").charAt(0).toUpperCase()}</span>
                            <span className='sidebar__username'>{user.username}</span>
                        </div>
                    )}
                    <div className='sidebar__footer-actions'>
                        <ThemeToggle className='sidebar__theme-btn' />
                        <button type='button' onClick={onLogout} className='sidebar__logout'>
                            Log out
                        </button>
                    </div>
                </div>
            </aside>

            {/* ── Main Editorial Canvas ── */}
            <main className='canvas'>
                <header className='canvas-header'>
                    <span className='canvas-header__eyebrow'>Workspace / New Brief</span>
                    <h1>Prepare for your next <em>interview.</em></h1>
                    <p>Paste the target role and attach your resume or bio. InterviewPilot creates a structured ATS breakdown, question bank, and day-by-day study roadmap.</p>
                </header>

                {validationError && (
                    <div className='alert-banner' role='alert'>
                        <span>{validationError}</span>
                    </div>
                )}

                {/* Two-Column Builder Grid (fits 100% zoom cleanly) */}
                <div className='builder-grid'>
                    {/* Step 01: Job Description */}
                    <section className='step-card'>
                        <div className='step-card__head'>
                            <div className='step-card__title-row'>
                                <span className='step-card__num'>01</span>
                                <h2>Target job description</h2>
                            </div>
                            <span className='step-card__meta'>{jobDescription.length} / 5000</span>
                        </div>
                        <textarea
                            ref={jdInputRef}
                            value={jobDescription}
                            onChange={(e) => {
                                setJobDescription(e.target.value)
                                if (validationError) setValidationError("")
                            }}
                            className='step-card__textarea'
                            placeholder={`Paste the role responsibilities and requirements here…\n\ne.g. 'Full-Stack Software Engineer — React, Node.js, MongoDB, Redis caching, Docker, AWS...'`}
                            maxLength={5000}
                        />
                    </section>

                    {/* Step 02: Profile */}
                    <section className='step-card'>
                        <div className='step-card__head'>
                            <div className='step-card__title-row'>
                                <span className='step-card__num'>02</span>
                                <h2>Your profile</h2>
                            </div>
                            <span className='step-card__meta'>PDF or short bio</span>
                        </div>

                        <div className='profile-stack'>
                            <div className='profile-col'>
                                <label className='field-label'>
                                    Resume PDF
                                    <span className='pill-tag'>Best accuracy</span>
                                </label>

                                {selectedFile ? (
                                    <div className='file-chip'>
                                        <p className='file-chip__name'>{selectedFile.name}</p>
                                        <p className='file-chip__meta'>{(selectedFile.size / 1024).toFixed(1)} KB &bull; Ready to parse</p>
                                        <button
                                            type='button'
                                            onClick={handleRemoveFile}
                                            className='file-chip__remove'
                                        >
                                            Remove file
                                        </button>
                                    </div>
                                ) : (
                                    <label
                                        className={`dropzone ${isDragging ? 'dropzone--dragging' : ''}`}
                                        htmlFor='resume'
                                        onDragEnter={handleDragOver}
                                        onDragOver={handleDragOver}
                                        onDragLeave={handleDragLeave}
                                        onDrop={handleDrop}
                                    >
                                        <span className='dropzone__icon'>
                                            <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" /><polyline points="17 8 12 3 7 8" /><line x1="12" y1="3" x2="12" y2="15" /></svg>
                                        </span>
                                        <p className='dropzone__title'>
                                            {isDragging ? 'Drop PDF here' : 'Upload PDF resume'}
                                        </p>
                                        <p className='dropzone__subtitle'>Drag &amp; drop or browse (max 5 MB)</p>
                                        <input
                                            ref={resumeInputRef}
                                            onChange={handleFileChange}
                                            hidden
                                            type='file'
                                            id='resume'
                                            name='resume'
                                            accept='application/pdf,.pdf'
                                        />
                                    </label>
                                )}
                            </div>

                            <div className='profile-col profile-col--grow'>
                                <label className='field-label' htmlFor='selfDescription'>
                                    Quick bio / skills
                                </label>
                                <textarea
                                    value={selfDescription}
                                    onChange={(e) => {
                                        setSelfDescription(e.target.value)
                                        if (validationError) setValidationError("")
                                    }}
                                    id='selfDescription'
                                    name='selfDescription'
                                    className='step-card__textarea step-card__textarea--compact'
                                    maxLength={5000}
                                    placeholder="Summarize your tech stack, years of experience, and recent projects if you don't have a PDF handy…"
                                />
                            </div>
                        </div>
                    </section>
                </div>

                {/* Action Bar */}
                <div className='action-bar'>
                    <div className='action-bar__checks'>
                        <span className={`action-bar__check ${jdReady ? 'action-bar__check--done' : ''}`}>
                            <span className='action-bar__dot' />
                            Job description
                        </span>
                        <span className={`action-bar__check ${profileReady ? 'action-bar__check--done' : ''}`}>
                            <span className='action-bar__dot' />
                            Resume or bio
                        </span>
                    </div>
                    <button
                        type='button'
                        onClick={handleGenerateReport}
                        disabled={generating}
                        className='button primary-button'
                        style={{ padding: '0.72rem 1.4rem' }}
                    >
                        Generate Interview Plan →
                    </button>
                </div>

                {/* Recent Plans Grid */}
                {reports.length > 0 && (
                    <section className='recent-section'>
                        <div className='recent-section__head'>
                            <h2>Saved interview plans</h2>
                            <span>{reports.length} total</span>
                        </div>
                        <ul className='reports-grid'>
                            {reports.map(r => (
                                <li key={r._id} className='report-tile-wrap'>
                                    <button
                                        type='button'
                                        className='report-tile'
                                        onClick={() => navigate(`/interview/${r._id}`)}
                                    >
                                        <div>
                                            <h3 className='report-tile__title'>{r.title || 'Untitled Tech Position'}</h3>
                                            <p className='report-tile__date'>
                                                {new Date(r.createdAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}
                                            </p>
                                        </div>
                                        <div className='report-tile__foot'>
                                            <span className={`report-tile__badge ${scoreClass(r.matchScore)}`}>
                                                {r.matchScore}% match
                                            </span>
                                            <span className='report-tile__arrow'>Open →</span>
                                        </div>
                                    </button>
                                    <button
                                        type='button'
                                        className='report-tile__delete'
                                        onClick={(e) => onDeleteReport(e, r._id, r.title)}
                                        aria-label={`Delete ${r.title || 'plan'}`}
                                        title='Delete plan'
                                    >
                                        ×
                                    </button>
                                </li>
                            ))}
                        </ul>
                    </section>
                )}

                <footer className='canvas-footer'>
                    <span>InterviewPilot &bull; Powered by Google Gemini</span>
                    <a href='https://github.com/kyukoten/interview-pilot' target='_blank' rel='noopener noreferrer'>
                        github.com/kyukoten/interview-pilot
                    </a>
                </footer>
            </main>

            {pendingDelete && (
                <div
                    className='modal-backdrop'
                    role='dialog'
                    aria-modal='true'
                    aria-labelledby='delete-modal-title'
                    onClick={() => { if (!deleting) setPendingDelete(null) }}
                >
                    <div className='confirm-modal' onClick={e => e.stopPropagation()}>
                        <h3 id='delete-modal-title'>Delete interview plan?</h3>
                        <p>
                            Are you sure you want to delete <strong>&ldquo;{pendingDelete.title}&rdquo;</strong>? This removes saved questions, practice scores, and resume drafts permanently.
                        </p>
                        <div className='confirm-modal__actions'>
                            <button
                                type='button'
                                className='button secondary-button'
                                onClick={() => setPendingDelete(null)}
                                disabled={deleting}
                            >
                                Cancel
                            </button>
                            <button
                                type='button'
                                className='button danger-button'
                                onClick={confirmDeleteReport}
                                disabled={deleting}
                            >
                                {deleting ? "Deleting…" : "Delete"}
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    )
}

export default Home
