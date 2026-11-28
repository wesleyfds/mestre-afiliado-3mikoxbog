// Helper masks and formatters for Brazilian standards (R$, CPF/CNPJ, telefones, datas)

export function applyMask(value: string, mask: string, keep: RegExp = /\d/g): string {
  const chars = value.toUpperCase().match(keep) ?? []
  let i = 0
  let out = ''
  for (const m of mask) {
    if (i >= chars.length) break
    out += m === '0' ? chars[i++] : m
  }
  return out
}

export const CPF_MASK = '000.000.000-00'
export const CNPJ_MASK = '00.000.000/0000-00'
export const CEP_MASK = '00000-000'

export function formatPhoneBR(value: string): string {
  const digits = value.replace(/\D/g, '').replace(/^55(?=\d{10,11}$)/, '')
  return applyMask(digits, digits.length > 10 ? '(00) 00000-0000' : '(00) 0000-0000')
}

export function formatCNPJ(value: string): string {
  return applyMask(value, CNPJ_MASK, /[0-9A-Z]/g)
}

export function formatCurrencyBRL(value: number): string {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  }).format(value)
}

export function formatDateBR(dateStringOrDate: string | Date): string {
  try {
    const d = typeof dateStringOrDate === 'string' ? new Date(dateStringOrDate) : dateStringOrDate
    if (isNaN(d.getTime())) return dateStringOrDate.toString()
    return new Intl.DateTimeFormat('pt-BR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    }).format(d)
  } catch {
    return String(dateStringOrDate)
  }
}

export function formatDateTimeBR(dateStringOrDate: string | Date): string {
  try {
    const d = typeof dateStringOrDate === 'string' ? new Date(dateStringOrDate) : dateStringOrDate
    if (isNaN(d.getTime())) return '-'
    return new Intl.DateTimeFormat('pt-BR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(d)
  } catch {
    return '-'
  }
}
