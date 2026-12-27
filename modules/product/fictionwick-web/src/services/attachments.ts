import { useCallback, useState } from 'react'
import { signedAuthor } from '../pages/Access/authorSession'
import type { Attachment } from '../types/workspace'
import { client } from './client'
import { accessChange, activeAccess } from '../stores/access'
import { notes } from '../utils/requests'

const types: Record<string,string> = {
  jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', gif: 'image/gif', webp: 'image/webp',
  txt: 'text/plain', md: 'text/markdown', pdf: 'application/pdf',
}
export const formats = Object.keys(types).map(type => '.' + type).join(',')
export const attachmentOnly = '请收下这些附件。'
export type Item = Attachment & { file?: File }

export async function prepare(files: File[], count: number): Promise<Item[]> {
  if (count + files.length > 4) throw new Error('每条消息最多附 4 个文件。请移除一些后重试。')
  return Promise.all(files.map(async file => {
    const { name, size } = file
    const mime = types[name.split('.').at(-1)!.toLowerCase()]
    if (!name.includes('.') || typeof mime !== 'string') throw new Error('支持 PNG、JPG、GIF、WebP、PDF 和 UTF-8 的 TXT、MD。')
    if (!size || size > 5 * 1024 * 1024) throw new Error('请选择非空文件，每个文件不超过 5 MB。')
    if ([...name].length > 160 || name.trim() !== name || name.startsWith('.') || /[\\/:*?"<>|\p{C}]/u.test(name)) {
      throw new Error('请检查文件名，去掉路径或特殊符号，最多 160 个字符。')
    }
    if (mime.startsWith('image/')) {
      const image = new Image()
      image.src = URL.createObjectURL(file)
      try { await image.decode() }
      catch { throw new Error('图片未发送。无法预览，请重新选择有效的图片。') }
      finally { URL.revokeObjectURL(image.src) }
    } else if (mime.startsWith('text/')) {
      let text
      try { text = new TextDecoder('utf-8', { fatal: true }).decode(await file.arrayBuffer()) }
      catch { throw new Error('无法读取，请使用 UTF-8 编码的文本。') }
      if (!text.trim() || text.includes('\0')) throw new Error('没有读到可用的文字。')
    } else if (await file.slice(0,5).text() !== '%PDF-') throw new Error('无法读取 PDF，请重新选择。')
    return { id: crypto.randomUUID(), name, size, mime, file }
  }))
}

const url = (project: string) => '/projects/' + encodeURIComponent(project) + '/attachments'
export function fetchFile(project: string, id: string, signal: AbortSignal) {
  return client.get<never, Blob>(url(project) + '/' + encodeURIComponent(id), { responseType: 'blob', signal })
}

export async function uploadFiles(project: string, items: Item[]) {
  const owner = activeAccess()
  const result: Attachment[] = []
  for (const item of items) {
    if (owner !== activeAccess()) throw new Error('请重新验证身份。')
    const ref = item.file ? await client.post<never, Attachment>(url(project), item.file, {
      timeout: 30000,
      headers: { 'Content-Type': 'application/octet-stream', 'X-Filename': encodeURIComponent(item.name) },
    }) : item
    if (owner !== activeAccess()) throw new Error('请重新验证身份。')
    if (!result.some(row => row.id === ref.id)) result.push(ref)
  }
  return result
}

// Only server references are recoverable after reload. Never serialize local File objects.
export function readFiles(project: string, key = 'attachments'): Attachment[] {
  try {
    const refs = JSON.parse(notes(project).get(key) || '[]')
    if (Array.isArray(refs) && refs.length <= 4 && refs.every(row => row && typeof row.id === 'string' &&
      typeof row.name === 'string' && typeof row.mime === 'string' && Number.isSafeInteger(row.size))) return refs
  } catch { /* Ignore damaged metadata. */ }
  return []
}

export function rememberFiles(project: string, items: Item[], key = 'attachments') {
  const refs = items.filter(item => !item.file)
  notes(project).set(key, refs.length ? JSON.stringify(refs) : '')
}

// Transfer a local draft when creating its project remounts the composer.
// Blob contents live in this tab only, scoped to the current author.
const drafts = new Map<string, Item[]>()
window.addEventListener(accessChange, () => drafts.clear())
window.addEventListener('fictionwick:signout', () => drafts.clear())
function draftKey(key: string) {
  return JSON.stringify([activeAccess()?.scope_key ?? signedAuthor(), key])
}
export function stageFiles(project: string, items: Item[]) {
  const key = draftKey(project)
  if (items.some(item => item.file)) drafts.set(key, items)
  else drafts.delete(key)
  if (project) rememberFiles(project, items)
}

export function useFiles(project = '') {
  const [items, set] = useState<Item[]>(() => drafts.get(draftKey(project)) ?? (project ? readFiles(project) : []))
  function setFiles(next: Item[]) {
    stageFiles(project, next)
    set(next)
  }
  const clearDelivered = useCallback((ids: string[]) => {
    if (project) {
      const prior = readFiles(project)
      if (prior.some(item => ids.includes(item.id))) rememberFiles(project, prior.filter(item => !ids.includes(item.id)))
    }
    set(current => current.filter(item => !ids.includes(item.id)))
  }, [project])
  return { items, setFiles, clearDelivered }
}

// A private download is the authority for metadata on a new device.
export async function inspectAttachment(project: string, id: string, signal: AbortSignal) {
  return client.get<never, Attachment>(url(project) + '/' + encodeURIComponent(id), {
    signal, responseType: 'blob',
    transformResponse: (data: Blob, headers, status) => {
      if (status !== 200) return data
      const name = String(headers['content-disposition']).split("filename*=UTF-8''")[1]
      if (!name || !data.size) throw new Error('无法核对附件。')
      const mime = String(headers['x-attachment-type'])
      return { id, name: decodeURIComponent(name), mime, size: data.size }
    },
  })
}
