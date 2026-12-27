import { usePreferences } from '../pages/Profile/preferences'
import './preferences.css'
import { lazy, useLayoutEffect } from 'react'
import { Navigate, useLocation } from 'react-router'
import { scoped } from '../stores/access'
import { frontPath } from '../stores/entrance'
import { HomePage, type HomeInvitation } from '../pages/Home/HomePage'
import { useDisplayScale } from '../pages/Profile/DisplaySettings'
import { loadStudio } from './loadWriting'

const Studio = lazy(loadStudio)

export function AppRoutes({ invitation }: { invitation?: HomeInvitation }) {
  const { pathname, search, hash } = useLocation()
  useDisplayScale()
  const { prefs: { motion, measure, lineHeight } } = usePreferences()
  useLayoutEffect(() => {
    const root = document.documentElement
    root.dataset.motion = motion
    root.style.setProperty('--reading-measure', { narrow: '560px', normal: '680px', wide: '800px' }[measure])
    root.style.setProperty('--reading-leading', { compact: '1.65', normal: '1.85', relaxed: '2.1' }[lineHeight])
  }, [motion, measure, lineHeight])
  const home = frontPath(pathname, search)
  if (!home && !scoped && pathname !== '/' && pathname !== '/studio.html') {
    return <Navigate replace to="/studio.html" />
  }
  if (!home && !scoped && new URLSearchParams(search).get('view') === 'trial') {
    // Old bookmarks use the same workspace and can recover their tab's draft.
    const params = new URLSearchParams(search)
    params.delete('view')
    return <Navigate replace to={{ pathname: '/studio.html', search: params.toString(), hash }} />
  }
  return home || invitation ? <HomePage invitation={invitation} /> : <Studio />
}
