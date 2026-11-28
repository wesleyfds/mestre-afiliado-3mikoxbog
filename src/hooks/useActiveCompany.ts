import { useMemo, useState } from 'react'
import { useApp } from '@/context/AppContext'
import type { Company } from '@/types'

// Empresa "em exibição": para o superadmin é escolhível (cache de sessão),
// para os demais usuários é sempre a própria empresa (imposta pelo servidor).
const SESSION_KEY = 'ma_active_company_id'

export function useActiveCompany() {
  const { currentUser, companies } = useApp()
  const isSuperAdmin = currentUser?.role === 'superadmin'

  const [selectedCompanyId, setSelectedCompanyIdState] = useState<string | null>(() => {
    try {
      return sessionStorage.getItem(SESSION_KEY)
    } catch {
      return null
    }
  })

  const setSelectedCompanyId = (id: string) => {
    setSelectedCompanyIdState(id)
    try {
      sessionStorage.setItem(SESSION_KEY, id)
    } catch {
      /* cache de sessão indisponível — segue sem persistir */
    }
  }

  const activeCompany = useMemo<Company | null>(() => {
    if (isSuperAdmin) {
      return companies.find((c) => c.id === selectedCompanyId) || companies[0] || null
    }
    return companies.find((c) => c.id === currentUser?.companyId) || null
  }, [isSuperAdmin, selectedCompanyId, companies, currentUser])

  return { isSuperAdmin, activeCompany, selectedCompanyId, setSelectedCompanyId }
}
