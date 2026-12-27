import type { Pin, pinStore, bodySignature } from './passagePins'

interface Snapshot {
  pins: Pin[]
  localBody?: string
}

// The chapter editor stays mounted behind the full text. Both surfaces must
// see a keystroke's new offsets immediately, including before its digest settles.
function channel(storage: ReturnType<typeof pinStore>, sign: typeof bodySignature, release: () => void) {
  const listeners = new Set<() => void>()
  let state: Snapshot
  let current: { body: string; request: Promise<string | undefined> } | undefined
  let pending = 0
  try { state = { pins: storage.read() } } catch { state = { pins: [] } }
  function digest(body: string) {
    if (current?.body !== body) current = { body, request: sign(body).catch(() => undefined) }
    return current.request
  }
  function update(next: Snapshot) {
    state = next
    listeners.forEach(listener => listener())
  }
  function releaseIfIdle() {
    if (!listeners.size && !pending) release()
  }
  return {
    storage, digest, update,
    read: () => state,
    subscribe(listener: () => void) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
        // Allow a remount within the same render before releasing the snapshot.
        if (!listeners.size) queueMicrotask(releaseIfIdle)
      }
    },
    async move(pins: Pin[], body: string, revision: string) {
      const next = { pins, localBody: body }
      pending++
      update(next)
      try {
        const signature = await digest(body)
        // A newer keystroke, mark or removal wins. A reader closing the full
        // text must not cancel the last valid update in an inactive chapter.
        if (state !== next) return
        if (!signature && pins.length) throw new Error('MARKS_UNVERIFIED')
        const verified = pins.map(pin => ({ ...pin, signature, revision }))
        storage.write(verified)
        update({ pins: verified })
      } finally {
        pending--
        releaseIfIdle()
      }
    },
  }
}

export function createPinSession(open: typeof pinStore, sign: typeof bodySignature) {
  const channels = new Map<string, ReturnType<typeof channel>>()
  return (project: string, chapter: string, guest: boolean) => {
    const key = JSON.stringify([project, chapter, guest])
    const active = channels.get(key)
    if (active) return active
    const created = channel(open(project, chapter, guest), sign, () => {
      if (channels.get(key) === created) channels.delete(key)
    })
    channels.set(key, created)
    return created
  }
}
