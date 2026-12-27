import type { Session } from '../stores/access'

export type Purpose = 'login' | 'register' | 'reset' | 'setup' | 'bind' | 'google_email'
export type LoginKind = 'email' | 'invited'
export type PasswordPurpose = 'register' | 'setup' | 'reset'
export type GoogleIntent = 'login' | 'register' | 'bind'

export interface AuthOptions {
  password: boolean
  email_password: boolean
  legacy?: boolean
  email: boolean
  register: boolean
  google: boolean
  privacy_version: string
  methods: { password: boolean; invited: boolean; email_masked: string | null; google: boolean } | null
  live_actions: string[]
}

export interface Challenge {
  challenge_id: string
  expires_in_s: number
  retry_after_s: number
}

export interface PasswordGrant {
  result: 'password_required'
  session: null
  grant: string
  expires_in_s: number
}

export type AuthResult =
  | PasswordGrant
  | { result: 'registered' | 'signed_in'; session: Session }
  | { result: 'bound' | 'reset' | 'password_set' | 'cancelled' | 'google_ready' | 'verify_email' | 'confirm_bind'; session: null }
