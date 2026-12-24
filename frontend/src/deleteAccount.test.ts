import { describe, it, expect, beforeEach, vi } from 'vitest'

const store = new Map<string, string>()
;(globalThis as unknown as { localStorage: Storage }).localStorage = {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => void store.set(k, v),
  removeItem: (k: string) => void store.delete(k),
  key: (i: number) => [...store.keys()][i] ?? null,
  get length() {
    return store.size
  },
} as Storage

vi.mock('./crypto', async (original) => ({
  ...(await original<typeof import('./crypto')>()),
  deriveKeys: async () => ({ authKey: new Uint8Array(32), encKey: new Uint8Array(32) }),
}))

const { deleteAccount, login } = await import('./authApi')
const { setSession } = await import('./session')
const key = new Uint8Array(32)

const others = ['bpad.cache.notes.bob', 'bpad.draft.ann.lee.new']
const own = ['bpad.cache.notes.ann', 'bpad.cache.auth.ann', 'bpad.draft.ann.new', 'bpad.pref.sort.ann', 'bpad.pref.notepad.ann']

// Answers the salt request, then plays the given responses in order.
function server(...replies: [status: number, body?: unknown][]) {
  const calls: string[] = []
  vi.stubGlobal('fetch', async (url: string) => {
    if (url.includes('/salt')) return new Response(JSON.stringify({ salt: 'AAAA' }))
    calls.push(url)
    const reply = replies.shift()
    if (!reply) throw new TypeError('network')
    return new Response(JSON.stringify(reply[1] ?? {}), { status: reply[0] })
  })
  return calls
}

beforeEach(() => {
  store.clear()
  for (const k of [...own, ...others]) store.set(k, 'x')
  store.set('bpad.lastUser', 'ann')
  store.set('bpad.biometric', JSON.stringify({ username: 'ann' }))
  setSession('token', key, key, 'ann')
})

const untouched = () => expect(store.size).toBe(own.length + others.length + 2)
const onlyOthersLeft = () => expect([...store.keys()].sort()).toEqual([...others].sort())

describe('deleteAccount', () => {
  it('repeats until the server is done, then clears only this user', async () => {
    const calls = server([200, { done: false }], [200, { done: false }], [200, { done: true }])
    await deleteAccount('pw')
    expect(calls).toHaveLength(3)
    onlyOthersLeft()
  })

  it('keeps local data when the password is wrong or the session expired', async () => {
    server([403])
    await expect(deleteAccount('pw')).rejects.toThrow('Wrong password')
    server([401])
    await expect(deleteAccount('pw')).rejects.toThrow('Session expired')
    untouched()
  })

  it('says so when it stopped half-way, and does not claim success', async () => {
    server([200, { done: false }])
    await expect(deleteAccount('pw')).rejects.toThrow('interrupted')
    untouched()
  })

  it('does not contact the server without a token', async () => {
    const calls = server()
    setSession(null, key, key, 'ann')
    await expect(deleteAccount('pw')).rejects.toThrow()
    expect(calls).toHaveLength(0)
  })
})

describe('login to an account whose deletion was interrupted', () => {
  it('finishes the deletion instead of signing in', async () => {
    const calls = server([410, { done: false }], [410, { done: true }])
    await expect(login('ann', 'pw')).rejects.toThrow('has been deleted')
    expect(calls).toHaveLength(2)
    onlyOthersLeft()
  })
})
