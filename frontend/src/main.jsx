import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router'
import { QueryClientProvider } from '@tanstack/react-query'
import { ToastProvider } from '@heroui/react'

import App from './App'
import { createQueryClient } from './api/query'
import { applyTheme, resolveTheme } from './app/theme'
import './styles.css'

const queryClient = createQueryClient()
applyTheme(resolveTheme())

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <App />
        <ToastProvider placement="bottom end" />
      </BrowserRouter>
    </QueryClientProvider>
  </StrictMode>,
)
