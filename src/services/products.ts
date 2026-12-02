import pb from '@/lib/pocketbase/client'
import { formatCurrencyBRL } from '@/lib/formatters'

// --------------------------------------------------------------------- types

export type ProductStatus = 'active' | 'inactive'
export type OfferType = 'main' | 'regular' | 'combo' | 'discount'

export interface Product {
  id: string
  companyId: string
  name: string
  description: string
  presentation: string
  composition: string
  warranty: string
  category: string
  notes: string
  knowledge: string
  status: ProductStatus
  media: string[]
  /** Descrição POR mídia: { nomeDoArquivo: "o que é e quando a IA usa" } */
  mediaInfo: Record<string, string>
  created: string
  updated: string
}

export interface ProductOffer {
  id: string
  companyId: string
  productId: string
  name: string
  price: number
  type: OfferType
  checkoutUrl: string
  installments: string
  status: ProductStatus
  created: string
  updated: string
}

export const OFFER_TYPE_LABELS: Record<OfferType, string> = {
  main: 'Principal',
  regular: 'Regular',
  combo: 'Combo',
  discount: 'Desconto',
}

export const PRODUCT_STATUS_LABELS: Record<ProductStatus, string> = {
  active: 'Ativo',
  inactive: 'Inativo',
}

// Nota fixa de validade dos preços, definida pela equipe (valores de 30/11/2026).
export const PRICES_VALID_NOTE =
  'Preços válidos para 30/11/2026. Consulte a equipe antes de anunciar valores alterados.'

// ------------------------------------------------------------------- mapping

interface RawRecord {
  id: string
  company?: string
  product?: string
  name?: string
  description?: string
  presentation?: string
  composition?: string
  warranty?: string
  category?: string
  notes?: string
  knowledge?: string
  status?: string
  price?: number
  type?: string
  checkoutUrl?: string
  installments?: string
  media?: string[]
  mediaInfo?: string | Record<string, unknown>
  created?: string
  updated?: string
  expand?: { product?: { id: string; company?: string } }
}

const mapProduct = (r: RawRecord): Product => ({
  id: r.id,
  companyId: r.company || r.expand?.product?.company || '',
  name: r.name || '',
  description: r.description || '',
  presentation: r.presentation || '',
  composition: r.composition || '',
  warranty: r.warranty || '',
  category: r.category || '',
  notes: r.notes || '',
  knowledge: r.knowledge || '',
  status: r.status === 'inactive' ? 'inactive' : 'active',
  media: Array.isArray(r.media) ? r.media : [],
  mediaInfo: parseMediaInfo(r.mediaInfo),
  created: r.created || '',
  updated: r.updated || '',
})

/** media_info chega como string JSON (campo json da coleção) ou objeto. */
const parseMediaInfo = (raw: RawRecord['mediaInfo']): Record<string, string> => {
  let obj: unknown = raw
  if (typeof raw === 'string') {
    try {
      obj = JSON.parse(raw || '{}')
    } catch {
      obj = {}
    }
  }
  const out: Record<string, string> = {}
  if (obj && typeof obj === 'object' && !Array.isArray(obj)) {
    for (const [k, v] of Object.entries(obj as Record<string, unknown>)) {
      const desc = String(v ?? '').trim()
      if (k && desc) out[k] = desc
    }
  }
  return out
}

const mapOffer = (r: RawRecord): ProductOffer => ({
  id: r.id,
  companyId: r.company || r.expand?.product?.company || '',
  productId: r.product || r.expand?.product?.id || '',
  name: r.name || '',
  price: typeof r.price === 'number' ? r.price : 0,
  type: (['main', 'regular', 'combo', 'discount'].includes(r.type || '')
    ? r.type
    : 'regular') as OfferType,
  checkoutUrl: r.checkoutUrl || '',
  installments: r.installments || '',
  status: r.status === 'inactive' ? 'inactive' : 'active',
  created: r.created || '',
  updated: r.updated || '',
})

// ------------------------------------------------------------------ offering

export const offerPriceBRL = (o: ProductOffer): string => formatCurrencyBRL(o.price)

// ------------------------------------------------------------------- reading

/** Produtos da empresa ativa (a API rule do servidor também isola por empresa). */
export const fetchProducts = async (companyId: string): Promise<Product[]> => {
  if (!companyId) return []
  const recs = await pb.collection('products').getFullList({
    filter: `company = "${companyId}"`,
    sort: 'name',
  })
  return recs.map((r) => mapProduct(r as unknown as RawRecord))
}

/** Ofertas de um produto (ou de todos os produtos, quando productId é vazio). */
export const fetchOffers = async (
  companyId: string,
  productId?: string,
): Promise<ProductOffer[]> => {
  if (!companyId) return []
  const parts = [`company = "${companyId}"`]
  if (productId) parts.push(`product = "${productId}"`)
  const recs = await pb.collection('product_offers').getFullList({
    filter: parts.join(' && '),
    sort: '-created',
  })
  return recs.map((r) => mapOffer(r as unknown as RawRecord))
}

// ------------------------------------------------------------------- writing

const productPayload = (p: Partial<Product>) => ({
  name: p.name,
  description: p.description,
  presentation: p.presentation,
  composition: p.composition,
  warranty: p.warranty,
  category: p.category,
  notes: p.notes,
  knowledge: p.knowledge,
  status: p.status,
})

export const createProduct = async (
  companyId: string,
  data: Partial<Product>,
  files: File[] = [],
): Promise<Product> => {
  const form = new FormData()
  Object.entries(productPayload(data)).forEach(([k, v]) => {
    if (v !== undefined && v !== null) form.append(k, String(v))
  })
  form.append('company', companyId)
  files.forEach((f) => form.append('media', f))
  const rec = await pb.collection('products').create(form)
  return mapProduct(rec as unknown as RawRecord)
}

export const updateProduct = async (
  id: string,
  data: Partial<Product>,
  files: File[] = [],
): Promise<Product> => {
  const form = new FormData()
  Object.entries(productPayload(data)).forEach(([k, v]) => {
    if (v !== undefined && v !== null) form.append(k, String(v))
  })
  files.forEach((f) => form.append('media', f))
  const rec = await pb.collection('products').update(id, form)
  return mapProduct(rec as unknown as RawRecord)
}

/** Substitui a lista de mídias do produto (o PocketBase precisa dos nomes de
 * arquivo restantes + os novos arquivos num único update multipart). */
export const updateProductMedia = async (
  id: string,
  remaining: string[],
  files: File[] = [],
): Promise<Product> => {
  const form = new FormData()
  if (remaining.length === 0) {
    // Lista vazia limpa o campo: token vazio é obrigatório no PocketBase.
    form.append('media', '')
  } else {
    remaining.forEach((f) => form.append('media', f))
  }
  files.forEach((f) => form.append('media', f))
  const rec = await pb.collection('products').update(id, form)
  return mapProduct(rec as unknown as RawRecord)
}

/**
 * Salva a descrição de uma ou mais mídias (POST /backend/v1/products/{id}/media-info).
 * O backend faz MERGE por arquivo: chaves não enviadas são preservadas; descrições
 * de arquivos removidos da galeria saem do JSON no servidor.
 */
export const saveMediaInfo = async (
  productId: string,
  info: Record<string, string>,
): Promise<Record<string, string>> => {
  const res = (await pb.send(`/backend/v1/products/${productId}/media-info`, {
    method: 'POST',
    body: { info },
  })) as { ok?: boolean; mediaInfo?: Record<string, string> }
  return res?.mediaInfo || {}
}

export const deleteProduct = async (id: string): Promise<void> => {
  await pb.collection('products').delete(id)
}

export const toggleProductStatus = async (product: Product): Promise<Product> => {
  const next: ProductStatus = product.status === 'active' ? 'inactive' : 'active'
  return updateProduct(product.id, { status: next })
}

const offerPayload = (o: Partial<ProductOffer>) => ({
  name: o.name,
  price: o.price,
  type: o.type,
  checkoutUrl: o.checkoutUrl,
  installments: o.installments,
  status: o.status,
})

export const createOffer = async (
  product: Product,
  data: Partial<ProductOffer>,
): Promise<ProductOffer> => {
  const rec = await pb.collection('product_offers').create({
    ...offerPayload(data),
    product: product.id,
    company: product.companyId || undefined,
  })
  return mapOffer(rec as unknown as RawRecord)
}

export const updateOffer = async (
  id: string,
  data: Partial<ProductOffer>,
): Promise<ProductOffer> => {
  const rec = await pb.collection('product_offers').update(id, offerPayload(data))
  return mapOffer(rec as unknown as RawRecord)
}

export const deleteOffer = async (id: string): Promise<void> => {
  await pb.collection('product_offers').delete(id)
}

// ---------------------------------------------------------------------- URLs

/** URL pública de uma mídia do produto (fotos/vídeos servidos pelo PocketBase). */
export const productMediaUrl = (product: Product, filename: string, thumb?: string): string => {
  if (!filename) return ''
  const base = pb.buildUrl('') // base do backend, sem path extra
  const suffix = thumb ? `_thumb_${thumb}` : ''
  return `${base}/api/files/${product.id}/${encodeURIComponent(filename)}${suffix}`
}
