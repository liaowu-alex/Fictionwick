import { Suspense } from 'react'
import { InterfaceText } from './i18n'
import { AppRoutes } from './router'
import { AccessProvider } from './stores/AccessProvider'
import { scoped } from './stores/access'
import './scoped.css'

export default function App() {
  if (!scoped && location.pathname === '/scoped.html') return <p role="alert">Open the workspace using the link you received for this session.</p>
  // Keep one boundary mounted across the login card and the first studio read.
  return <Suspense fallback={<p role="status" className="loading"><InterfaceText zh="正在打开工作台…" en="Opening studio…" /></p>}>
    {scoped ? <AccessProvider>{invitation => <AppRoutes invitation={invitation} />}</AccessProvider> : <AppRoutes />}
  </Suspense>
}
