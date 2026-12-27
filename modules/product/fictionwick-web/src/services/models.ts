import { client } from './client'
import type { ConfigReceipt, ModelChange } from '../types/billing'

export function configure(config_version: number, change: ModelChange, request_id: string) {
  return client.post<never, ConfigReceipt>('/models/configure', { request_id, config_version, change })
}

export function testConnection(config_version: number, model_id: string, request_id: string) {
  // A synchronous connection check can take the full 180-second model deadline.
  return client.post<never, { call_id: string; connected: true }>('/models/test', {
    config_version, model_id, request_id, confirm_live: true,
  }, { timeout: 190000 })
}
