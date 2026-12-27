import { Button, Input } from '../../boardui'
import { useLayoutEffect, useState, type RefObject } from 'react'
import { RiCloseLine } from '@remixicon/react'

const storageKey = 'fictionwick.preview.home.layout.v1'
const controls = [
  { key: 'left-gap', label: '左侧留白', en: 'Left gap', min: 1, max: 13, step: .25, initial: 4.5, unit: 'vw' },
  { key: 'right-gap', label: '右侧留白', en: 'Right gap', min: 1, max: 13, step: .25, initial: 4.5, unit: 'vw' },
  { key: 'mast-shift', label: '页眉下移', en: 'Header ↓', min: -12, max: 56, step: 1, initial: 0, unit: 'px' },
  { key: 'card-lift', label: '输入框上移', en: 'Input ↑', min: -8, max: 96, step: 1, initial: 0, unit: 'px' },
  { key: 'rim', label: '白边亮度', en: 'Rim light', min: 0, max: 50, step: 1, initial: 18, unit: '%' },
] as const
type Layout = Record<typeof controls[number]['key'], number>
function readLayout(): Layout {
  let saved
  try { saved = JSON.parse(localStorage.getItem(storageKey) || '{}') } catch { /* use defaults */ }
  const result = {} as Layout
  for (const {key, min, max, initial} of controls) {
    const n = saved?.[key]
    result[key] = Number.isFinite(n) && n >= min && n <= max ? n : initial
  }
  return result
}

// A local design control. Only the five numbers are saved, never draft text.
export function LayoutPanel({home, english = false}: {home: RefObject<HTMLDivElement | null>; english?: boolean}) {
  const [layout, setLayout] = useState(readLayout)
  const [temporary, setTemporary] = useState(false)
  const [copy, setCopy] = useState<'idle' | 'copied' | 'manual'>('idle')
  useLayoutEffect(() => {
    const root = home.current
    if (!root) return
    for (const {key, unit} of controls) root.style.setProperty('--' + key, layout[key] + unit)
  }, [layout, home])

  function change(next: Layout | null) {
    setCopy('idle')
    try {
      if (next) localStorage.setItem(storageKey, JSON.stringify(next))
      else localStorage.removeItem(storageKey)
      setTemporary(false)
    } catch { setTemporary(true) }
    setLayout(next ?? Object.fromEntries(controls.map(c => [c.key, c.initial])) as Layout)
  }
  const title = english ? 'Home layout' : '首页布局'
  const settings = controls.map(c => (english ? c.en : c.label) + ' ' + layout[c.key] + c.unit).join(english ? ', ' : '，')
  async function copySettings() {
    try {
      await navigator.clipboard.writeText((english ? 'Fictionwick Home ' : 'Fictionwick 首页 ') + settings)
      setCopy('copied')
    } catch { setCopy('manual') }
  }

  return <aside popover="auto" id="home-layout" className="fwAdjust" aria-label={title}>
    <div className="spread"><h3>{title}</h3>
      <Button popoverTarget="home-layout" popoverTargetAction="hide" aria-label={english ? 'Close layout settings' : '关闭调节面板'}><RiCloseLine /></Button>
    </div>
    {controls.map(c => <label key={c.key}>
      {english ? c.en : c.label}
      <Input type="range" aria-label={english ? c.en : c.label} min={c.min} max={c.max} step={c.step} value={layout[c.key]}
        onChange={e => change({...layout, [c.key]: e.currentTarget.valueAsNumber})} />
      <span>{layout[c.key]}{c.unit === 'vw' ? '%' : c.unit}</span>
    </label>)}
    <div className="spread">
      <small>{english ? (temporary ? 'This page only' : 'Saved locally') : (temporary ? '仅本页生效' : '本机自动保存')}</small>
      <Button onClick={() => change(null)}>{english ? 'Reset' : '恢复默认'}</Button>
      <Button onClick={copySettings}>{copy === 'copied' ? (english ? 'Copied' : '已复制') : (english ? 'Copy settings' : '复制参数')}</Button>
    </div>
    {copy === 'manual' && <p>{settings}</p>}
  </aside>
}
