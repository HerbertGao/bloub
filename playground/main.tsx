import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BloubBot } from '../src'
import { PlushBot } from '../src/plush'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BloubBot size={192} color="#3b93f0" />
    <PlushBot size={192} color="#3b93f0" />
  </StrictMode>,
)
