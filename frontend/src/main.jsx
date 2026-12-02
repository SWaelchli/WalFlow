import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/inter'
import './index.css'
import App from './App.jsx'
import ErrorBoundary from './components/common/ErrorBoundary.jsx'
import DialogHost from './components/common/DialogHost.jsx'
import { ThemeProvider } from './context/ThemeContext'
import { observeLabelAssociation } from './utils/labelAssociation'

observeLabelAssociation(document.body)

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <ThemeProvider>
      <ErrorBoundary>
        <App />
      </ErrorBoundary>
      <DialogHost />
    </ThemeProvider>
  </StrictMode>,
)
