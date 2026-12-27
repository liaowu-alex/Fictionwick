import { activeAccess, clearAccess, forgetEnvelope, scoped } from '../stores/access'
import { readSession } from '../services/sessions'
import type { SourceInput } from '../types/sources'
import type { Revision } from '../types/workspace'

export function export_work(revision: Revision): Blob {
  const chapters = revision.chapters.filter(c => c.body.trim())
  if (!chapters.length) throw new Error('暂无已保存正文。')
  return new Blob([chapters.map(c => c.title + '\n\n' + c.body).join('\n\n')], { type: 'text/plain;charset=utf-8' })
}

export async function download(name: string, contents: Blob) {
  if (scoped) {
    const access = activeAccess()
    if (access?.role !== 'author') throw new Error('请重新验证身份。')
    const state = await readSession().catch(() => {
      if (access === activeAccess()) clearAccess()
      throw new Error('请重新验证身份。')
    })
    if (access !== activeAccess()) throw new Error('下载已取消。')
    if (!state.active || state.scope_key !== access.scope_key || state.role !== access.role) {
      forgetEnvelope(access)
      clearAccess()
      throw new Error('请重新验证身份。')
    }
    if (document.hidden || document.documentElement.hasAttribute('data-masked')) {
      throw new Error('请在当前页面重试。')
    }
  }
  const link = document.createElement('a')
  link.download = name + '.txt'
  link.href = URL.createObjectURL(contents)
  try {
    link.click()
  } finally {
    setTimeout(() => URL.revokeObjectURL(link.href), 0)
  }
}

const maxSourceBytes = 24 * 1024 * 1024

export function checkSourceSize(request: unknown) {
  if (new Blob([JSON.stringify(request)]).size > maxSourceBytes) {
    throw new Error('编码后超过 24 MiB，请选用较小的文件。')
  }
}

export async function read_source(file: File): Promise<SourceInput> {
  const { name } = file
  const format = name.toLowerCase().split('.').at(-1)
  if ((format !== 'txt' && format !== 'md') || !name.includes('.') || /[/\\:\0]/.test(name)) {
    throw new Error('仅支持 TXT 和 Markdown（.md）文件。')
  }
  if (file.size > maxSourceBytes) throw new Error('文件超过 24 MiB，请选择较小的文件。')
  let text: string
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(await file.arrayBuffer()).replace(/\r\n?/g, '\n')
  } catch {
    throw new Error('无法读取，请确认文件是 UTF-8 编码。')
  }
  if (!text.trim() || text.includes('\0')) throw new Error('资料为空或含无效字符，请重新选择。')
  return { name, format, text, origin: name, version: 'v1', use_allowed: false }
}

export function codePointRange(text: string, from: number, to: number, offset: number) {
  const breaksPair = (i: number) => /[\uD800-\uDBFF]/.test(text[i - 1]) && /[\uDC00-\uDFFF]/.test(text[i])
  if (from < 0 || to > text.length || from >= to || breaksPair(from) || breaksPair(to)
      || !text.slice(from, to).trim()) return
  const start = offset + Array.from(text.slice(0, from)).length
  return { start, end: start + Array.from(text.slice(from, to)).length }
}

// Keep raw bytes intact, including BOM and line endings. API-013 checks each
// chosen item separately so an invalid encoding cannot discard the other items.
export async function batchBytes(file: File, signal: AbortSignal) {
  if (file.size > maxSourceBytes) throw new Error('文件超过 24 MiB，请选择较小的文件。')
  signal.throwIfAborted()
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    const abort = () => reader.abort()
    signal.addEventListener('abort', abort, { once: true })
    reader.onloadend = () => {
      signal.removeEventListener('abort', abort)
      if (typeof reader.result !== 'string') reject(new Error('文件无法读取，请重新选择。'))
      else resolve(reader.result.slice(reader.result.indexOf(',') + 1))
    }
    reader.readAsDataURL(file)
  })
}
