import { archiveSync, saveArchive, useArchiveProblems } from '../../stores/archives'
import { useRef, useState, type ReactNode } from 'react'
import { useLocation, useNavigate } from 'react-router'
import {
  RiArrowLeftLine, RiCheckLine, RiEdit2Line, RiImageAddLine, RiLock2Line,
  RiLogoutBoxRLine, RiSettings3Line, RiUpload2Line,
} from '@remixicon/react'
import { Button, Chip, Input, Textarea } from '../../boardui'
import { useLanguage } from '../../i18n'
import { scoped } from '../../stores/access'
import { notes } from '../../utils/requests'
import type { Book } from '../../types/workspace'
import { signedAuthor } from '../Access/authorSession'
import type { Mood } from '../Home/scenePicker'
import { ProfileLibrary } from './ProfileLibrary'
import { imageTypes, isPicture, localPicture, type PhotoTarget, type Picture } from './profileImages'

const portraits = { cottage: '山居', river: '河湾', tree: '林间', swallow: '飞燕', sun: '晴野' }
type Portrait = keyof typeof portraits | Picture
type Cover = 'auto' | Mood | Picture
export interface Identity { name: string; bio: string; avatar: Portrait; cover?: Cover; unnamed?: boolean }
const profileKey = 'authorProfile.v1'
function profileStore() {
  if (scoped) return notes()
  const prefix = 'fictionwick.preview.profile.' + signedAuthor() + '.'
  return {
    get: (field: string) => sessionStorage.getItem(prefix + field),
    set: (field: string, value: string) => sessionStorage.setItem(prefix + field, value),
  }
}
export function readProfile(): Identity {
  try {
    const value = JSON.parse(profileStore().get(profileKey) || 'null')
    if (typeof value?.name === 'string' && value.name.trim() && value.name.length <= 20 &&
      typeof value.bio === 'string' && value.bio.length <= 100) {
      const { name, bio, avatar, cover, unnamed } = value
      return {
        name, bio, unnamed: unnamed === true,
        avatar: typeof avatar === 'string' && Object.hasOwn(portraits, avatar)
          ? avatar as keyof typeof portraits : isPicture(avatar) ? avatar : 'cottage',
        cover: ['clear', 'monet', 'night'].includes(cover) || isPicture(cover) ? cover : 'auto',
      }
    }
  } catch { /* Malformed or unavailable browser storage. */ }
  const name = scoped ? '' : signedAuthor() === 'writer@example.com' ? '林见夏' : signedAuthor().split('@')[0].slice(0, 20)
  return { name: name || '未署名', unnamed: !name || undefined, bio: '', avatar: 'cottage' }
}
export function profileName(profile: Identity, english: boolean) {
  return profile.unnamed && english ? 'Unnamed' : profile.name
}
export function Avatar({ variant }: { variant: Portrait }) {
  if (typeof variant !== 'string') return <img className="writerPortrait portrait-upload" src={variant.photo} alt="" />
  return <span className={'writerPortrait portrait-' + variant} aria-hidden="true" />
}

function Panorama({ cover = 'auto', children }: { cover?: Cover; children: ReactNode }) {
  const { mood } = useLanguage()
  return <div className="writerPanorama" data-cover={cover === 'auto' ? mood : typeof cover === 'string' ? cover : 'photo'}>
    {typeof cover !== 'string' && <img src={cover.photo} alt="" />}
    {children}
  </div>
}

function ProfileStorage() {
  const { t } = useLanguage()
  return <div className="writerPrivate"><RiLock2Line aria-hidden />
    {archiveSync ? t('保存后可在本人登录的其他设备查看。', 'Saved profiles are available on your other devices.') : scoped ? t('资料仅在本次登录可见，刷新或退出后清除。', 'Private for this session. Refreshing or signing out clears this profile.')
      : t('资料仅保留在此标签页，演示账号共享本机作品。', 'Profile saved in this tab. Demo accounts share stories on this device.')}
  </div>
}

function EditProfile({ profile, save, cancel }: { profile: Identity; save: (profile: Identity) => void; cancel: () => void }) {
  const { t } = useLanguage()
  const names = {
    cottage: t(portraits.cottage, 'Cottage'), river: t(portraits.river, 'River bend'), tree: t(portraits.tree, 'Woods'),
    swallow: t(portraits.swallow, 'Swallow'), sun: t(portraits.sun, 'Sunny field'),
  }
  const scenes = { auto: t('跟随主题', 'Auto'), clear: t('晴日', 'Daylight'), monet: t('莫奈点彩', 'Monet'), night: t('月夜', 'Moonlight') }
  const issue = useArchiveProblems().find(item => item.pending.archive_kind === 'profile')
  const remote = issue?.remote?.value as Identity | undefined
  const [draft, change] = useState(() => (issue?.pending.value as Identity | undefined) ?? profile)
  const [saving, sync] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, warn] = useState('')
  const file = useRef<HTMLInputElement>(null)
  const target = useRef<PhotoTarget>('avatar')
  function pick(field: PhotoTarget) {
    target.current = field
    file.current?.click()
  }
  async function upload(source: File, field: PhotoTarget) {
    setBusy(true)
    warn('')
    try {
      const picture = await localPicture(source, field)
      change(previous => ({ ...previous, [field]: picture }))
    } catch {
      warn(t('无法读取图片。请选择不超过 5 MB、2400 万像素的 JPG、PNG 或 WebP 图片。', 'Choose a valid JPG, PNG or WebP up to 5 MB and 24 megapixels.'))
    } finally { setBusy(false) }
  }
  return <form className="writerForm" onSubmit={async event => {
    event.preventDefault()
    if (!draft.name.trim() || busy || saving) return
    const next = { ...draft, name: draft.name.trim(), bio: draft.bio.trim() }
    try {
      if (archiveSync) {
        sync(true)
        const ok = await saveArchive('profile', next, undefined, undefined, issue)
        sync(false)
        if (!ok) return
      } else profileStore().set(profileKey, JSON.stringify(next))
      save(next)
    } catch { warn(t('资料未保存。请允许浏览器存储并检查剩余空间。', 'Couldn’t save. Check browser storage permissions and available space.')) }
  }}>
    <fieldset disabled={busy || saving}>
      <legend>{t('主页封面', 'Profile cover')}</legend>
      <Panorama cover={draft.cover}>
        <Button type="button" onClick={() => pick('cover')}><RiUpload2Line />{t('上传封面', 'Upload cover')}</Button>
      </Panorama>
      <div className="writerScenes">
        {(Object.keys(scenes) as (keyof typeof scenes)[]).map(key => <Button key={key} type="button"
          aria-pressed={(draft.cover ?? 'auto') === key} onClick={() => { change({ ...draft, cover: key }); warn('') }}>
          {scenes[key]}
        </Button>)}
      </div>
    </fieldset>
    <fieldset disabled={busy || saving}>
      <legend>{t('选择头像', 'Choose an avatar')}</legend>
      <div className="writerFaces">
        {(Object.keys(portraits) as (keyof typeof portraits)[]).map(key => <Button key={key} type="button"
          aria-label={names[key]} title={names[key]} aria-pressed={key === draft.avatar}
          onClick={() => { change({ ...draft, avatar: key }); warn('') }}>
          <Avatar variant={key} />{key === draft.avatar && <i><RiCheckLine /></i>}
        </Button>)}
        <Button className="writerUpload" type="button" aria-label={t('上传头像', 'Upload avatar')}
          title={t('上传头像', 'Upload avatar')} aria-pressed={typeof draft.avatar !== 'string'} onClick={() => pick('avatar')}>
          {typeof draft.avatar === 'string' ? <RiImageAddLine /> : <><Avatar variant={draft.avatar} /><i><RiCheckLine /></i></>}
        </Button>
      </div>
      <small>{t('图片仅在浏览器内处理，支持 JPG、PNG、WebP，最大 5 MB。', 'Images stay in your browser. JPG, PNG or WebP, up to 5 MB.')}</small>
    </fieldset>
    {error && <p role="alert">{error}</p>}
    <label>{t('笔名', 'Pen name')}<Input disabled={saving} maxLength={20} required value={draft.unnamed ? '' : draft.name} placeholder={t('你希望怎样署名？', 'How should we credit you?')}
      onChange={e => change({ ...draft, unnamed: undefined, name: e.target.value })} /></label>
    <label>{t('个人简介', 'Bio')}<Textarea disabled={saving} rows={3} maxLength={100} value={draft.bio} placeholder={t('写点关于自己的事，或一句喜欢的话。', 'Tell us about yourself or share a favorite line.')}
      onChange={e => change({ ...draft, bio: e.target.value })} /></label>
    <Input ref={file} type="file" hidden accept={imageTypes} onChange={e => {
      const source = e.target.files?.[0]
      e.target.value = ''
      if (source) void upload(source, target.current)
    }} />
    <ProfileStorage />
    {issue && <div role="alert">{issue.warning}
      {remote && <p>{t('新版本', 'New version')} · {remote.name}　{remote.bio}</p>}
    </div>}
    <div className="row">
      <Button type="button" onClick={cancel}>{t('取消', 'Cancel')}</Button>
      <Button type="submit" className="primary" disabled={draft.unnamed || !draft.name.trim() || busy || saving}>
        {saving ? t('正在保存…', 'Saving…') : remote ? t('按新版重新提交', 'Submit against newer version') :
          issue ? t('重试', 'Retry') : busy ? t('处理图片中…', 'Processing image…') : t('保存资料', 'Save profile')}
      </Button>
    </div>
  </form>
}

export function Profile({ books, profile, update, onClose, onExit, onSettings }: {
  books?: Book[]; profile: Identity; update: (value: Identity) => void
  onClose: () => void; onExit: () => void; onSettings: () => void
}) {
  const { english, t } = useLanguage()
  const navigate = useNavigate()
  const location = useLocation()
  const [editing, edit] = useState(false)
  const [saved, setSaved] = useState(false)
  function open(url: string) {
    if (url === location.pathname + location.search) onClose()
    else navigate(url, { replace: true })
  }
  function startEditing() {
    setSaved(false)
    edit(true)
  }
  const back = editing ? t('个人主页', 'My profile') : books ? t('返回工作台', 'Studio') : t('返回首页', 'Home')
  return <div className="writerPage">
    <header>
      <Button onClick={editing ? () => edit(false) : onClose} aria-label={back}><RiArrowLeftLine /><span>{back}</span></Button>
      <h1>{editing ? t('编辑资料', 'Edit profile') : t('个人主页', 'My profile')}</h1>
      {!editing && <div className="writerActions">
        <Button onClick={onSettings} aria-label={t('设置', 'Settings')} title={t('设置', 'Settings')}><RiSettings3Line /></Button>
        <Button onClick={onExit} aria-label={t('退出登录', 'Sign out')}><RiLogoutBoxRLine /><span>{t('退出登录', 'Sign out')}</span></Button>
      </div>}
    </header>
    {editing ? <EditProfile profile={profile} save={p => { update(p); edit(false); setSaved(true) }}
        cancel={() => edit(false)} /> : <>
      <Panorama cover={profile.cover}>
        <Button onClick={startEditing}><RiImageAddLine />{t('更换封面', 'Change cover')}</Button>
      </Panorama>
      <div className="writerDetail">
        <Button className="writerPicture" aria-label={t('更换头像', 'Change avatar')} onClick={startEditing}><Avatar variant={profile.avatar} /></Button>
        <Button className="writerEdit" onClick={startEditing}><RiEdit2Line />{t('编辑资料', 'Edit profile')}</Button>
        <div className="writerIdentity">
          <h2>{profileName(profile, english)}</h2>
          {!scoped && <Chip className="writerTier" color="soft" variant="caption">{t('体验版', 'Demo')}</Chip>}
        </div>
        {profile.bio && <p>{profile.bio}</p>}
        <ProfileStorage />
        {saved && <small role="status">{t('个人资料已保存', 'Profile saved')}</small>}
      </div>
      <ProfileLibrary books={books} open={open} />
    </>}
  </div>
}
