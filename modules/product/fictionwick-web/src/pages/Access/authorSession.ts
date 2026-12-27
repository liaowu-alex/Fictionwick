// The preview has no local account database or authenticated state.
export function signedAuthor(): string { return '' }
export function leaveAuthor() { return }
export const changeDemoPassword: (current: string, next: string) => Promise<boolean> = async () => false
