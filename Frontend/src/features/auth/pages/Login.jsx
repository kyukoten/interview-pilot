import React, { useState } from 'react'
import { useNavigate, Link } from 'react-router'
import "../auth.form.scss"
import { useAuth } from '../hooks/useAuth'
import ThemeToggle from '../../../components/ThemeToggle.jsx'

const BrandLogo = ({ teal = false }) => (
    <span className={`brand-mark ${teal ? 'brand-mark--teal' : ''}`} aria-hidden="true">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M12 2L2 7l10 5 10-5-10-5z" />
            <path d="M2 17l10 5 10-5" />
            <path d="M2 12l10 5 10-5" />
        </svg>
    </span>
)

const Login = () => {
    const { loading, handleLogin } = useAuth()
    const navigate = useNavigate()

    const [ email, setEmail ] = useState("")
    const [ password, setPassword ] = useState("")
    const [ error, setError ] = useState("")
    const [ submitting, setSubmitting ] = useState(false)

    const handleSubmit = async (e) => {
        e.preventDefault()
        setError("")
        setSubmitting(true)
        try {
            await handleLogin({ email, password })
            navigate('/')
        } catch (err) {
            setError(err.message || "Invalid email or password.")
        } finally {
            setSubmitting(false)
        }
    }

    if (loading) {
        return (
            <main className="auth-loading-screen">
                <div className="spinner"></div>
                <p>Checking session...</p>
            </main>
        )
    }

    return (
        <main className="auth-page">
            <aside className="auth-page__showcase">
                <div className="auth-page__brand">
                    <BrandLogo teal />
                    <span>InterviewPilot</span>
                </div>

                <div className="auth-page__pitch">
                    <h2>Turn any job post into a <em>clear</em> interview plan.</h2>
                    <p>Analyze ATS keywords against your resume, drill technical and behavioral questions with STAR feedback, and export a tailored PDF in seconds.</p>

                    <div className="auth-page__preview-card">
                        <div className="auth-page__preview-top">
                            <div>
                                <div className="auth-page__preview-role">Full-Stack Engineer (MERN)</div>
                                <div className="auth-page__preview-sub">ATS matrix &bull; 10 questions &bull; 7-day plan</div>
                            </div>
                            <span className="auth-page__preview-score">84%</span>
                        </div>
                        <div className="auth-page__preview-tags">
                            <span className="auth-page__preview-chip">✓ React</span>
                            <span className="auth-page__preview-chip">✓ Node.js</span>
                            <span className="auth-page__preview-chip">✓ MongoDB</span>
                            <span className="auth-page__preview-chip">+ Redis</span>
                            <span className="auth-page__preview-chip">+ Docker</span>
                        </div>
                    </div>
                </div>

                <div className="auth-page__showcase-foot">
                    Built with React, Express, MongoDB &amp; Google Gemini
                </div>
            </aside>

            <section className="auth-page__form-side">
                <div className="auth-theme-slot">
                    <ThemeToggle />
                </div>
                <div className="form-container">
                    <div className="auth-mobile-brand">
                        <BrandLogo />
                        <span>InterviewPilot</span>
                    </div>

                    <div className="auth-header">
                        <h1>Sign in</h1>
                        <p>Enter your credentials to open your workspace.</p>
                    </div>

                    {error && (
                        <div className="auth-error" role="alert">
                            {error}
                        </div>
                    )}

                    <form onSubmit={handleSubmit}>
                        <div className="input-group">
                            <label htmlFor="email">Email</label>
                            <input
                                required
                                value={email}
                                onChange={(e) => setEmail(e.target.value)}
                                type="email"
                                id="email"
                                name='email'
                                autoComplete='email'
                                placeholder='you@example.com'
                            />
                        </div>
                        <div className="input-group">
                            <label htmlFor="password">Password</label>
                            <input
                                required
                                value={password}
                                onChange={(e) => setPassword(e.target.value)}
                                type="password"
                                id="password"
                                name='password'
                                autoComplete='current-password'
                                placeholder='Enter your password'
                            />
                        </div>
                        <button
                            type="submit"
                            disabled={submitting}
                            className='button primary-button'
                            style={{ width: '100%', marginTop: '0.25rem', padding: '0.72rem' }}
                        >
                            {submitting ? "Signing in..." : "Sign in"}
                        </button>
                    </form>

                    <p className="auth-footer">
                        New to InterviewPilot? <Link to="/register">Create an account</Link>
                    </p>
                </div>
            </section>
        </main>
    )
}

export default Login
