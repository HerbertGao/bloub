import { createRoot } from 'react-dom/client'
import Atelier from './Atelier'
import Sandbox from './Sandbox'
import Transitions from './transitions/Transitions'

const root = document.getElementById('felt')
if (!root) throw new Error('element #felt introuvable')
// `#transitions` : les essais de changement de forme ; `#atelier` : le personnaliseur ; sinon la galerie
const Page = location.hash.startsWith('#transitions')
  ? Transitions
  : location.hash.startsWith('#atelier')
    ? Atelier
    : Sandbox
createRoot(root).render(<Page />)
