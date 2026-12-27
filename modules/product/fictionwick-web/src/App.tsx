import { Suspense } from 'react'
import { InterfaceText } from './i18n'
import { AppRoutes } from './router'
import { AccessProvider } from './stores/AccessProvider'
import { scoped } from './stores/access'
import './scoped.css'

export default function App() {
  if (!scoped && location.pathname === '/scoped.html') return <p role="alert">请使用本次隔离工作台的地址。</p>
  // Keep one boundary mounted across the login card and the first studio read.
  return <Suspense fallback={<p role="status" className="loading"><InterfaceText zh="正在打开工作台…" en="Opening studio…" /></p>}>
    {scoped ? <AccessProvider>{invitation => <AppRoutes invitation={invitation} />}</AccessProvider> : <AppRoutes />}
  </Suspense>
}
