import { useEffect, useState, type ReactNode } from 'react'
import { account, type User } from '../lib/account'
import { LIVE } from '../lib/api'
import { AuthContext } from '../state/auth'

/** Asks the server once "who am I?" when the site opens. In demo mode there are no accounts. */
export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [ready, setReady] = useState(!LIVE)

  useEffect(() => {
    if (!LIVE) return
    account
      .me()
      .then(setUser)
      .catch(() => setUser(null))
      .finally(() => setReady(true))
  }, [])

  const logout = async () => {
    await account.logout().catch(() => {})
    setUser(null)
  }

  return <AuthContext.Provider value={{ user, ready, setUser, logout }}>{children}</AuthContext.Provider>
}
