export type MethodAction = 'select' | 'veto'
export interface MethodNames { names: string[] }

export interface EvalResult {
  case_id: string
  snapshot: string
  rule: string
  items: { rank: number; name: string; basis: string; expected: boolean }[]
  missed: string[]
  abstained: boolean
  elapsed_ms: number
}

export type MethodRequest =
  | { action: 'search'; query: string }
  | { action: MethodAction; name: string; version: number }

export interface MethodView extends MethodNames {
  version: number
  notice?: string
  error?: string
}
