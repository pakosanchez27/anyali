import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'

import { api } from '@/api/client'
import { useAuth } from '@/auth/auth-provider'
import type { Family } from '@/api/schema'

type FamilyContextValue = {
  families: Family[]
  activeFamily: Family | null
  loading: boolean
  setActiveFamilyId: (familyId: string) => void
  refreshFamilies: () => Promise<void>
  replaceFamily: (family: Family) => void
}

const ACTIVE_FAMILY_KEY = 'anyali.active-family-id'
const FamilyContext = createContext<FamilyContextValue | null>(null)

export function FamilyProvider({ children }: { children: ReactNode }) {
  const { status } = useAuth()
  const [families, setFamilies] = useState<Family[]>([])
  const [activeFamilyId, setActiveFamilyIdState] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)

  const refreshFamilies = useCallback(async () => {
    if (status !== 'authenticated') {
      setFamilies([]); setActiveFamilyIdState(null); setLoading(false)
      return
    }
    setLoading(true)
    try {
      const { data } = await api.listFamilies()
      setFamilies(data)
      const savedId = localStorage.getItem(ACTIVE_FAMILY_KEY)
      const nextId = data.some(({ id }) => id === savedId) ? savedId : data[0]?.id ?? null
      setActiveFamilyIdState(nextId)
      if (nextId) localStorage.setItem(ACTIVE_FAMILY_KEY, nextId)
    } finally {
      setLoading(false)
    }
  }, [status])

  useEffect(() => { void Promise.resolve().then(refreshFamilies) }, [refreshFamilies])

  const setActiveFamilyId = useCallback((familyId: string) => {
    if (!families.some(({ id }) => id === familyId)) return
    localStorage.setItem(ACTIVE_FAMILY_KEY, familyId)
    setActiveFamilyIdState(familyId)
  }, [families])

  const replaceFamily = useCallback((family: Family) => {
    setFamilies((current) => current.map((item) => item.id === family.id ? family : item))
  }, [])

  const activeFamily = families.find(({ id }) => id === activeFamilyId) ?? null
  const value = useMemo(() => ({ families, activeFamily, loading, setActiveFamilyId, refreshFamilies, replaceFamily }), [activeFamily, families, loading, refreshFamilies, replaceFamily, setActiveFamilyId])
  return <FamilyContext.Provider value={value}>{children}</FamilyContext.Provider>
}

export function useFamily() {
  const context = useContext(FamilyContext)
  if (!context) throw new Error('useFamily debe usarse dentro de FamilyProvider.')
  return context
}
