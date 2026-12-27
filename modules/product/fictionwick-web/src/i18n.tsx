import { createContext, useContext, useEffect, useLayoutEffect, useMemo, useState, type ReactNode } from 'react'
import type { Mood } from './pages/Home/scenePicker'

// Retain existing home preferences when opening a story or reloading the studio.
const languageKey = 'fictionwick.home.language'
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
  setEnglish: (value: boolean) => void
  setMood: (value: Mood) => void
}
const Appearance = createContext<Preferences | null>(null)

// Share presentation across routes without remounting a draft or changing its language.
export function AppearanceProvider({ children }: { children: ReactNode }) {
  const [english, changeLanguage] = useState(() => read(languageKey) === 'en')
  const [mood, changeMood] = useState<Mood>(() =>
    asMood(new URLSearchParams(location.search).get('scene')) ?? asMood(read(moodKey)) ?? 'monet')
  const t = useMemo(() => (zh: string, en: string) => english ? en : zh, [english])
  const value = useMemo(() => ({
    english, mood, t,
    setEnglish(next: boolean) { changeLanguage(next); save(languageKey, next ? 'en' : 'zh-CN') },
    setMood(next: Mood) { changeMood(next); save(moodKey, next) },
  }), [english, mood, t])
  useEffect(() => {
    function sync(event: StorageEvent) {
      if (event.key === languageKey) changeLanguage(event.newValue === 'en')
      if (event.key === moodKey) changeMood(asMood(event.newValue) ?? 'monet')
    }
    window.addEventListener('storage', sync)
    return () => window.removeEventListener('storage', sync)
  }, [])
  useLayoutEffect(() => {
    document.title = t('Fictionwick 创作工作台', 'Fictionwick Studio')
    document.documentElement.lang = t('zh-CN', 'en')
    document.documentElement.dataset.scene = mood
  }, [mood, t])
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
