import { createElement } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import './styles.css'

const root = document.getElementById('app')
if (!root) throw new Error('element #app introuvable')
createRoot(root).render(createElement(App))
