import { useLayoutEffect } from 'react'
import { activeAccess, scoped, soloPrefix } from '../../stores/access'
import { signedAuthor } from '../Access/authorSession'

const scales = ['normal', 'large', 'larger'] as const
type Scale = typeof scales[number]

export function preferenceKey() {
  if (scoped) {
    const access = activeAccess()
    return access?.role === 'author' && access.layoutId
      ? 'fictionwick.display.v1.' + access.layoutId : ''
  }
  const account = signedAuthor()
  return account ? soloPrefix + '.prototype.display.' + account : ''
}

export function savedScale(key: string): Scale {
  if (key) {
    try {
      const value = (scoped ? localStorage : sessionStorage).getItem(key)
      return scales.find(scale => scale === value) ?? 'normal'
    } catch { /* An inaccessible preference must not block signing in. */ }
  }
  return 'normal'
}

function apply(scale: Scale) {
  const root = document.documentElement
  if (scale === 'normal') delete root.dataset.displayScale
  else root.dataset.displayScale = scale
}

// A trial login can finish without navigation, while a public sample can
// replace the entire author rail. Keep the scale tied to the active identity.
export function restoreDisplayScale() {
  apply(savedScale(preferenceKey()))
}

export function useDisplayScale() {
  const key = preferenceKey()
  useLayoutEffect(() => {
    apply(savedScale(key))
    return () => apply('normal')
  }, [key])
}

export function setDisplayScale(value: Scale) {
  const key = preferenceKey()
  if (!key) return false
  try {
    const store = scoped ? localStorage : sessionStorage
    if (value === 'normal') store.removeItem(key)
    else store.setItem(key, value)
    apply(value)
    return true
  } catch { return false }
}
