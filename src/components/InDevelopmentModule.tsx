import React from 'react'
import { Link } from 'react-router-dom'
import { Hammer, Sparkles, ArrowLeft, Shield, Clock } from 'lucide-react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'

interface InDevelopmentModuleProps {
  title: string
  description: string
  phase: string
  featuresPlanned: string[]
}

export const InDevelopmentModule: React.FC<InDevelopmentModuleProps> = ({
  title,
  description,
  phase,
  featuresPlanned,
}) => {
  return (
    <div className="space-y-6 max-w-4xl mx-auto py-6">
      <div className="flex items-center gap-2 text-xs text-muted-foreground">
        <Link to="/dashboard" className="hover:text-foreground flex items-center gap-1">
          <ArrowLeft className="h-3.5 w-3.5" />
          Voltar ao Dashboard
        </Link>
        <span>/</span>
        <span className="text-foreground font-medium">{title}</span>
      </div>

      <Card className="border-border">
        <CardHeader className="text-center pb-4">
          <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20">
            <Hammer className="h-7 w-7" />
          </div>
          <div className="space-y-1">
            <div className="flex items-center justify-center gap-2">
              <CardTitle className="text-2xl font-bold">{title}</CardTitle>
              <Badge
                variant="outline"
                className="border-amber-500/40 text-amber-600 dark:text-amber-400 text-xs"
              >
                Módulo em Desenvolvimento
              </Badge>
            </div>
            <CardDescription className="text-sm max-w-xl mx-auto mt-2">
              {description}
            </CardDescription>
          </div>
        </CardHeader>

        <CardContent className="space-y-6 pt-2">
          <div className="p-4 rounded-xl border border-border bg-muted/30 text-xs space-y-3">
            <div className="flex items-center justify-between font-semibold">
              <span className="flex items-center gap-1.5 text-foreground">
                <Sparkles className="h-4 w-4 text-primary" />
                Planejamento de Entrega
              </span>
              <Badge variant="secondary" className="text-xs">
                {phase}
              </Badge>
            </div>
            <p className="text-muted-foreground">
              A arquitetura base, o roteamento e a liberação por plano multiempresa já estão
              totalmente configurados nesta v1. O motor operacional completo será ativado nas
              próximas etapas com o backend conectado.
            </p>
          </div>

          <div className="space-y-3">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Funcionalidades previstas para este módulo:
            </h2>
            <div className="grid sm:grid-cols-2 gap-2.5">
              {featuresPlanned.map((feat, idx) => (
                <div
                  key={idx}
                  className="p-3 rounded-lg border border-border/80 bg-card flex items-start gap-2.5 text-xs text-foreground"
                >
                  <Clock className="h-4 w-4 text-amber-500 shrink-0 mt-0.5" />
                  <span>{feat}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="pt-4 border-t flex items-center justify-center gap-3">
            <Button asChild variant="outline">
              <Link to="/dashboard">Voltar para a Visão Geral</Link>
            </Button>
            <Button asChild>
              <Link to="/configuracoes">Ajustar Configurações</Link>
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
