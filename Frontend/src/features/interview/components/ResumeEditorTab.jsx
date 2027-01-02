import { useEffect, useState } from "react"
import { getResumeDraft, generateResumeDraft, updateResumeDraft } from "../services/interview.api.js"
import "./resume-editor.scss"

const extractHandle = (raw, patterns = []) => {
    let val = String(raw || "").trim()
    if (!val) return ""
    val = val.replace(/^https?:\/\/(www\.)?/i, "")
    for (const p of patterns) val = val.replace(p, "")
    val = val.replace(/^@/, "").replace(/^\/+|\/+$/g, "")
    return val.split(/[/?#]/)[0] || ""
}

const isSoftSkillsCategory = (category) => /^soft\s*skills?$/i.test(String(category || "").trim())

const normalizeDraft = (raw) => ({
    name: raw?.name || "",
    email: raw?.email || "",
    phone: raw?.phone || "",
    portfolio: raw?.portfolio || "",
    github: extractHandle(raw?.github, [ /^github\.com\//i ]),
    linkedin: extractHandle(raw?.linkedin, [ /^linkedin\.com\/in\//i, /^linkedin\.com\//i ]),
    leetcode: extractHandle(raw?.leetcode, [ /^leetcode\.com\/u\//i, /^leetcode\.com\//i ]),
    education: Array.isArray(raw?.education) ? raw.education : [],
    skillsSummary: Array.isArray(raw?.skillsSummary)
        ? raw.skillsSummary.filter(s => !isSoftSkillsCategory(s?.category))
        : [],
    experience: Array.isArray(raw?.experience)
        ? raw.experience.map(e => ({ ...e, bullets: Array.isArray(e?.bullets) ? e.bullets : [] }))
        : [],
    projects: Array.isArray(raw?.projects) ? raw.projects : [],
    publications: Array.isArray(raw?.publications) ? raw.publications : [],
    honorsAndAwards: Array.isArray(raw?.honorsAndAwards) ? raw.honorsAndAwards : [],
    volunteerExperience: Array.isArray(raw?.volunteerExperience) ? raw.volunteerExperience : []
})

const SectionToggle = ({ title, count, open, onToggle, onAdd, addLabel = "+ Add" }) => (
    <div className="re-sec__head">
        <button type="button" className="re-sec__toggle" onClick={onToggle} aria-expanded={open}>
            <span>{title}</span>
            {typeof count === "number" && <span className="re-sec__count">{count}</span>}
            <span className={`re-sec__chev ${open ? "re-sec__chev--open" : ""}`}>▾</span>
        </button>
        {onAdd && (
            <button type="button" className="re-sec__add" onClick={onAdd}>
                {addLabel}
            </button>
        )}
    </div>
)

const ResumeEditorTab = ({ interviewId, onDownloadPdf, downloadingPdf }) => {
    const [ draft, setDraft ] = useState(null)
    const [ loading, setLoading ] = useState(true)
    const [ generating, setGenerating ] = useState(false)
    const [ saving, setSaving ] = useState(false)
    const [ dirty, setDirty ] = useState(false)
    const [ statusMsg, setStatusMsg ] = useState("")
    const [ error, setError ] = useState("")

    const [ openSecs, setOpenSecs ] = useState({
        header: true,
        education: false,
        skills: true,
        experience: true,
        projects: false,
        publications: false,
        awards: false,
        volunteer: false
    })

    const toggleSec = (key) => setOpenSecs(prev => ({ ...prev, [key]: !prev[key] }))

    useEffect(() => {
        let active = true
        const load = async () => {
            setLoading(true)
            setError("")
            try {
                const data = await getResumeDraft(interviewId)
                if (active && data?.resumeData) {
                    setDraft(normalizeDraft(data.resumeData))
                }
            } catch (err) {
                if (active) setError(err.response?.data?.message || "Failed to load resume draft.")
            } finally {
                if (active) setLoading(false)
            }
        }
        load()
        return () => { active = false }
    }, [ interviewId ])

    const update = (fn) => {
        setDraft(prev => {
            const next = fn(prev)
            return next
        })
        setDirty(true)
        setStatusMsg("")
    }

    const handleGenerate = async () => {
        setGenerating(true)
        setError("")
        setStatusMsg("")
        try {
            const data = await generateResumeDraft(interviewId)
            setDraft(normalizeDraft(data.resumeData))
            setDirty(false)
            setStatusMsg("Draft generated from your resume & target role.")
        } catch (err) {
            setError(err.response?.data?.message || "Failed to generate resume draft.")
        } finally {
            setGenerating(false)
        }
    }

    const handleSave = async () => {
        if (!draft) return false
        setSaving(true)
        setError("")
        setStatusMsg("")
        try {
            const data = await updateResumeDraft({ interviewReportId: interviewId, resumeData: draft })
            setDraft(normalizeDraft(data.resumeData))
            setDirty(false)
            setStatusMsg("Saved.")
            return true
        } catch (err) {
            setError(err.response?.data?.message || "Failed to save resume draft.")
            return false
        } finally {
            setSaving(false)
        }
    }

    const handleSaveAndDownload = async () => {
        const ok = dirty ? await handleSave() : true
        if (ok) {
            await onDownloadPdf(interviewId)
        }
    }

    if (loading) {
        return (
            <div className="re-empty">
                <div className="loader-ring" aria-hidden="true" />
                <p>Loading resume draft…</p>
            </div>
        )
    }

    if (!draft) {
        return (
            <div className="re-empty">
                <h2>Create an editable resume draft</h2>
                <p>Extract your details into a classic academic LaTeX template, edit any field or bullet live, and export a crisp PDF without re-running AI.</p>
                {error && <p className="re-error" role="alert">{error}</p>}
                <button
                    type="button"
                    className="button primary-button"
                    onClick={handleGenerate}
                    disabled={generating}
                >
                    {generating ? "Generating draft…" : "Generate editable draft"}
                </button>
            </div>
        )
    }

    const stripProto = (v) => String(v || "").replace(/^https?:\/\//i, "")

    return (
        <div className="re-root">
            {/* Toolbar */}
            <div className="re-toolbar">
                <div className="re-toolbar__meta">
                    <span className="re-toolbar__title">LaTeX Resume Editor</span>
                    {dirty && <span className="re-badge re-badge--dirty">Unsaved changes</span>}
                    {!dirty && statusMsg && <span className="re-badge re-badge--saved">{statusMsg}</span>}
                </div>
                <div className="re-toolbar__actions">
                    <button
                        type="button"
                        className="button secondary-button"
                        onClick={handleGenerate}
                        disabled={generating || saving || downloadingPdf}
                    >
                        {generating ? "Regenerating…" : "↻ Regenerate"}
                    </button>
                    <button
                        type="button"
                        className="button secondary-button"
                        onClick={handleSave}
                        disabled={!dirty || saving || generating}
                    >
                        {saving ? "Saving…" : "Save draft"}
                    </button>
                    <button
                        type="button"
                        className="button accent-button"
                        onClick={handleSaveAndDownload}
                        disabled={saving || generating || downloadingPdf}
                    >
                        {downloadingPdf ? "Rendering PDF…" : (dirty ? "Save & Download PDF" : "Download PDF")}
                    </button>
                </div>
            </div>

            {error && <p className="re-error" role="alert">{error}</p>}

            <div className="re-grid">
                {/* ── Left: Structured Form Editor ── */}
                <div className="re-editor">
                    {/* Header */}
                    <div className="re-sec">
                        <SectionToggle title="Header" open={openSecs.header} onToggle={() => toggleSec("header")} />
                        {openSecs.header && (
                            <div className="re-sec__body re-fields-2">
                                <label><span>Full name</span><input value={draft.name} onChange={e => update(d => ({ ...d, name: e.target.value }))} /></label>
                                <label><span>Email</span><input value={draft.email} onChange={e => update(d => ({ ...d, email: e.target.value }))} /></label>
                                <label><span>Mobile</span><input value={draft.phone} onChange={e => update(d => ({ ...d, phone: e.target.value }))} /></label>
                                <label><span>Portfolio</span><input value={draft.portfolio} onChange={e => update(d => ({ ...d, portfolio: e.target.value }))} placeholder="yoursite.com" /></label>
                                <label><span>GitHub username</span><input value={draft.github} onChange={e => update(d => ({ ...d, github: extractHandle(e.target.value, [ /^github\.com\//i ]) }))} placeholder="your-username" /></label>
                                <label><span>LinkedIn username</span><input value={draft.linkedin} onChange={e => update(d => ({ ...d, linkedin: extractHandle(e.target.value, [ /^linkedin\.com\/in\//i, /^linkedin\.com\//i ]) }))} placeholder="your-profile-slug" /></label>
                                <label><span>LeetCode username</span><input value={draft.leetcode} onChange={e => update(d => ({ ...d, leetcode: extractHandle(e.target.value, [ /^leetcode\.com\/u\//i, /^leetcode\.com\//i ]) }))} placeholder="your-username" /></label>
                            </div>
                        )}
                    </div>

                    {/* Skills Summary */}
                    <div className="re-sec">
                        <SectionToggle
                            title="Skills Summary"
                            count={draft.skillsSummary.length}
                            open={openSecs.skills}
                            onToggle={() => toggleSec("skills")}
                            onAdd={() => {
                                setOpenSecs(s => ({ ...s, skills: true }))
                                update(d => ({ ...d, skillsSummary: [ ...d.skillsSummary, { category: "", items: "" } ] }))
                            }}
                        />
                        {openSecs.skills && (
                            <div className="re-sec__body">
                                {draft.skillsSummary.map((s, i) => (
                                    <div key={i} className="re-row-inline">
                                        <input
                                            value={s.category}
                                            placeholder="Category"
                                            className="re-cat-input"
                                            onChange={e => update(d => ({
                                                ...d,
                                                skillsSummary: d.skillsSummary.map((x, idx) => idx === i ? { ...x, category: e.target.value } : x)
                                            }))}
                                        />
                                        <input
                                            value={s.items}
                                            placeholder="React, Node.js, MongoDB…"
                                            onChange={e => update(d => ({
                                                ...d,
                                                skillsSummary: d.skillsSummary.map((x, idx) => idx === i ? { ...x, items: e.target.value } : x)
                                            }))}
                                        />
                                        <button type="button" className="re-del" title="Remove row" onClick={() => update(d => ({ ...d, skillsSummary: d.skillsSummary.filter((_, idx) => idx !== i) }))}>×</button>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>

                    {/* Education */}
                    <div className="re-sec">
                        <SectionToggle
                            title="Education"
                            count={draft.education.length}
                            open={openSecs.education}
                            onToggle={() => toggleSec("education")}
                            onAdd={() => {
                                setOpenSecs(s => ({ ...s, education: true }))
                                update(d => ({ ...d, education: [ ...d.education, { institution: "", location: "", degree: "", dates: "", courses: "" } ] }))
                            }}
                        />
                        {openSecs.education && (
                            <div className="re-sec__body">
                                {draft.education.map((edu, i) => (
                                    <div key={i} className="re-item-card">
                                        <button type="button" className="re-item-del" title="Remove" onClick={() => update(d => ({ ...d, education: d.education.filter((_, idx) => idx !== i) }))}>×</button>
                                        <div className="re-fields-2">
                                            <label><span>Institution</span><input value={edu.institution || ""} onChange={e => update(d => ({ ...d, education: d.education.map((x, idx) => idx === i ? { ...x, institution: e.target.value } : x) }))} /></label>
                                            <label><span>Location</span><input value={edu.location || ""} onChange={e => update(d => ({ ...d, education: d.education.map((x, idx) => idx === i ? { ...x, location: e.target.value } : x) }))} /></label>
                                            <label><span>Degree / GPA</span><input value={edu.degree || ""} onChange={e => update(d => ({ ...d, education: d.education.map((x, idx) => idx === i ? { ...x, degree: e.target.value } : x) }))} /></label>
                                            <label><span>Dates</span><input value={edu.dates || ""} onChange={e => update(d => ({ ...d, education: d.education.map((x, idx) => idx === i ? { ...x, dates: e.target.value } : x) }))} /></label>
                                        </div>
                                        <label><span>Courses</span><input value={edu.courses || ""} onChange={e => update(d => ({ ...d, education: d.education.map((x, idx) => idx === i ? { ...x, courses: e.target.value } : x) }))} /></label>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>

                    {/* Experience */}
                    <div className="re-sec">
                        <SectionToggle
                            title="Experience"
                            count={draft.experience.length}
                            open={openSecs.experience}
                            onToggle={() => toggleSec("experience")}
                            onAdd={() => {
                                setOpenSecs(s => ({ ...s, experience: true }))
                                update(d => ({ ...d, experience: [ ...d.experience, { organization: "", location: "", role: "", dates: "", bullets: [ { title: "", description: "" } ] } ] }))
                            }}
                        />
                        {openSecs.experience && (
                            <div className="re-sec__body">
                                {draft.experience.map((exp, i) => (
                                    <div key={i} className="re-item-card">
                                        <button type="button" className="re-item-del" title="Remove" onClick={() => update(d => ({ ...d, experience: d.experience.filter((_, idx) => idx !== i) }))}>×</button>
                                        <div className="re-fields-2">
                                            <label><span>Organization</span><input value={exp.organization || ""} onChange={e => update(d => ({ ...d, experience: d.experience.map((x, idx) => idx === i ? { ...x, organization: e.target.value } : x) }))} /></label>
                                            <label><span>Location</span><input value={exp.location || ""} onChange={e => update(d => ({ ...d, experience: d.experience.map((x, idx) => idx === i ? { ...x, location: e.target.value } : x) }))} /></label>
                                            <label><span>Role</span><input value={exp.role || ""} onChange={e => update(d => ({ ...d, experience: d.experience.map((x, idx) => idx === i ? { ...x, role: e.target.value } : x) }))} /></label>
                                            <label><span>Dates</span><input value={exp.dates || ""} onChange={e => update(d => ({ ...d, experience: d.experience.map((x, idx) => idx === i ? { ...x, dates: e.target.value } : x) }))} /></label>
                                        </div>
                                        <div className="re-bullets">
                                            <div className="re-bullets__head">
                                                <span>Bullets</span>
                                                <button type="button" className="re-sec__add" onClick={() => update(d => ({
                                                    ...d,
                                                    experience: d.experience.map((x, idx) => idx === i ? { ...x, bullets: [ ...x.bullets, { title: "", description: "" } ] } : x)
                                                }))}>+ Bullet</button>
                                            </div>
                                            {exp.bullets.map((b, bi) => (
                                                <div key={bi} className="re-bullet-row">
                                                    <input
                                                        value={b.title || ""}
                                                        placeholder="Label"
                                                        className="re-bullet-title"
                                                        onChange={e => update(d => ({
                                                            ...d,
                                                            experience: d.experience.map((x, idx) => idx === i ? {
                                                                ...x,
                                                                bullets: x.bullets.map((bl, bIdx) => bIdx === bi ? { ...bl, title: e.target.value } : bl)
                                                            } : x)
                                                        }))}
                                                    />
                                                    <textarea
                                                        rows={2}
                                                        value={b.description || ""}
                                                        placeholder="Impact & metric…"
                                                        onChange={e => update(d => ({
                                                            ...d,
                                                            experience: d.experience.map((x, idx) => idx === i ? {
                                                                ...x,
                                                                bullets: x.bullets.map((bl, bIdx) => bIdx === bi ? { ...bl, description: e.target.value } : bl)
                                                            } : x)
                                                        }))}
                                                    />
                                                    <button type="button" className="re-del" title="Remove bullet" onClick={() => update(d => ({
                                                        ...d,
                                                        experience: d.experience.map((x, idx) => idx === i ? { ...x, bullets: x.bullets.filter((_, bIdx) => bIdx !== bi) } : x)
                                                    }))}>×</button>
                                                </div>
                                            ))}
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>

                    {/* Projects */}
                    <div className="re-sec">
                        <SectionToggle
                            title="Projects"
                            count={draft.projects.length}
                            open={openSecs.projects}
                            onToggle={() => toggleSec("projects")}
                            onAdd={() => {
                                setOpenSecs(s => ({ ...s, projects: true }))
                                update(d => ({ ...d, projects: [ ...d.projects, { title: "", description: "" } ] }))
                            }}
                        />
                        {openSecs.projects && (
                            <div className="re-sec__body">
                                {draft.projects.map((p, i) => (
                                    <div key={i} className="re-item-card">
                                        <button type="button" className="re-item-del" title="Remove" onClick={() => update(d => ({ ...d, projects: d.projects.filter((_, idx) => idx !== i) }))}>×</button>
                                        <label><span>Title</span><input value={p.title || ""} onChange={e => update(d => ({ ...d, projects: d.projects.map((x, idx) => idx === i ? { ...x, title: e.target.value } : x) }))} /></label>
                                        <label><span>Description</span><textarea rows={2} value={p.description || ""} onChange={e => update(d => ({ ...d, projects: d.projects.map((x, idx) => idx === i ? { ...x, description: e.target.value } : x) }))} /></label>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>

                    {/* Publications */}
                    <div className="re-sec">
                        <SectionToggle
                            title="Publications"
                            count={draft.publications.length}
                            open={openSecs.publications}
                            onToggle={() => toggleSec("publications")}
                            onAdd={() => {
                                setOpenSecs(s => ({ ...s, publications: true }))
                                update(d => ({ ...d, publications: [ ...d.publications, { title: "", description: "" } ] }))
                            }}
                        />
                        {openSecs.publications && (
                            <div className="re-sec__body">
                                {draft.publications.map((p, i) => (
                                    <div key={i} className="re-item-card">
                                        <button type="button" className="re-item-del" title="Remove" onClick={() => update(d => ({ ...d, publications: d.publications.filter((_, idx) => idx !== i) }))}>×</button>
                                        <label><span>Title</span><input value={p.title || ""} onChange={e => update(d => ({ ...d, publications: d.publications.map((x, idx) => idx === i ? { ...x, title: e.target.value } : x) }))} /></label>
                                        <label><span>Description</span><input value={p.description || ""} onChange={e => update(d => ({ ...d, publications: d.publications.map((x, idx) => idx === i ? { ...x, description: e.target.value } : x) }))} /></label>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>

                    {/* Honors & Awards */}
                    <div className="re-sec">
                        <SectionToggle
                            title="Honors and Awards"
                            count={draft.honorsAndAwards.length}
                            open={openSecs.awards}
                            onToggle={() => toggleSec("awards")}
                            onAdd={() => {
                                setOpenSecs(s => ({ ...s, awards: true }))
                                update(d => ({ ...d, honorsAndAwards: [ ...d.honorsAndAwards, "" ] }))
                            }}
                        />
                        {openSecs.awards && (
                            <div className="re-sec__body">
                                {draft.honorsAndAwards.map((a, i) => (
                                    <div key={i} className="re-row-inline">
                                        <input
                                            value={a}
                                            placeholder="Award or honor…"
                                            onChange={e => update(d => ({
                                                ...d,
                                                honorsAndAwards: d.honorsAndAwards.map((x, idx) => idx === i ? e.target.value : x)
                                            }))}
                                        />
                                        <button type="button" className="re-del" title="Remove" onClick={() => update(d => ({ ...d, honorsAndAwards: d.honorsAndAwards.filter((_, idx) => idx !== i) }))}>×</button>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>

                    {/* Volunteer Experience */}
                    <div className="re-sec">
                        <SectionToggle
                            title="Volunteer Experience"
                            count={draft.volunteerExperience.length}
                            open={openSecs.volunteer}
                            onToggle={() => toggleSec("volunteer")}
                            onAdd={() => {
                                setOpenSecs(s => ({ ...s, volunteer: true }))
                                update(d => ({ ...d, volunteerExperience: [ ...d.volunteerExperience, { organization: "", location: "", role: "", dates: "" } ] }))
                            }}
                        />
                        {openSecs.volunteer && (
                            <div className="re-sec__body">
                                {draft.volunteerExperience.map((v, i) => (
                                    <div key={i} className="re-item-card">
                                        <button type="button" className="re-item-del" title="Remove" onClick={() => update(d => ({ ...d, volunteerExperience: d.volunteerExperience.filter((_, idx) => idx !== i) }))}>×</button>
                                        <div className="re-fields-2">
                                            <label><span>Organization</span><input value={v.organization || ""} onChange={e => update(d => ({ ...d, volunteerExperience: d.volunteerExperience.map((x, idx) => idx === i ? { ...x, organization: e.target.value } : x) }))} /></label>
                                            <label><span>Location</span><input value={v.location || ""} onChange={e => update(d => ({ ...d, volunteerExperience: d.volunteerExperience.map((x, idx) => idx === i ? { ...x, location: e.target.value } : x) }))} /></label>
                                            <label><span>Role / summary</span><input value={v.role || ""} onChange={e => update(d => ({ ...d, volunteerExperience: d.volunteerExperience.map((x, idx) => idx === i ? { ...x, role: e.target.value } : x) }))} /></label>
                                            <label><span>Dates</span><input value={v.dates || ""} onChange={e => update(d => ({ ...d, volunteerExperience: d.volunteerExperience.map((x, idx) => idx === i ? { ...x, dates: e.target.value } : x) }))} /></label>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                </div>

                {/* ── Right: Live A4 LaTeX Paper Preview ── */}
                <div className="re-preview-wrap">
                    <div className="re-paper" aria-label="Live resume preview">
                        <header className="lp-header">
                            <div>
                                <div className="lp-name">{draft.name || "Your Name"}</div>
                                {draft.portfolio && <div>Portfolio: {stripProto(draft.portfolio)}</div>}
                                {draft.github && <div>GitHub: github.com/{draft.github}</div>}
                                {draft.linkedin && <div>LinkedIn: linkedin.com/in/{draft.linkedin}</div>}
                            </div>
                            <div className="lp-header-right">
                                {draft.email && <div>Email: {draft.email}</div>}
                                {draft.phone && <div>Mobile: {draft.phone}</div>}
                                {draft.leetcode && <div>LeetCode: leetcode.com/u/{draft.leetcode}</div>}
                            </div>
                        </header>

                        {draft.education.length > 0 && (
                            <section className="lp-sec">
                                <h2>Education</h2>
                                <ul className="lp-list">
                                    {draft.education.map((edu, i) => (
                                        <li key={i}>
                                            <div className="lp-row"><span className="lp-bold">{edu.institution}</span><span>{edu.location}</span></div>
                                            <div className="lp-row lp-italic"><span>{edu.degree}</span><span>{edu.dates}</span></div>
                                            {edu.courses && <div className="lp-courses"><em><strong>Courses:</strong> {edu.courses}</em></div>}
                                        </li>
                                    ))}
                                </ul>
                            </section>
                        )}

                        {draft.skillsSummary.length > 0 && (
                            <section className="lp-sec">
                                <h2>Skills Summary</h2>
                                <table className="lp-skills">
                                    <tbody>
                                        {draft.skillsSummary.map((s, i) => (
                                            <tr key={i}>
                                                <td className="lp-skill-cat">&bull;&nbsp;&nbsp;<strong>{s.category}:</strong></td>
                                                <td>{s.items}</td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </section>
                        )}

                        {draft.experience.length > 0 && (
                            <section className="lp-sec">
                                <h2>Experience</h2>
                                <ul className="lp-list">
                                    {draft.experience.map((exp, i) => (
                                        <li key={i}>
                                            <div className="lp-row"><span className="lp-bold">{exp.organization}</span><span>{exp.location}</span></div>
                                            <div className="lp-row lp-italic"><span>{exp.role}</span><span>{exp.dates}</span></div>
                                            {exp.bullets?.length > 0 && (
                                                <ul className="lp-details">
                                                    {exp.bullets.map((b, bi) => (
                                                        <li key={bi}>{b.title ? <><strong>{b.title}:</strong> {b.description}</> : b.description}</li>
                                                    ))}
                                                </ul>
                                            )}
                                        </li>
                                    ))}
                                </ul>
                            </section>
                        )}

                        {draft.projects.length > 0 && (
                            <section className="lp-sec">
                                <h2>Projects</h2>
                                <ul className="lp-list lp-compact">
                                    {draft.projects.map((p, i) => (
                                        <li key={i}><strong>{p.title}:</strong> {p.description}</li>
                                    ))}
                                </ul>
                            </section>
                        )}

                        {draft.publications.length > 0 && (
                            <section className="lp-sec">
                                <h2>Publications</h2>
                                <ul className="lp-list lp-compact">
                                    {draft.publications.map((p, i) => (
                                        <li key={i}><strong>{p.title}:</strong> {p.description}</li>
                                    ))}
                                </ul>
                            </section>
                        )}

                        {draft.honorsAndAwards.length > 0 && (
                            <section className="lp-sec">
                                <h2>Honors and Awards</h2>
                                <ul className="lp-list lp-compact">
                                    {draft.honorsAndAwards.map((a, i) => (
                                        <li key={i}>{a}</li>
                                    ))}
                                </ul>
                            </section>
                        )}

                        {draft.volunteerExperience.length > 0 && (
                            <section className="lp-sec">
                                <h2>Volunteer Experience</h2>
                                <ul className="lp-list">
                                    {draft.volunteerExperience.map((v, i) => (
                                        <li key={i}>
                                            <div className="lp-row"><span className="lp-bold">{v.organization}</span><span>{v.location}</span></div>
                                            <div className="lp-row lp-italic"><span>{v.role}</span><span>{v.dates}</span></div>
                                        </li>
                                    ))}
                                </ul>
                            </section>
                        )}
                    </div>
                </div>
            </div>
        </div>
    )
}

export default ResumeEditorTab
