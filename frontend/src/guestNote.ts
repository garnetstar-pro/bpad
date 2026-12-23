// The note a visitor writes on the landing page before having an account. There
// is no password yet, so nothing to encrypt it with: it stays in this tab, is
// never sent, and is gone once the tab closes.
//
// sessionStorage only carries it over a reload. Browsers also hand
// sessionStorage back when a closed tab is reopened or duplicated, and on a
// shared computer that may be somebody else — so any load other than a prompt
// reload deletes it. This is the one place that stores a readable note, and the
// exception to storageFor(): there is no user yet.
import { extractTitle } from './titles'

const KEY = 'bpad.guest'
// A reload follows the last write or pagehide within moments. The limit covers
// browsers that might report a reopened tab as a reload.
const RELOAD_WINDOW_MS = 60_000
// The API's cap on Base64 ciphertext (NoteCreate.ct), as bytes of plaintext:
// three quarters of 65536, minus the 16-byte GCM tag.
const MAX_PAYLOAD_BYTES = 65536 * 0.75 - 16

let text = ''
let savedId: string | null = null
let saving: Promise<void> | null = null
const listeners = new Set<() => void>()

function persist(): void {
  try {
    if (text) sessionStorage.setItem(KEY, JSON.stringify({ text, at: Date.now() }))
    else sessionStorage.removeItem(KEY)
  } catch {
    /* storage full or blocked: the text is still in memory */
  }
}

export function restoreGuestNote(
  navigationType: string | undefined,
  storage: Pick<Storage, 'getItem' | 'removeItem'>,
  now: number,
): void {
  try {
    const raw = storage.getItem(KEY)
    if (!raw) return
    storage.removeItem(KEY)
    const stored = JSON.parse(raw) as { text: string; at: number }
    if (navigationType === 'reload' && now - stored.at < RELOAD_WINDOW_MS) setGuestNote(stored.text)
  } catch {
    /* blocked storage or a damaged record: start empty */
  }
}

export const getGuestNote = (): string => text
export const hasGuestNote = (): boolean => text.trim() !== ''

export function setGuestNote(next: string): void {
  text = next
  persist()
  listeners.forEach((l) => l())
}

export function subscribeGuestNote(listener: () => void): () => void {
  listeners.add(listener)
  return () => void listeners.delete(listener)
}

// Checked before sign-up, so nobody creates an account for a note it can't hold.
export function fitsInNote(content: string): boolean {
  const payload = JSON.stringify({ title: extractTitle(content), content, url: null, tags: [] })
  return new TextEncoder().encode(payload).length <= MAX_PAYLOAD_BYTES
}

// Move the text into the account that was just opened. Sign-up and the app both
// call this, possibly at the same time, and must end up with a single note.
export function saveGuestNote(create: (content: string) => Promise<{ id: string }>): Promise<void> {
  if (saving) return saving
  if (!hasGuestNote()) return Promise.resolve()
  saving = create(text)
    .then((note) => {
      savedId = note.id
      setGuestNote('')
    })
    .finally(() => {
      saving = null
    })
  return saving
}

// The note to open after logging in; reported once.
export function takeSavedNoteId(): string | null {
  const id = savedId
  savedId = null
  return id
}

if (typeof window !== 'undefined' && typeof performance !== 'undefined') {
  const [navigation] = performance.getEntriesByType('navigation') as PerformanceNavigationTiming[]
  try {
    restoreGuestNote(navigation?.type, window.sessionStorage, Date.now())
  } catch {
    /* sessionStorage itself may be blocked */
  }
  window.addEventListener?.('pagehide', persist)
  // The back button can revive the whole page from memory, text included.
  window.addEventListener?.('pageshow', (e) => {
    if (e.persisted) setGuestNote('')
  })
  window.addEventListener?.('beforeunload', (e) => {
    if (!hasGuestNote()) return
    e.preventDefault()
    e.returnValue = ''
  })
}
