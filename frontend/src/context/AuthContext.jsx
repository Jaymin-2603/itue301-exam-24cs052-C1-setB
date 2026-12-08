import { useCallback, useMemo, useState } from 'react'
import AuthContext from './authContext.js'
const SESSION_KEY = 'medislot-session'

function readSession() {
  try {
    const session = JSON.parse(localStorage.getItem(SESSION_KEY) || 'null')
    return {
      user: session?.user ?? null,
      token: session?.token ?? null,
      role: session?.role ?? session?.user?.role ?? null,
    }
  } catch {
    return { user: null, token: null, role: null }
  }
}

export function AuthProvider({ children }) {
  const [session, setSession] = useState(readSession)

  const login = useCallback(({ user, token, role }) => {
    const nextSession = { user, token, role: role ?? user?.role ?? null }
    setSession(nextSession)
    localStorage.setItem(SESSION_KEY, JSON.stringify(nextSession))
  }, [])

  const logout = useCallback(() => {
    setSession({ user: null, token: null, role: null })
    localStorage.removeItem(SESSION_KEY)
  }, [])

  const value = useMemo(() => ({ ...session, login, logout }), [session, login, logout])

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

