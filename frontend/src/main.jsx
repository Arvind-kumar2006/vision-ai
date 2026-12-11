import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
// Fonts bundled locally (SIL Open Font License); no external font requests.
import '@fontsource-variable/inter'
import './index.css'
import App from './App.jsx'

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
