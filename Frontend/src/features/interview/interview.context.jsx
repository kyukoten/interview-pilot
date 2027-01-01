import { useState } from "react"
import { InterviewContext } from "./interviewContext"

export const InterviewProvider = ({ children }) => {
    const [ generating, setGenerating ] = useState(false)
    const [ loadingReports, setLoadingReports ] = useState(false)
    const [ loadingReport, setLoadingReport ] = useState(false)
    const [ downloadingPdf, setDownloadingPdf ] = useState(false)
    const [ reportError, setReportError ] = useState("")
    const [ pdfError, setPdfError ] = useState("")
    const [ report, setReport ] = useState(null)
    const [ reports, setReports ] = useState([])

    return (
        <InterviewContext.Provider value={{
            generating, setGenerating,
            loadingReports, setLoadingReports,
            loadingReport, setLoadingReport,
            downloadingPdf, setDownloadingPdf,
            reportError, setReportError,
            pdfError, setPdfError,
            report, setReport,
            reports, setReports
        }}>
            {children}
        </InterviewContext.Provider>
    )
}
