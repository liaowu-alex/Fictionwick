import { activeAccess, release, scoped } from '../stores/access'
import type { Archive, Kind, SaveEntry } from '../types/archives'
import type { Receipt } from '../types/workspace'
import { ApiError, client } from './client'

export const archiveSync = release || (scoped && import.meta.env.VITE_ARCHIVE_SYNC === '1')
const path = '/workspaces/local'
type Result<K extends Kind> = {
  archive: { items: Archive<K>[]; pagination: { page: number; total_pages: number; total_items: number } }
}
export async function readArchives<K extends Kind>(kind: K, project?: string, id?: string) {
  const owner = activeAccess()
  const rows: Archive<K>[] = []
  for (let page = 1; ; page++) {
    if (owner !== activeAccess()) throw new ApiError('请重新登录。', 'UNAUTHORIZED')
    const { archive } = await client.get<never, Result<K>>(path, {
      params: { archive_kind: kind, project_id: project, archive_id: id, page, page_size: 100 },
    })
    if (!archive || archive.pagination.page !== page || archive.items.some(row => row.archive_kind !== kind ||
      (row.project_id ?? undefined) !== project || (id && row.id !== id) || !row.id || !Number.isInteger(row.version) || row.version < 1)) {
      throw new Error('存档范围或版本不符，请重新读取。')
    }
    rows.push(...archive.items)
    if (page >= archive.pagination.total_pages) {
      if (rows.length !== archive.pagination.total_items || new Set(rows.map(row => row.id)).size !== rows.length) {
        throw new Error('存档在读取期间有更新，请重新读取。')
      }
      return rows
    }
  }
}

export async function putArchive({ request_id, project_id, version, archive_kind, id, value }: SaveEntry) {
  const receipt = await client.put<never, Receipt>(path, {
    request_id, project_id: project_id ?? undefined, version, change: { kind: 'archive', archive_kind, id, value },
  })
  if (receipt.revision_id !== null || receipt.analysis_job_id !== null || typeof receipt.changed !== 'boolean' ||
    receipt.version !== version + Number(receipt.changed) || receipt.version < 1) {
    throw new ApiError('存档回执无法核对。', 'UNAVAILABLE')
  }
  return receipt
}
