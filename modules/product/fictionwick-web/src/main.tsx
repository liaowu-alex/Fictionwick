import { AppearanceProvider } from './i18n'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router'
import App from './App'
import './boardui/board.css'
import './studio.css'
import './fictionwick.css'
import './boardui/interaction.css'

import { restoreReturn } from './stores/publicAuth'

restoreReturn()
createRoot(document.getElementById('root')!).render(<BrowserRouter><AppearanceProvider><App /></AppearanceProvider></BrowserRouter>)
