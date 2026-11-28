import React from 'react'
import { InDevelopmentModule } from '@/components/InDevelopmentModule'

export const AttendancePage = () => (
  <InDevelopmentModule
    title="Atendimento Omnichannel"
    description="Caixa de entrada centralizada com mensagens de WhatsApp Cloud API, Instagram Direct, Facebook Messenger e Webchat da sua empresa."
    phase="Fase 1 — Atendimento e Mensageria"
    featuresPlanned={[
      'Caixa de entrada unificada de múltiplos números e canais',
      'Distribuição automática de conversas para atendentes e filas',
      'Respostas rápidas prontas e envio de mídias/áudios',
      'Histórico unificado de atendimentos com protocolos e etiquetas',
    ]}
  />
)

export const AIPage = () => (
  <InDevelopmentModule
    title="Inteligência Artificial (IA)"
    description="Agentes de atendimento autônomos treinados na base de conhecimento dos produtos (vitaminas, suplementos) e automação de triagem."
    phase="Fase 1 — IA e Chatbots"
    featuresPlanned={[
      'Agente Copiloto para auxílio aos vendedores e atendentes',
      'Treinamento da IA com catálogos e FAQs de suplementos',
      'Qualificação autônoma de leads 24 horas por dia',
      'Transbordo inteligente para atendente humano quando solicitado',
    ]}
  />
)

export const CRMPage = () => (
  <InDevelopmentModule
    title="CRM de Vendas"
    description="Funis de vendas visuais no formato Kanban, gestão de clientes, etapas de qualificação e previsão de faturamento."
    phase="Fase 1 — Vendas e Oportunidades"
    featuresPlanned={[
      'Kanban de oportunidades com valores e etapas configuráveis',
      'Histórico de compras e interações de cada cliente',
      'Campos personalizados para distribuidoras e representantes',
      'Filtros por atendente, filial e probabilidade de fechamento',
    ]}
  />
)

export const AutomationsPage = () => (
  <InDevelopmentModule
    title="Automações & Fluxos"
    description="Régua de relacionamento automática, disparos programados e integração nativa com fluxos do n8n."
    phase="Fase 1 — Automações Operacionais"
    featuresPlanned={[
      'Disparos automáticos pós-atendimento e follow-up de orçamentos',
      'Webhooks de eventos para sincronização com n8n (crystallife.com.br)',
      'Gatilhos por status de pedido, etiqueta ou tempo sem resposta',
      'Automação de lembretes e mensagens recorrentes',
    ]}
  />
)

export const SalesOrdersPage = () => (
  <InDevelopmentModule
    title="Pedidos & Vendas"
    description="Catálogo de produtos da empresa, emissão de orçamentos, pedidos de venda e links de pagamento."
    phase="Fase 1 — Comercial e Pedidos"
    featuresPlanned={[
      'Catálogo de produtos com fotos, estoque e tabela de preços',
      'Criação ágil de pedidos durante a conversa no WhatsApp',
      'Geração de links de pagamento e cálculo de frete',
      'Relatório de produtos mais vendidos e faturamento diário',
    ]}
  />
)

export const SocialMediaPage = () => (
  <InDevelopmentModule
    title="Redes Sociais"
    description="Gestão de postagens no Instagram e Facebook, moderação de comentários e monitoramento de menções."
    phase="Fase 2 — Marketing e Redes Sociais"
    featuresPlanned={[
      'Agendamento de publicações e stories',
      'Resposta automática com IA a comentários de posts',
      'Conversão de comentários de interesse diretamente para o direct',
      'Métricas de engajamento e crescimento da audiência',
    ]}
  />
)

export const PaidTrafficPage = () => (
  <InDevelopmentModule
    title="Tráfego Pago"
    description="Painel de campanhas Meta Ads e Google Ads com atribuição de conversão direta em vendas no WhatsApp."
    phase="Fase 2 — Campanhas e Tráfego"
    featuresPlanned={[
      'Acompanhamento de campanhas Clique para WhatsApp',
      'Métricas de Custo por Lead (CPL) e Custo por Venda (CAC)',
      'Sincronização de eventos de conversão offline com pixels',
      'Otimização de orçamento por público e criativo vencedor',
    ]}
  />
)

export const AdvancedReportsPage = () => (
  <InDevelopmentModule
    title="Relatórios Avançados"
    description="Business Intelligence completo com métricas de tempo de primeira resposta (SLA), taxa de conversão e rankings de vendedores."
    phase="Fase 2 — BI e Métricas Avançadas"
    featuresPlanned={[
      'Métricas de SLA e tempo de resposta da equipe de suporte',
      'Taxa de conversão por canal de entrada e atendente',
      'Exportação de relatórios em Excel/PDF com moeda em R$',
      'Gráficos comparativos de desempenho entre filiais',
    ]}
  />
)
