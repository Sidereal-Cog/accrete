import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '../shared/styles/tokens.css'
import './SidePanel.css'
import SidePanel from './SidePanel'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <SidePanel />
  </StrictMode>
)
