// Who is logged in, shared by every page (React context: a value any component can read without passing props).
import { createContext, useContext } from 'react'
import type { User } from '../lib/account'

export interface Auth {
  user: User | null
  ready: boolean // false until we have asked the server once
  setUser: (u: User | null) => void
  logout: () => Promise<void>
}

export const AuthContext = createContext<Auth>({
  user: null,
  ready: true,
  setUser: () => {},
  logout: async () => {},
})

export const useAuth = () => useContext(AuthContext)
