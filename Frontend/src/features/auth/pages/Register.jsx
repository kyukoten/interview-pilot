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

const Register = () => {
    const navigate = useNavigate()
    const [ username, setUsername ] = useState("")
    const [ email, setEmail ] = useState("")
    const [ password, setPassword ] = useState("")
    const [ error, setError ] = useState("")
    const [ submitting, setSubmitting ] = useState(false)

    const { loading, handleRegister } = useAuth()

    const handleSubmit = async (e) => {
        e.preventDefault()
        setError("")
        setSubmitting(true)
        try {
            await handleRegister({ username, email, password })
            navigate("/")
        } catch (err) {
            setError(err.message || "Registration failed. Please check inputs.")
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
                    <h2>Walk into every interview <em>prepared.</em></h2>
                    <p>Upload your resume once, compare it against target roles, practice answers with an AI STAR coach, and focus only on the gaps that matter.</p>

                    <div className="auth-page__preview-card">
                        <div className="auth-page__preview-top">
                            <div>
                                <div className="auth-page__preview-role">STAR Practice Coach</div>
                                <div className="auth-page__preview-sub">Real-time scoring &amp; polished rewrites</div>
                            </div>
                            <span className="auth-page__preview-score">92/100</span>
                        </div>
                        <div className="auth-page__preview-tags">
                            <span className="auth-page__preview-chip">✓ Situation</span>
                            <span className="auth-page__preview-chip">✓ Task</span>
                            <span className="auth-page__preview-chip">✓ Action</span>
                            <span className="auth-page__preview-chip">✓ Result</span>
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
                        <h1>Create account</h1>
                        <p>Start building tailored interview plans in under a minute.</p>
                    </div>

                    {error && (
                        <div className="auth-error" role="alert">
                            {error}
                        </div>
                    )}

                    <form onSubmit={handleSubmit}>
                        <div className="input-group">
                            <label htmlFor="username">Username</label>
                            <input
                                required
                                value={username}
                                onChange={(e) => setUsername(e.target.value)}
                                type="text"
                                id="username"
                                name='username'
                                autoComplete='username'
                                placeholder='e.g. aditya_dev'
                            />
                        </div>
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
                                autoComplete='new-password'
                                minLength={6}
                                placeholder='Minimum 6 characters'
                            />
                        </div>

                        <button
                            type="submit"
                            disabled={submitting}
                            className='button primary-button'
                            style={{ width: '100%', marginTop: '0.25rem', padding: '0.72rem' }}
                        >
                            {submitting ? "Creating account..." : "Create account"}
                        </button>
                    </form>

                    <p className="auth-footer">
                        Already have an account? <Link to="/login">Sign in</Link>
                    </p>
                </div>
            </section>
        </main>
    )
}

export default Register
