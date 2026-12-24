// "This isn't my computer": keeps everything bpad would normally persist for a
// user in this tab's memory instead of localStorage.
//
// The choice is tied to the username, not to a global switch, and it outlives
// logout: a request or a draft save that finishes after the user logged out
// still lands in memory rather than on the disk of a shared computer.
//
// Imports nothing on purpose — every module that persists data depends on it.
export type UserStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>

const memory = new Map<string, Map<string, string>>()

// Longest idle time before the vault locks on someone else's computer.
export const PUBLIC_AUTO_LOCK_MINUTES = 5

export function isPublicComputer(username: string | null): boolean {
  return username !== null && memory.has(username)
}

// Whether anyone chose the option in this tab, to pre-tick it next time.
export function wasPublicComputer(): boolean {
  return memory.size > 0
}

// Where to keep data belonging to `username`.
export function storageFor(username: string): UserStorage {
  const data = memory.get(username)
  if (!data) return localStorage
  return {
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => void data.set(k, v),
    removeItem: (k) => void data.delete(k),
  }
}

function ownsKey(username: string, key: string): boolean {
  if (
    [
      `bpad.cache.notes.${username}`,
      `bpad.cache.auth.${username}`,
      `bpad.pref.sort.${username}`,
      `bpad.pref.autolock.${username}`,
      `bpad.pref.notepad.${username}`,
      `bpad.limit.images.${username}`,
    ].includes(key)
  ) {
    return true
  }
  // Match the slot too: "bpad.draft.ann." is also a prefix of ann.lee's drafts.
  const prefix = `bpad.draft.${username}.`
  if (!key.startsWith(prefix)) return false
  const slot = key.slice(prefix.length)
  return slot === 'new' || slot.startsWith('note:')
}

function biometricUser(): string | null {
  try {
    return JSON.parse(localStorage.getItem('bpad.biometric') ?? '').username
  } catch {
    return null
  }
}

// Record the choice made at login. Turning it on also takes over whatever an
// earlier, ordinary login by the same user left in this browser: moved rather
// than deleted, so an unsaved draft is still offered in this session.
export function setPublicComputer(username: string, on: boolean): void {
  const current = memory.get(username)
  if (!on) {
    memory.delete(username)
    // Keep a draft from before the session expired, now that saving is fine.
    try {
      current?.forEach((value, key) => localStorage.setItem(key, value))
    } catch {
      /* quota / private mode – best-effort, like every write of this data */
    }
    return
  }
  const data = current ?? new Map<string, string>()
  memory.set(username, data)
  clearLocalStorage(username, (key, value) => {
    if (!data.has(key)) data.set(key, value)
  })
}

function clearLocalStorage(username: string, keep?: (key: string, value: string) => void): void {
  try {
    const keys: string[] = []
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i)
      if (key && ownsKey(username, key)) keys.push(key)
    }
    for (const key of keys) {
      keep?.(key, localStorage.getItem(key)!)
      localStorage.removeItem(key)
    }
    if (localStorage.getItem('bpad.lastUser') === username) localStorage.removeItem('bpad.lastUser')
    if (biometricUser() === username) localStorage.removeItem('bpad.biometric')
  } catch {
    /* storage unavailable – then nothing was left there either */
  }
}

// The account is gone: drop everything this browser holds for it.
export function forgetUser(username: string): void {
  clearPublicData(username)
  clearLocalStorage(username)
}

// Drop the in-memory data at logout. The user stays marked, see the top.
export function clearPublicData(username: string): void {
  memory.get(username)?.clear()
}

export function limitAutoLock(username: string | null, minutes: number | null): number | null {
  if (!isPublicComputer(username)) return minutes
  return Math.min(minutes ?? PUBLIC_AUTO_LOCK_MINUTES, PUBLIC_AUTO_LOCK_MINUTES)
}
