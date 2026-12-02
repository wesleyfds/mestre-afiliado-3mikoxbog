import React, { useEffect, useMemo, useState } from 'react'
import {
  ArrowLeft,
  ExternalLink,
  Layers,
  Loader2,
  Package,
  Pencil,
  Plus,
  Save,
  Search,
  Trash2,
} from 'lucide-react'
import { useApp } from '@/context/AppContext'
import { useApiError } from '@/hooks/useApiError'
import { useActiveCompany } from '@/hooks/useActiveCompany'
import {
  OFFER_TYPE_LABELS,
  PRICES_VALID_NOTE,
  PRODUCT_STATUS_LABELS,
  createOffer,
  createProduct,
  deleteOffer,
  deleteProduct,
  fetchOffers,
  fetchProducts,
  offerPriceBRL,
  productMediaUrl,
  saveMediaInfo,
  toggleProductStatus,
  updateOffer,
  updateProduct,
  updateProductMedia,
  type OfferType,
  type Product,
  type ProductOffer,
  type ProductStatus,
} from '@/services/products'
import { formatDateTimeBR } from '@/lib/formatters'
import { cn } from '@/lib/utils'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { Switch } from '@/components/ui/switch'
import { toast } from 'sonner'

const OFFER_TYPES: OfferType[] = ['main', 'regular', 'combo', 'discount']
const STATUSES: ProductStatus[] = ['active', 'inactive']

interface ProductForm {
  name: string
  category: string
  description: string
  presentation: string
  composition: string
  warranty: string
  notes: string
  status: ProductStatus
}

interface OfferForm {
  name: string
  price: string
  type: OfferType
  checkoutUrl: string
  installments: string
  status: ProductStatus
}

const emptyProduct: ProductForm = {
  name: '',
  category: '',
  description: '',
  presentation: '',
  composition: '',
  warranty: '',
  notes: '',
  status: 'active',
}

const emptyOffer: OfferForm = {
  name: '',
  price: '',
  type: 'regular',
  checkoutUrl: '',
  installments: '',
  status: 'active',
}

const toProductForm = (p: Product): ProductForm => ({
  name: p.name,
  category: p.category,
  description: p.description,
  presentation: p.presentation,
  composition: p.composition,
  warranty: p.warranty,
  notes: p.notes,
  status: p.status,
})

const toOfferForm = (o: ProductOffer): OfferForm => ({
  name: o.name,
  price: o.price ? String(o.price).replace('.', ',') : '',
  type: o.type,
  checkoutUrl: o.checkoutUrl,
  installments: o.installments,
  status: o.status,
})

/** Aceita "1.234,56" e "1234.56": virgula como decimal (padrão BR). */
const parsePriceBR = (raw: string): number => {
  const normalized = raw.trim().replace(/\s/g, '').replace(/\./g, '').replace(',', '.')
  const n = Number(normalized)
  return Number.isFinite(n) ? n : NaN
}

export const ProductsPage: React.FC = () => {
  const { companies } = useApp()
  const { activeCompany } = useActiveCompany()
  const toUserMessage = useApiError()

  const [products, setProducts] = useState<Product[] | null>(null)
  const [offersByProduct, setOffersByProduct] = useState<Record<string, ProductOffer[]>>({})
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')

  // detalhe aberto (nulo = lista)
  const [selected, setSelected] = useState<Product | null>(null)
  const [detailOffers, setDetailOffers] = useState<ProductOffer[] | null>(null)
  const [detailLoading, setDetailLoading] = useState(false)

  // formulário do produto (criar/editar em modal)
  const [productDialogOpen, setProductDialogOpen] = useState(false)
  const [editingProduct, setEditingProduct] = useState<Product | null>(null)
  const [productForm, setProductForm] = useState<ProductForm>(emptyProduct)
  const [newMedia, setNewMedia] = useState<File[]>([])
  const [savingProduct, setSavingProduct] = useState(false)

  // formulário da oferta (criar/editar em modal)
  const [offerDialogOpen, setOfferDialogOpen] = useState(false)
  const [editingOffer, setEditingOffer] = useState<ProductOffer | null>(null)
  const [offerForm, setOfferForm] = useState<OfferForm>(emptyOffer)
  const [savingOffer, setSavingOffer] = useState(false)

  // exclusões (confirmação)
  const [offerToDelete, setOfferToDelete] = useState<ProductOffer | null>(null)
  const [deletingOffer, setDeletingOffer] = useState(false)
  const [productToDelete, setProductToDelete] = useState<Product | null>(null)
  const [deletingProduct, setDeletingProduct] = useState(false)

  // toggle de status em voo (por produto)
  const [togglingId, setTogglingId] = useState<string | null>(null)

  // descrição POR mídia (o que é a foto/vídeo — a IA usa para saber quando usá-la)
  const [mediaDescs, setMediaDescs] = useState<Record<string, string>>({})
  const [savingDesc, setSavingDesc] = useState<string | null>(null)

  const activeCompanyId = activeCompany?.id || ''

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    setSelected(null)
    if (!activeCompanyId) {
      setProducts([])
      setLoading(false)
      return
    }
    Promise.all([fetchProducts(activeCompanyId), fetchOffers(activeCompanyId)])
      .then(([prods, offs]) => {
        if (cancelled) return
        setProducts(prods)
        const map: Record<string, ProductOffer[]> = {}
        offs.forEach((o) => {
          map[o.productId] = [...(map[o.productId] || []), o]
        })
        setOffersByProduct(map)
      })
      .catch((e) => {
        if (cancelled) return
        setProducts([])
        toast.error(toUserMessage(e) || 'Não foi possível carregar os produtos.')
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [activeCompanyId, toUserMessage])

  const openDetail = async (p: Product) => {
    setSelected(p)
    setMediaDescs(p.mediaInfo || {})
    setDetailOffers(null)
    setDetailLoading(true)
    // rolagem para o topo ao abrir o detalhe
    window.scrollTo({ top: 0 })
    try {
      const offs = await fetchOffers(activeCompanyId, p.id)
      setDetailOffers(offs)
    } catch (e) {
      toast.error(toUserMessage(e) || 'Não foi possível carregar as ofertas do produto.')
      setDetailOffers([])
    } finally {
      setDetailLoading(false)
    }
  }

  const refreshDetail = async (productId: string) => {
    if (!selected || selected.id !== productId) return
    try {
      const offs = await fetchOffers(activeCompanyId, productId)
      setDetailOffers(offs)
    } catch {
      // segue com a lista atual — o toast de erro já saiu na ação
    }
  }

  const handleToggleStatus = async (p: Product) => {
    setTogglingId(p.id)
    try {
      const updated = await toggleProductStatus(p)
      setProducts((prev) => (prev || []).map((x) => (x.id === updated.id ? updated : x)))
      if (selected?.id === updated.id) setSelected(updated)
      toast.success(`Produto ${PRODUCT_STATUS_LABELS[updated.status].toLowerCase()} com sucesso.`)
    } catch (e) {
      toast.error(toUserMessage(e) || 'Não foi possível alterar a situação do produto.')
    } finally {
      setTogglingId(null)
    }
  }

  const openCreateProduct = () => {
    setEditingProduct(null)
    setProductForm(emptyProduct)
    setNewMedia([])
    setProductDialogOpen(true)
  }

  const openEditProduct = (p: Product) => {
    setEditingProduct(p)
    setProductForm(toProductForm(p))
    setNewMedia([])
    setProductDialogOpen(true)
  }

  const handleSaveProduct = async () => {
    if (!productForm.name.trim()) {
      toast.error('Informe o nome do produto.')
      return
    }
    if (!activeCompanyId) {
      toast.error('Selecione uma empresa ativa antes de cadastrar produtos.')
      return
    }
    setSavingProduct(true)
    try {
      if (editingProduct) {
        const updated = await updateProduct(editingProduct.id, {
          ...productForm,
          name: productForm.name.trim(),
        })
        setProducts((prev) => (prev || []).map((x) => (x.id === updated.id ? updated : x)))
        if (selected?.id === updated.id) setSelected(updated)
        toast.success('Produto atualizado com sucesso.')
      } else {
        const created = await createProduct(
          activeCompanyId,
          {
            ...productForm,
            name: productForm.name.trim(),
          },
          newMedia,
        )
        setProducts((prev) =>
          [...(prev || []), created].sort((a, b) => a.name.localeCompare(b.name)),
        )
        setOffersByProduct((prev) => ({ ...prev, [created.id]: [] }))
        toast.success('Produto cadastrado com sucesso.')
      }
      setProductDialogOpen(false)
    } catch (e) {
      toast.error(toUserMessage(e) || 'Não foi possível salvar o produto.')
    } finally {
      setSavingProduct(false)
    }
  }

  const handleAddMedia = async (files: FileList | null) => {
    if (!files || files.length === 0 || !selected) return
    try {
      const remaining = selected.media
      const updated = await updateProductMedia(selected.id, remaining, Array.from(files))
      setSelected(updated)
      setMediaDescs(updated.mediaInfo || {})
      setProducts((prev) => (prev || []).map((x) => (x.id === updated.id ? updated : x)))
      toast.success(
        'Mídia adicionada ao produto. Descreva o que ela é para a IA saber quando usar.',
      )
    } catch (e) {
      toast.error(toUserMessage(e) || 'Não foi possível enviar a mídia.')
    }
  }

  const handleRemoveMedia = async (filename: string) => {
    if (!selected) return
    try {
      const remaining = selected.media.filter((f) => f !== filename)
      const updated = await updateProductMedia(selected.id, remaining, [])
      setSelected(updated)
      setMediaDescs(updated.mediaInfo || {})
      setProducts((prev) => (prev || []).map((x) => (x.id === updated.id ? updated : x)))
      toast.success('Mídia removida.')
    } catch (e) {
      toast.error(toUserMessage(e) || 'Não foi possível remover a mídia.')
    }
  }

  /** Salva a descrição de UMA mídia (o backend faz merge por arquivo). */
  const handleSaveMediaDesc = async (filename: string) => {
    if (!selected) return
    const desc = (mediaDescs[filename] || '').trim()
    if (!desc) {
      toast.error(
        'Escreva o que é esta mídia antes de salvar (ex.: "embalagem frontal — uso quando o cliente pedir para ver o produto").',
      )
      return
    }
    setSavingDesc(filename)
    try {
      const mediaInfo = await saveMediaInfo(selected.id, { [filename]: desc })
      setSelected((cur) => (cur ? { ...cur, mediaInfo } : cur))
      setProducts((prev) =>
        (prev || []).map((x) => (x.id === selected.id ? { ...x, mediaInfo } : x)),
      )
      toast.success('Descrição da mídia salva — a IA já pode usá-la.')
    } catch (e) {
      toast.error(toUserMessage(e) || 'Não foi possível salvar a descrição da mídia.')
    } finally {
      setSavingDesc(null)
    }
  }

  const openCreateOffer = () => {
    setEditingOffer(null)
    setOfferForm(emptyOffer)
    setOfferDialogOpen(true)
  }

  const openEditOffer = (o: ProductOffer) => {
    setEditingOffer(o)
    setOfferForm(toOfferForm(o))
    setOfferDialogOpen(true)
  }

  const handleSaveOffer = async () => {
    if (!selected) return
    if (!offerForm.name.trim()) {
      toast.error('Informe o nome da oferta.')
      return
    }
    const price = parsePriceBR(offerForm.price)
    if (!Number.isFinite(price) || price <= 0) {
      toast.error('Informe um preço válido (maior que zero).')
      return
    }
    setSavingOffer(true)
    try {
      if (editingOffer) {
        const updated = await updateOffer(editingOffer.id, {
          ...offerForm,
          name: offerForm.name.trim(),
          price,
        })
        setDetailOffers((prev) => (prev || []).map((x) => (x.id === updated.id ? updated : x)))
        setOffersByProduct((prev) => ({
          ...prev,
          [selected.id]: (prev[selected.id] || []).map((x) => (x.id === updated.id ? updated : x)),
        }))
        toast.success('Oferta atualizada com sucesso.')
      } else {
        const created = await createOffer(selected, {
          ...offerForm,
          name: offerForm.name.trim(),
          price,
        })
        setDetailOffers((prev) => [created, ...(prev || [])])
        setOffersByProduct((prev) => ({
          ...prev,
          [selected.id]: [created, ...(prev[selected.id] || [])],
        }))
        toast.success('Oferta criada com sucesso.')
      }
      setOfferDialogOpen(false)
    } catch (e) {
      toast.error(toUserMessage(e) || 'Não foi possível salvar a oferta.')
    } finally {
      setSavingOffer(false)
    }
  }

  const handleDeleteOffer = async () => {
    if (!offerToDelete) return
    setDeletingOffer(true)
    try {
      await deleteOffer(offerToDelete.id)
      setDetailOffers((prev) => (prev || []).filter((x) => x.id !== offerToDelete.id))
      setOffersByProduct((prev) => ({
        ...prev,
        [offerToDelete.productId]: (prev[offerToDelete.productId] || []).filter(
          (x) => x.id !== offerToDelete.id,
        ),
      }))
      toast.success('Oferta excluída.')
      setOfferToDelete(null)
    } catch (e) {
      toast.error(toUserMessage(e) || 'Não foi possível excluir a oferta.')
    } finally {
      setDeletingOffer(false)
    }
  }

  /**
   * Exclui o produto e suas ofertas. A relação product_offers.product é
   * obrigatória no banco, então as ofertas precisam sair ANTES do produto —
   * senão o PocketBase recusa a exclusão. As mídias (arquivos) são removidas
   * automaticamente pelo PocketBase junto com o registro do produto.
   */
  const handleDeleteProduct = async () => {
    const target = productToDelete
    if (!target) return
    setDeletingProduct(true)
    try {
      let offers = offersByProduct[target.id] || []
      if (offers.length === 0) {
        try {
          offers = await fetchOffers(activeCompanyId, target.id)
        } catch {
          offers = []
        }
      }
      for (const o of offers) {
        try {
          await deleteOffer(o.id)
        } catch (err) {
          // 404 = oferta já apagada em outro lugar — segue; outros erros abortam
          if ((err as { status?: number })?.status !== 404) throw err
        }
      }
      await deleteProduct(target.id)
      setProducts((prev) => (prev || []).filter((x) => x.id !== target.id))
      setOffersByProduct((prev) => {
        if (!(target.id in prev)) return prev
        const next = { ...prev }
        delete next[target.id]
        return next
      })
      if (selected?.id === target.id) setSelected(null)
      toast.success(`Produto "${target.name}" excluído com sucesso.`)
      setProductToDelete(null)
    } catch (e) {
      toast.error(toUserMessage(e) || 'Não foi possível excluir o produto. Tente novamente.')
    } finally {
      setDeletingProduct(false)
    }
  }

  const filtered = useMemo(() => {
    const list = products || []
    const q = search.trim().toLowerCase()
    if (!q) return list
    return list.filter(
      (p) => p.name.toLowerCase().includes(q) || p.category.toLowerCase().includes(q),
    )
  }, [products, search])

  const companyLabel = activeCompany?.name || companies[0]?.name || 'sua empresa'
  const totalOffers = useMemo(
    () => Object.values(offersByProduct).reduce((acc, arr) => acc + (arr?.length || 0), 0),
    [offersByProduct],
  )

  // -------------------------------------------------------------- render: lista
  if (!selected) {
    return (
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-foreground flex items-center gap-2">
              <Package className="h-6 w-6 text-primary" />
              Produtos
            </h1>
            <p className="text-sm text-muted-foreground">
              Catálogo comercial de{' '}
              <span className="font-semibold text-foreground">{companyLabel}</span>
              {!loading && products && (
                <>
                  {' '}
                  · {products.length} produto{products.length === 1 ? '' : 's'} · {totalOffers}{' '}
                  oferta{totalOffers === 1 ? '' : 's'}
                </>
              )}
            </p>
          </div>
          <Button onClick={openCreateProduct} disabled={!activeCompanyId}>
            <Plus className="h-4 w-4 mr-2" />
            Novo produto
          </Button>
        </div>

        <div className="p-4 rounded-xl border border-blue-500/30 bg-blue-500/5 text-xs leading-relaxed text-foreground flex items-start gap-3">
          <Layers className="h-4 w-4 text-blue-600 dark:text-blue-400 shrink-0 mt-0.5" />
          <p>{PRICES_VALID_NOTE}</p>
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar por nome ou categoria…"
            aria-label="Buscar produtos"
            className="pl-9"
          />
        </div>

        {loading ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 3 }).map((_, i) => (
              <Card key={i}>
                <CardContent className="p-5 space-y-3">
                  <Skeleton className="h-5 w-2/3" />
                  <Skeleton className="h-4 w-1/3" />
                  <Skeleton className="h-4 w-1/2" />
                </CardContent>
              </Card>
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <Card>
            <CardContent className="py-12 text-center text-sm text-muted-foreground">
              {products && products.length > 0
                ? 'Nenhum produto encontrado para a busca.'
                : `Nenhum produto cadastrado para ${companyLabel} ainda. Use "Novo produto" para começar.`}
            </CardContent>
          </Card>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {filtered.map((p) => {
              const offerCount = (offersByProduct[p.id] || []).length
              const isActive = p.status === 'active'
              return (
                <Card
                  key={p.id}
                  className="flex flex-col cursor-pointer transition-shadow hover:shadow-md"
                  role="button"
                  tabIndex={0}
                  aria-label={`Abrir produto ${p.name}`}
                  onClick={() => openDetail(p)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault()
                      openDetail(p)
                    }
                  }}
                >
                  <CardHeader className="pb-3">
                    <div className="flex items-start justify-between gap-2">
                      <CardTitle className="text-base leading-snug">{p.name}</CardTitle>
                      <Badge
                        variant={isActive ? 'default' : 'secondary'}
                        className={cn(isActive && 'bg-emerald-600 hover:bg-emerald-600')}
                      >
                        {PRODUCT_STATUS_LABELS[p.status]}
                      </Badge>
                    </div>
                    {p.category && (
                      <CardDescription className="text-xs">{p.category}</CardDescription>
                    )}
                  </CardHeader>
                  <CardContent className="pt-0 mt-auto space-y-3">
                    <p className="text-xs text-muted-foreground flex items-center gap-1.5">
                      <Layers className="h-3.5 w-3.5" />
                      {offerCount} oferta{offerCount === 1 ? '' : 's'}
                    </p>
                    <div className="flex items-center justify-between gap-2 pt-2 border-t">
                      <div className="flex items-center gap-1.5">
                        <Switch
                          checked={isActive}
                          disabled={togglingId === p.id}
                          onCheckedChange={() => handleToggleStatus(p)}
                          aria-label={`${isActive ? 'Desativar' : 'Ativar'} produto ${p.name}`}
                        />
                        <span className="text-xs text-muted-foreground">
                          {isActive ? 'Ativo' : 'Inativo'}
                        </span>
                      </div>
                      <div className="flex items-center">
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={(e) => {
                            e.stopPropagation()
                            openEditProduct(p)
                          }}
                        >
                          <Pencil className="h-3.5 w-3.5 mr-1" />
                          Editar
                        </Button>
                        <Button
                          size="icon"
                          variant="ghost"
                          className="text-destructive hover:text-destructive"
                          disabled={deletingProduct}
                          onClick={(e) => {
                            e.stopPropagation()
                            setProductToDelete(p)
                          }}
                          aria-label={`Excluir produto ${p.name}`}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              )
            })}
          </div>
        )}
      </div>
    )
  }

  // ------------------------------------------------------------- render: detalhe
  return (
    <div className="space-y-6">
      <div>
        <Button variant="ghost" size="sm" onClick={() => setSelected(null)} className="mb-3 -ml-2">
          <ArrowLeft className="h-4 w-4 mr-1.5" />
          Voltar para a lista
        </Button>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-foreground flex items-center gap-2">
              <Package className="h-6 w-6 text-primary" />
              {selected.name}
            </h1>
            <p className="text-sm text-muted-foreground">
              {selected.category || 'Sem categoria'} · atualizado em{' '}
              {formatDateTimeBR(selected.updated)}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <div className="flex items-center gap-2 mr-1">
              <Switch
                checked={selected.status === 'active'}
                disabled={togglingId === selected.id}
                onCheckedChange={() => handleToggleStatus(selected)}
                aria-label={`${selected.status === 'active' ? 'Desativar' : 'Ativar'} produto ${selected.name}`}
              />
              <span className="text-xs text-muted-foreground whitespace-nowrap">
                {selected.status === 'active' ? 'Ativo' : 'Inativo'}
              </span>
            </div>
            <Button variant="outline" onClick={() => openEditProduct(selected)}>
              <Pencil className="h-4 w-4 mr-2" />
              Editar produto
            </Button>
            <Button
              variant="outline"
              className="text-destructive hover:text-destructive"
              disabled={deletingProduct}
              onClick={() => setProductToDelete(selected)}
            >
              <Trash2 className="h-4 w-4 mr-2" />
              Excluir produto
            </Button>
          </div>
        </div>
      </div>

      {/* dados cadastrais */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Dados do produto</CardTitle>
          <CardDescription>Informações usadas pela IA e pela equipe comercial.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3 text-sm">
          <DetailField label="Descrição" value={selected.description} />
          <DetailField label="Apresentação" value={selected.presentation} />
          <DetailField label="Composição" value={selected.composition} />
          <DetailField label="Garantia" value={selected.warranty} />
          <DetailField label="Observações (regras de conduta)" value={selected.notes} />
        </CardContent>
      </Card>

      {/* mídia (cada arquivo com descrição para a IA — migração 1750000221) */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Mídias (fotos e vídeos)</CardTitle>
          <CardDescription>
            Até 10 arquivos por produto, enviados ao banco — disponíveis para uso em conversas.
            Descreva cada mídia: é assim que a Clara sabe o que é e quando enviá-la.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {selected.media.length === 0 ? (
            <p className="text-sm text-muted-foreground">Nenhuma mídia enviada ainda.</p>
          ) : (
            <ul className="space-y-4">
              {selected.media.map((filename) => {
                const isVideo = /\.(mp4|webm)$/i.test(filename)
                const descId = `media-desc-${filename}`
                const saved = Boolean(selected.mediaInfo?.[filename])
                return (
                  <li
                    key={filename}
                    className="rounded-lg border bg-muted/30 p-3 flex flex-col sm:flex-row gap-3"
                  >
                    <div className="relative shrink-0 w-full sm:w-40 rounded-md overflow-hidden border bg-muted">
                      {isVideo ? (
                        <video
                          src={productMediaUrl(selected, filename)}
                          controls
                          className="w-full aspect-square object-cover"
                        />
                      ) : (
                        <img
                          src={productMediaUrl(selected, filename, '300x300')}
                          alt={`Mídia do produto ${selected.name}${saved ? `: ${selected.mediaInfo[filename]}` : ''}`}
                          width={300}
                          height={300}
                          loading="lazy"
                          className="w-full aspect-square object-cover"
                        />
                      )}
                      <button
                        type="button"
                        onClick={() => handleRemoveMedia(filename)}
                        aria-label={`Remover mídia ${filename}`}
                        className="absolute top-1.5 right-1.5 rounded-full bg-background/90 p-1.5 text-destructive shadow hover:bg-background"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <div className="flex-1 min-w-0 grid gap-1.5">
                      <Label htmlFor={descId} className="text-xs">
                        Descrição da mídia{' '}
                        <span className="font-normal text-muted-foreground">
                          (o que é e quando a IA deve usar)
                        </span>
                        {saved && (
                          <Badge
                            variant="secondary"
                            className="ml-2 align-middle text-[10px] bg-emerald-600/15 text-emerald-700 dark:text-emerald-400 border-emerald-600/30"
                          >
                            descrita
                          </Badge>
                        )}
                      </Label>
                      <Textarea
                        id={descId}
                        rows={2}
                        value={mediaDescs[filename] || ''}
                        onChange={(e) =>
                          setMediaDescs((prev) => ({ ...prev, [filename]: e.target.value }))
                        }
                        placeholder='Ex.: "embalagem frontal — enviar quando o cliente pedir para ver o produto"'
                        autoComplete="off"
                      />
                      <div>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => handleSaveMediaDesc(filename)}
                          disabled={savingDesc === filename || !(mediaDescs[filename] || '').trim()}
                        >
                          {savingDesc === filename ? (
                            <Loader2 className="h-4 w-4 mr-1.5 animate-spin" />
                          ) : (
                            <Save className="h-4 w-4 mr-1.5" />
                          )}
                          Salvar descrição
                        </Button>
                      </div>
                    </div>
                  </li>
                )
              })}
            </ul>
          )}
          <div>
            <Label htmlFor="product-media-input" className="sr-only">
              Enviar mídias
            </Label>
            <Input
              id="product-media-input"
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif,video/mp4,video/webm"
              multiple
              onChange={(e) => {
                handleAddMedia(e.target.files)
                e.target.value = ''
              }}
              className="max-w-md"
            />
            <p className="text-xs text-muted-foreground mt-1.5">
              JPG, PNG, WebP, GIF, MP4 ou WebM — fotos até 10 MB e vídeos até 40 MB por arquivo.
            </p>
          </div>
        </CardContent>
      </Card>

      {/* ofertas */}
      <Card>
        <CardHeader className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <CardTitle className="text-base">Ofertas</CardTitle>
            <CardDescription>{PRICES_VALID_NOTE}</CardDescription>
          </div>
          <Button size="sm" onClick={openCreateOffer}>
            <Plus className="h-4 w-4 mr-1.5" />
            Nova oferta
          </Button>
        </CardHeader>
        <CardContent>
          {detailLoading ? (
            <div className="space-y-2">
              {Array.from({ length: 3 }).map((_, i) => (
                <Skeleton key={i} className="h-14 w-full" />
              ))}
            </div>
          ) : (detailOffers || []).length === 0 ? (
            <p className="text-sm text-muted-foreground py-4 text-center">
              Nenhuma oferta cadastrada para este produto.
            </p>
          ) : (
            <ul className="divide-y">
              {detailOffers?.map((o) => (
                <li
                  key={o.id}
                  className="py-3 flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-4"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-medium text-sm">{o.name}</span>
                      <Badge variant="outline" className="text-[11px]">
                        {OFFER_TYPE_LABELS[o.type]}
                      </Badge>
                      {o.status === 'inactive' && (
                        <Badge variant="secondary" className="text-[11px]">
                          Inativa
                        </Badge>
                      )}
                    </div>
                    {o.installments && (
                      <p className="text-xs text-muted-foreground mt-0.5 truncate max-w-xl">
                        Parcelas: {o.installments}
                      </p>
                    )}
                  </div>
                  <div className="flex items-center gap-2 sm:gap-3 shrink-0">
                    <span className="font-semibold text-sm tabular-nums">{offerPriceBRL(o)}</span>
                    {o.checkoutUrl && (
                      <a
                        href={o.checkoutUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-xs text-primary hover:underline"
                        title={o.checkoutUrl}
                      >
                        Checkout
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    )}
                    <Button
                      size="icon"
                      variant="ghost"
                      onClick={() => openEditOffer(o)}
                      aria-label={`Editar oferta ${o.name}`}
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      size="icon"
                      variant="ghost"
                      className="text-destructive"
                      onClick={() => setOfferToDelete(o)}
                      aria-label={`Excluir oferta ${o.name}`}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      {/* modal produto */}
      <Dialog open={productDialogOpen} onOpenChange={setProductDialogOpen}>
        <DialogContent className="max-w-2xl max-h-[90dvh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editingProduct ? 'Editar produto' : 'Novo produto'}</DialogTitle>
            <DialogDescription>
              {editingProduct
                ? 'Atualize os dados do produto. A base de conhecimento (IA) é editada em /ia.'
                : 'Cadastre um novo produto no catálogo da empresa ativa.'}
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 py-2">
            <div className="grid gap-1.5">
              <Label htmlFor="pf-name">Nome *</Label>
              <Input
                id="pf-name"
                value={productForm.name}
                onChange={(e) => setProductForm((f) => ({ ...f, name: e.target.value }))}
                placeholder="Ex.: Creatina Gummy"
                autoComplete="off"
              />
            </div>
            <div className="grid sm:grid-cols-2 gap-4">
              <div className="grid gap-1.5">
                <Label htmlFor="pf-category">Categoria</Label>
                <Input
                  id="pf-category"
                  value={productForm.category}
                  onChange={(e) => setProductForm((f) => ({ ...f, category: e.target.value }))}
                  placeholder="Ex.: Suplemento alimentar"
                  autoComplete="off"
                />
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="pf-status">Situação</Label>
                <Select
                  value={productForm.status}
                  onValueChange={(v) =>
                    setProductForm((f) => ({ ...f, status: v as ProductStatus }))
                  }
                >
                  <SelectTrigger id="pf-status">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {STATUSES.map((s) => (
                      <SelectItem key={s} value={s}>
                        {PRODUCT_STATUS_LABELS[s]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="pf-description">Descrição</Label>
              <Textarea
                id="pf-description"
                rows={3}
                value={productForm.description}
                onChange={(e) => setProductForm((f) => ({ ...f, description: e.target.value }))}
              />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="pf-presentation">Apresentação</Label>
              <Textarea
                id="pf-presentation"
                rows={2}
                value={productForm.presentation}
                onChange={(e) => setProductForm((f) => ({ ...f, presentation: e.target.value }))}
              />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="pf-composition">Composição</Label>
              <Textarea
                id="pf-composition"
                rows={2}
                value={productForm.composition}
                onChange={(e) => setProductForm((f) => ({ ...f, composition: e.target.value }))}
              />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="pf-warranty">Garantia</Label>
              <Input
                id="pf-warranty"
                value={productForm.warranty}
                onChange={(e) => setProductForm((f) => ({ ...f, warranty: e.target.value }))}
                placeholder="Ex.: 30 dias"
                autoComplete="off"
              />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="pf-notes">Observações (regras de conduta)</Label>
              <Textarea
                id="pf-notes"
                rows={3}
                value={productForm.notes}
                onChange={(e) => setProductForm((f) => ({ ...f, notes: e.target.value }))}
              />
            </div>
            {editingProduct && editingProduct.media.length > 0 && (
              <p className="text-xs text-muted-foreground">
                As mídias existentes são gerenciadas na tela do produto (seção Mídias).
              </p>
            )}
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setProductDialogOpen(false)}
              disabled={savingProduct}
            >
              Cancelar
            </Button>
            <Button onClick={handleSaveProduct} disabled={savingProduct}>
              {savingProduct ? (
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
              ) : (
                <Save className="h-4 w-4 mr-2" />
              )}
              Salvar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* modal oferta */}
      <Dialog open={offerDialogOpen} onOpenChange={setOfferDialogOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>{editingOffer ? 'Editar oferta' : 'Nova oferta'}</DialogTitle>
            <DialogDescription>{selected.name}</DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 py-2">
            <div className="grid gap-1.5">
              <Label htmlFor="of-name">Nome *</Label>
              <Input
                id="of-name"
                value={offerForm.name}
                onChange={(e) => setOfferForm((f) => ({ ...f, name: e.target.value }))}
                placeholder="Ex.: Quero + 1 Mês"
                autoComplete="off"
              />
            </div>
            <div className="grid sm:grid-cols-2 gap-4">
              <div className="grid gap-1.5">
                <Label htmlFor="of-price">Preço (R$) *</Label>
                <Input
                  id="of-price"
                  inputMode="decimal"
                  value={offerForm.price}
                  onChange={(e) => setOfferForm((f) => ({ ...f, price: e.target.value }))}
                  placeholder="Ex.: 209,90"
                  autoComplete="off"
                />
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="of-type">Tipo</Label>
                <Select
                  value={offerForm.type}
                  onValueChange={(v) => setOfferForm((f) => ({ ...f, type: v as OfferType }))}
                >
                  <SelectTrigger id="of-type">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {OFFER_TYPES.map((t) => (
                      <SelectItem key={t} value={t}>
                        {OFFER_TYPE_LABELS[t]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="of-url">Link do checkout</Label>
              <Input
                id="of-url"
                type="url"
                value={offerForm.checkoutUrl}
                onChange={(e) => setOfferForm((f) => ({ ...f, checkoutUrl: e.target.value }))}
                placeholder="https://pay.hest.com.br/…"
                autoComplete="off"
              />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="of-installments">Parcelamento</Label>
              <Textarea
                id="of-installments"
                rows={2}
                value={offerForm.installments}
                onChange={(e) => setOfferForm((f) => ({ ...f, installments: e.target.value }))}
                placeholder="Ex.: 1x 209,90; 2x 114,91; 3x 77,48…"
              />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="of-status">Situação</Label>
              <Select
                value={offerForm.status}
                onValueChange={(v) => setOfferForm((f) => ({ ...f, status: v as ProductStatus }))}
              >
                <SelectTrigger id="of-status">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {STATUSES.map((s) => (
                    <SelectItem key={s} value={s}>
                      {PRODUCT_STATUS_LABELS[s]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setOfferDialogOpen(false)}
              disabled={savingOffer}
            >
              Cancelar
            </Button>
            <Button onClick={handleSaveOffer} disabled={savingOffer}>
              {savingOffer ? (
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
              ) : (
                <Save className="h-4 w-4 mr-2" />
              )}
              Salvar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* confirmação de exclusão de oferta */}
      <AlertDialog open={!!offerToDelete} onOpenChange={(open) => !open && setOfferToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir oferta?</AlertDialogTitle>
            <AlertDialogDescription>
              A oferta "{offerToDelete?.name}" será removida definitivamente do produto{' '}
              {selected.name}. Essa ação não pode ser desfeita.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deletingOffer}>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault()
                handleDeleteOffer()
              }}
              disabled={deletingOffer}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {deletingOffer ? (
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
              ) : (
                <Trash2 className="h-4 w-4 mr-2" />
              )}
              Excluir
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* confirmação de exclusão de produto (lista e detalhe) */}
      <AlertDialog
        open={!!productToDelete}
        onOpenChange={(open) => !open && setProductToDelete(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir produto?</AlertDialogTitle>
            <AlertDialogDescription>
              O produto "{productToDelete?.name}" será removido definitivamente, junto com suas
              ofertas e mídias. Essa ação não pode ser desfeita.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deletingProduct}>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault()
                handleDeleteProduct()
              }}
              disabled={deletingProduct}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {deletingProduct ? (
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
              ) : (
                <Trash2 className="h-4 w-4 mr-2" />
              )}
              Excluir
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}

function DetailField({ label, value }: { label: string; value: string }) {
  if (!value) return null
  return (
    <div>
      <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">{label}</p>
      <p className="text-sm whitespace-pre-wrap mt-0.5">{value}</p>
    </div>
  )
}
