/**
 * Options page entry point (loaded by options.html): pulls in the brand
 * tokens and page styles and mounts the React app.
 */
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '../shared/styles/tokens.css'
import './Options.css'
import Options from './Options'

// The `!` is safe: options.html always contains #root.
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Options />
  </StrictMode>
)
