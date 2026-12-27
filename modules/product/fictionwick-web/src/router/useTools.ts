import { useSearchParams } from 'react-router'
import { scoped } from '../stores/access'
import type { CallQuery } from '../types/billing'

type Tool = 'old' | 'models' | 'cost' | 'memory' | 'history' | 'sources' | 'feedback' | 'register' | 'batches' | 'legacy' | 'evaluations'
type Filter = Pick<CallQuery, 'job_id' | 'request_id' | 'call_id'> & {
  tab?: 'process'; publication_id?: string; observation_id?: string; batch_id?: string
}

export function useTools() {
  const [params, setParams] = useSearchParams()
  const view = params.get('view')
  const tool: Tool | undefined = view === 'old' || view === 'models' || view === 'cost' || view === 'memory' ||
    view === 'history' || view === 'sources' || view === 'feedback' ||
    (scoped && (view === 'register' || view === 'batches' || view === 'legacy' || view === 'evaluations')) ? view : undefined
  function visit(next: Tool, filter: Filter = {}) {
    const project_id = params.get('project_id')
    setParams({ view: next, ...(project_id && { project_id }), ...filter })
  }
  return { tool, visit, params }
}
