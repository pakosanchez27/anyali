import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'

import { api } from '@/api/client'
import type { LoginRequest, RegisterRequest, User } from '@/api/schema'
import { clearLocalData } from '@/offline/db'

type AuthStatus = 'checking' | 'anonymous' | 'authenticated'

type AuthContextValue = {
  status: AuthStatus
  user: User | null
  login: (body: LoginRequest) => Promise<void>
  register: (body: RegisterRequest) => Promise<User>
  logout: () => Promise<void>
  refresh: () => Promise<void>
}

const AuthContext = createContext<AuthContextValue | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<AuthStatus>('checking')
  const [user, setUser] = useState<User | null>(null)

  const refresh = useCallback(async () => {
    try {
      const currentUser = await api.me()
      setUser(currentUser)
      setStatus('authenticated')
    } catch {
      setUser(null)
      setStatus('anonymous')
    }
  }, [])

  useEffect(() => {
    // La promesa difiere la actualización de estado hasta terminar la consulta de sesión.
    void Promise.resolve().then(refresh)
  }, [refresh])

  const value = useMemo<AuthContextValue>(() => ({
    status,
    user,
    refresh,
    login: async (body) => {
      await api.login(body)
      await refresh()
    },
    register: async (body) => {
      const createdUser = await api.register(body)
      setUser(createdUser)
      setStatus('authenticated')
      return createdUser
    },
    logout: async () => {
      try {
        await api.logout()
      } finally {
        await clearLocalData()
        setUser(null)
        setStatus('anonymous')
      }
    },
  }), [refresh, status, user])

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const context = useContext(AuthContext)
  if (!context) throw new Error('useAuth debe usarse dentro de AuthProvider.')
  return context
}
