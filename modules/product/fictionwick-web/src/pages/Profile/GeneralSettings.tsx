import { useState, type ReactNode } from 'react'
import { RiCheckLine, RiRestartLine } from '@remixicon/react'
import { Button } from '../../boardui'
import { useReadingSize } from '../../components/Outcomes/ReadingSize'
import { resetColumns } from '../../components/Shell/ColumnDividers'
import { useLanguage } from '../../i18n'
import clear from '../../assets/coast-clear.jpg'
import monet from '../../assets/coast-monet.jpg'
import night from '../../assets/coast-night.jpg'
import { preferenceKey, savedScale, setDisplayScale } from './DisplaySettings'
import { usePreferences } from './preferences'

function Row({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return <div className="prefRow"><div><strong>{label}</strong>{hint && <small>{hint}</small>}</div>{children}</div>
}

function Options<T extends string>({ label, value, change, options, hint }: {
  label: string; value: T; change: (v: T) => void; options: Record<T, string>; hint?: string
}) {
  return <Row label={label} hint={hint}>
    <div className="prefChoices" role="group" aria-label={label}>
      {(Object.keys(options) as T[]).map(id => <Button aria-pressed={id === value} key={id} onClick={() => change(id)}>{options[id]}</Button>)}
    </div>
  </Row>
}

export function GeneralSettings() {
  const { english, setEnglish, mood, setMood, t } = useLanguage()
  const { prefs, update } = usePreferences()
  const { size, setSize } = useReadingSize()
  const [scale, select] = useState(() => savedScale(preferenceKey()))
  const [restored, done] = useState(false)
  const scenes = [['clear', clear, t('晴日','Daylight')], ['monet', monet, t('莫奈点彩','Monet')], ['night', night, t('月夜','Moonlight')]] as const
  return <>
    <section className="prefGroup">
      <h3>{t('外观','Appearance')}</h3>
      <div className="prefScenes" role="group" aria-label={t('场景','Scene')}>
        {scenes.map(([id, src, label]) => <Button key={id} data-theme={id} aria-pressed={mood === id} onClick={() => setMood(id)}>
          <img alt="" src={src} /><span>{label}</span>{mood === id && <RiCheckLine aria-hidden />}
        </Button>)}
      </div>
      <Options label={t('界面语言','Interface language')} value={english ? 'en' : 'zh'}
        options={{zh:'简体中文',en:'English'}} change={v => setEnglish(v === 'en')} />
      <Options label={t('界面字号','Interface size')} value={scale} change={v => {
        if (setDisplayScale(v)) select(v)
        else window.dispatchEvent(new Event('fictionwick:preference-error'))
      }} options={{ normal:t('默认','Default'),large:t('稍大','Large'),larger:t('更大','Larger') }} />
    </section>
    <section className="prefGroup">
      <h3>{t('正文阅读','Reading')}</h3>
      <Options label={t('正文字号','Text size')} value={size} change={setSize}
        options={{ '16':'16', '18':'18', '22':'22', auto:t('跟随界面','Auto') }} />
      <Options label={t('行间距','Line spacing')} value={prefs.lineHeight} change={v => update({lineHeight:v})}
        options={{compact:t('紧凑','Tight'), normal:t('标准','Normal'), relaxed:t('宽松','Loose')}} />
      <Options label={t('版心宽度','Text width')} value={prefs.measure} change={v => update({measure:v})}
        options={{narrow:t('窄','Narrow'), normal:t('标准','Normal'), wide:t('宽','Wide')}} />
    </section>
    <section className="prefGroup">
      <h3>{t('工作台','Studio')}</h3>
      <Options label={t('从首页进入工作台时','Open studio to')} value={prefs.startup} change={v => update({startup:v})}
        options={{new:t('写新故事','New story'),recent:t('最近作品','Last story')}} />
      <Row label={t('记住分栏布局','Remember layout')} hint={t('保留项目栏收起状态和阅读区宽度。','Keep the sidebar state and pane widths.')}>
        <Button className="prefSwitch" role="switch" aria-label={t('记住分栏布局','Remember layout')} aria-checked={prefs.rememberLayout}
          onClick={() => { if (update({rememberLayout:!prefs.rememberLayout}) && prefs.rememberLayout) resetColumns() }} />
      </Row>
      <Row label={t('分栏布局','Column layout')}>
        <Button className="prefLink" onClick={() => done(resetColumns())}><RiRestartLine />{restored ? t('已恢复默认','Restored') : t('恢复默认','Reset layout')}</Button>
      </Row>
      <Options label={t('界面动效','Motion')} value={prefs.motion} change={v => update({motion:v})}
        options={{full:t('标准','Full'),reduced:t('减少','Reduced'),off:t('关闭','Off')}} />
      <Row label={t('交互音效','Interface sounds')} hint={t('点击首页标志时播放水滴声。','Play a water drop when you click the home logo.')}>
        <Button className="prefSwitch" role="switch" aria-label={t('交互音效','Interface sounds')} aria-checked={prefs.sound} onClick={() => update({ sound: !prefs.sound })} />
      </Row>
    </section>
  </>
}
