import { createContext, useContext, useEffect, useLayoutEffect, useMemo, useState, type ReactNode } from 'react'
import type { Mood } from './pages/Home/scenePicker'

// The interface is English even when the browser has an older language
// preference. The language of a manuscript belongs to its author.
function interfaceText(_source: string, english: string) { return english }

const moodKey = 'fictionwick.home.mood'
function read(key: string) {
  try { return localStorage.getItem(key) } catch { return null }
}
function save(key: string, value: string) {
  try { localStorage.setItem(key, value) } catch { /* Keep the in-memory choice. */ }
}
function asMood(value: string | null): Mood | undefined {
  if (value === 'clear' || value === 'monet' || value === 'night') return value
}

type Preferences = {
  english: boolean
  mood: Mood
  t: (zh: string, en: string) => string
  setMood: (value: Mood) => void
}
const Appearance = createContext<Preferences | null>(null)

// Share presentation across routes without remounting a draft or changing its language.
export function AppearanceProvider({ children }: { children: ReactNode }) {
  const [mood, changeMood] = useState<Mood>(() =>
    asMood(new URLSearchParams(location.search).get('scene')) ?? asMood(read(moodKey)) ?? 'monet')
  const value = useMemo(() => ({
    english: true, mood, t: interfaceText,
    setMood(next: Mood) { changeMood(next); save(moodKey, next) },
  }), [mood])
  useEffect(() => {
    function sync(event: StorageEvent) {
      if (event.key === moodKey) changeMood(asMood(event.newValue) ?? 'monet')
    }
    window.addEventListener('storage', sync)
    return () => window.removeEventListener('storage', sync)
  }, [])
  useLayoutEffect(() => {
    document.title = 'Fictionwick Studio'
    document.documentElement.lang = 'en'
    document.documentElement.dataset.scene = mood
  }, [mood])
  return <Appearance.Provider value={value}>{children}</Appearance.Provider>
}

export function useLanguage() {
  const value = useContext(Appearance)
  if (!value) throw new Error('AppearanceProvider is missing')
  return value
}

export function InterfaceText({ zh, en }: { zh: string; en: string }) {
  return useLanguage().t(zh, en)
}
