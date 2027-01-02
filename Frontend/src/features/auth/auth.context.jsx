import { useEffect, useState } from "react"
import { getMe } from "./services/auth.api"
import { clearStoredToken } from "../../lib/api"
import { AuthContext } from "./authContext"

export const AuthProvider = ({ children }) => {
    const [ user, setUser ] = useState(null)
    const [ loading, setLoading ] = useState(true)

    useEffect(() => {
        const fetchCurrentUser = async () => {
            try {
                const data = await getMe()
                if (data?.user) {
                    setUser(data.user)
                }
            } catch {
                clearStoredToken()
                setUser(null)
            } finally {
                setLoading(false)
            }
        }
        fetchCurrentUser()
    }, [])

    return (
        <AuthContext.Provider value={{ user, setUser, loading, setLoading }}>
            {children}
        </AuthContext.Provider>
    )
}
