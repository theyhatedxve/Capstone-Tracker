import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App.jsx'
import './styles/tokens.css'
import './styles/base.css'
import './styles/components.css'
import './styles/pages.css'
import './styles/workspaces.css'
import './styles/appShell.css'
import './styles/phase2.css'
import './styles/phase3.css'
import './styles/motion.css'
import './styles/authMotion.css'
import './styles/skeleton.css'

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
