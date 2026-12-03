/**
 * Side panel entry point (loaded by sidepanel.html): pulls in the brand
 * tokens and panel styles and mounts the React app.
 */
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '../shared/styles/tokens.css'
import './SidePanel.css'
import SidePanel from './SidePanel'

// The `!` is safe: sidepanel.html always contains #root.
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <SidePanel />
  </StrictMode>
)
