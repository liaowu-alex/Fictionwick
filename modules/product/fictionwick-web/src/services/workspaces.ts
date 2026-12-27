import { activeAccess, hasRole, release, scoped } from '../stores/access'
import { checkSourceSize } from '../utils/files'
import { ApiError, client } from './client'
import type { AuthorWorkspace, BookState, Change, Receipt, Workspace } from '../types/workspace'

const path = '/workspaces/local'
export async function checkService() {
  const health = await client.get<never, { build: string; ready: boolean; busy: boolean }>(path + '/health')
  const expected = release ? import.meta.env.VITE_BUILD_ID : 'local-test'
  if (!health.build || (scoped && health.build !== expected) || health.ready !== true || typeof health.busy !== 'boolean') {
    throw new Error(release ? '工作区版本不符或尚未就绪，请稍后重试。' : '本机服务还没有就绪，请稍后重试。')
  }
  return health
}

export async function readWorkspace(project_id?: string, revision_id?: string, signal?: AbortSignal) {
  const workspace = await client.get<never, Workspace | AuthorWorkspace>(path, { params: { project_id, revision_id }, signal })
  if (workspace.project?.id !== project_id || !Number.isInteger(workspace.version)) {
    throw new Error('返回的项目与当前项目不符，请重新读取。')
  }
  if (project_id && (workspace.project?.revision.project_id !== project_id ||
      workspace.project.readonly !== !!revision_id || (revision_id && workspace.project.revision.id !== revision_id))) {
    throw new Error('稿件版本与请求不符，请重新读取。')
  }
  if ('routes' in workspace) {
    if (!hasRole('author')) throw new Error('请重新验证身份。')
    // Adapt the public assignment list for existing grant and model selectors.
    // Keep the public reader_options separate from model routes and admin configuration.
    const { routes, route_version, ...book } = workspace
    const models: Workspace['models'] = []
    for (const { role, model_id, model_label } of routes) {
      let assigned = models.find(m => m.id === model_id)
      if (!assigned) {
        assigned = { id: model_id, model: model_label, routes: [], readers: [],
          configured: false, priced: false, provider: '', price: null, config_version: route_version }
        models.push(assigned)
      }
      assigned.routes.push(role)
    }
    return { ...book, models, config_version: route_version }
  }
  if (hasRole('author')) throw new Error('无法读取本人的工作区。')
  return workspace
}

export function saveWorkspace(project_id: string, version: number, change: Change, request_id: string) {
  const body = { project_id, version, change, request_id }
  if (change.kind === 'import' || change.kind === 'create' && change.chapters) checkSourceSize(body)
  return client.put<never, Receipt>(path, body)
}

// Import into a new project only. Never reuse the current book's ID or save
// chapters individually. An interrupted acknowledgement may already have committed.
export async function importStory(
  title: string, chapters: { title: string; body: string }[], projectId: string, requestId: string,
): Promise<void> {
  const owner = activeAccess()
  const { books, version } = await readWorkspace()
  if (owner !== activeAccess()) throw new ApiError('请重新验证身份。', 'UNAUTHORIZED')
  if (books.some(item => item.id === projectId)) {
    const { project } = await readWorkspace(projectId)
    if (project?.title === title && project.revision.chapters.length === chapters.length &&
      chapters.every((c, index) => c.title === project.revision.chapters[index].title &&
        c.body === project.revision.chapters[index].body)) return
    throw new ApiError('该作品已存在，请核对后重新导入。', 'CONFLICT')
  }
  await saveWorkspace(projectId, version, { kind: 'create', title, idea: '', chapters }, requestId)
}

// The same rail manages books even with a local draft open. Fetch only the book list,
// never the selected manuscript, and let the server check both state and running jobs.
export async function setBookState(id: string, state: BookState, expected?: BookState): Promise<BookState> {
  const { books, version } = await readWorkspace()
  const book = books.find(item => item.id === id)
  if (!book) throw new ApiError('找不到这部作品，请刷新书架。', 'NOT_FOUND')
  if (!book.state) throw new ApiError('请更新工作台服务后再整理作品。', 'UNAVAILABLE')
  if (book.state === state) return state
  const change = { kind: 'shelf', state, expected: expected ?? book.state } as const
  await saveWorkspace(id, version, change, crypto.randomUUID())
  return state
}
