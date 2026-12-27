import { ApiError, client } from './client'
import type { LiveCommission } from '../types/liveCommission'

export async function readCommission(signal: AbortSignal): Promise<LiveCommission> {
  try {
    const info = await client.get<never, LiveCommission>('/live-commission', { signal })
    if (info.state === 'demo' || info.state === 'blocked') return info
    const amount = /^\d+(?:\.\d{1,9})?$/
    if (info.model === 'deepseek-flash' && Number.isSafeInteger(info.config_version) && info.config_version > 0 &&
        amount.test(info.cap_cny) && Number(info.cap_cny) > 0 && amount.test(info.check_cny) &&
        (info.state === 'available' && !info.project_id && !info.job_id && !info.reason ||
          info.state === 'bound' && info.project_id && info.job_id)) return info
    throw new Error('真实委托信息不完整，请重新查询。')
  } catch (error) {
    if (!(error instanceof ApiError && error.code === 'NOT_FOUND')) throw error
    // A release built before API-021 still supports explicit, offline demos.
    return { state: 'demo', reason: null, model: null, config_version: null, cap_cny: null, check_cny: null,
      project_id: null, job_id: null }
  }
}
