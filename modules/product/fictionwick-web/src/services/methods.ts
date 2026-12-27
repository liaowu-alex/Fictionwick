import type { MethodNames, MethodRequest } from '../types/methods'
import { client } from './client'

export function requestMethods(project_id: string, request: MethodRequest) {
  const body = request.action === 'search'
    ? { project_id, action: request.action, query: request.query }
    : { project_id, action: request.action, name: request.name, version: request.version, request_id: crypto.randomUUID() }
  return client.post<never, MethodNames>('/methods', body)
}
