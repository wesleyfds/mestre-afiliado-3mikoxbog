import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { ThemeProvider } from 'next-themes'
import { Toaster } from '@/components/ui/toaster'
import { Toaster as Sonner } from '@/components/ui/sonner'
import { TooltipProvider } from '@/components/ui/tooltip'
import { AppProvider } from '@/context/AppContext'
import Layout from '@/components/Layout'

// Pages
import Login from '@/pages/Login'
import Dashboard from '@/pages/Dashboard'
import Companies from '@/pages/Companies'
import Users from '@/pages/Users'
import Plans from '@/pages/Plans'
import Settings from '@/pages/Settings'
import Integrations from '@/pages/Integrations'
import NotFound from '@/pages/NotFound'

// Future module placeholders as clearly marked in development
import {
  CRMPage,
  AutomationsPage,
  SalesOrdersPage,
  SocialMediaPage,
  PaidTrafficPage,
  AdvancedReportsPage,
} from '@/pages/FutureModules'
import { AttendancePage } from '@/pages/Attendance'
import { AIPage } from '@/pages/AI'
import { ProductsPage } from '@/pages/Products'

const App = () => (
  <ThemeProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange>
    <AppProvider>
      <BrowserRouter>
        <TooltipProvider>
          <Toaster />
          <Sonner position="top-right" richColors />
          <Routes>
            {/* Public Auth Route */}
            <Route path="/login" element={<Login />} />

            {/* Authenticated Layout with dynamic company branding and access check */}
            <Route element={<Layout />}>
              <Route path="/" element={<Navigate to="/dashboard" replace />} />
              <Route path="/dashboard" element={<Dashboard />} />
              <Route path="/empresas" element={<Companies />} />
              <Route path="/usuarios" element={<Users />} />
              <Route path="/planos" element={<Plans />} />
              <Route path="/configuracoes" element={<Settings />} />
              <Route path="/integracoes" element={<Integrations />} />

              {/* Ready architecture for future modules */}
              <Route path="/atendimento" element={<AttendancePage />} />
              <Route path="/ia" element={<AIPage />} />
              <Route path="/produtos" element={<ProductsPage />} />
              <Route path="/crm" element={<CRMPage />} />
              <Route path="/automacoes" element={<AutomationsPage />} />
              <Route path="/pedidos" element={<SalesOrdersPage />} />
              <Route path="/redes-sociais" element={<SocialMediaPage />} />
              <Route path="/trafego-pago" element={<PaidTrafficPage />} />
              <Route path="/relatorios" element={<AdvancedReportsPage />} />
            </Route>

            {/* 404 Route */}
            <Route path="*" element={<NotFound />} />
          </Routes>
        </TooltipProvider>
      </BrowserRouter>
    </AppProvider>
  </ThemeProvider>
)

export default App
