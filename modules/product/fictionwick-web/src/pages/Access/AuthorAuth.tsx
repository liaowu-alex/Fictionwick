import { RiCloseLine } from '@remixicon/react'
import { Button } from '../../boardui'
import './access.css'
import './authorAuth.css'

export function AuthorAuth({ onBack, english }: {
  home?: boolean; shelf?: boolean; onEnter: () => void; onBack: () => void; english?: boolean
}) {
  return <div className="loginScene authorCompact" lang={english ? 'en' : 'zh-CN'}>
    <Button type="button" className="authorClose" onClick={onBack} aria-label={english ? 'Close' : '关闭'}>
      <RiCloseLine aria-hidden />
    </Button>
    <div className="loginBody">
      <div className="authorAuth">
        <h1 id="loginTitle" tabIndex={-1}>{english ? 'Local preview' : '本机预览'}</h1>
        <p className="loginIntro">{english
          ? 'Copy any text you want to keep before opening the web studio. Signing in there will not transfer this draft.'
          : '登录和保存作品请使用网页版。本机试写不会随登录转移，请先复制想保留的文字。'}</p>
        <p className="authorSwitch"><a href="https://fictionwick.com/#login" target="_blank" rel="noopener noreferrer">
          {english ? 'Open Fictionwick in a new tab' : '在新标签页打开网页版'} ↗
        </a></p>
      </div>
    </div>
  </div>
}
