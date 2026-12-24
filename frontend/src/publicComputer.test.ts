import { describe, it, expect, beforeEach, vi } from 'vitest'

const store = new Map<string, string>()
;(globalThis as unknown as { localStorage: Storage }).localStorage = {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => void store.set(k, v),
  removeItem: (k: string) => void store.delete(k),
  clear: () => store.clear(),
  key: (i: number) => [...store.keys()][i] ?? null,
  get length() {
    return store.size
  },
} as Storage

// Module state is the feature here, so every test starts from a fresh "tab".
async function openTab() {
  vi.resetModules()
  return {
    pub: await import('./publicComputer'),
    cache: await import('./offlineCache'),
    drafts: await import('./draftStore'),
    remembered: await import('./rememberedUser'),
    prefs: await import('./preferences'),
    limits: await import('./entitlements'),
    session: await import('./session'),
  }
}

const note = { id: '1', iv: 'iv', ct: 'ct', created_at: '' }
const auth = { salt: 's', wrappedDataKeyPw: { iv: 'i', ct: 'c' } }
const key = new Uint8Array(32).fill(7)
const draft = { content: 'unsaved', tags: [] }

beforeEach(() => store.clear())

describe('someone else’s computer', () => {
  it('writes nothing to localStorage, yet everything works in the tab', async () => {
    const tab = await openTab()
    tab.pub.setPublicComputer('ann', true)
    tab.session.setSession('token', key, key, 'ann')
    tab.cache.cacheNotes('ann', [note])
    tab.cache.cacheAuth('ann', auth)
    await tab.drafts.saveDraft('ann', key, 'new', draft)
    tab.remembered.rememberUser('ann')
    tab.prefs.setSortPref('modified')
    tab.prefs.setAutoLockPref(30)
    tab.prefs.setNotepadPref(true)
    tab.limits.setMaxImagesPerNote(3)

    expect([...store.keys()]).toEqual([])
    expect(tab.cache.getCachedNotes('ann')).toEqual([note])
    expect(await tab.drafts.loadDraft('ann', key, 'new')).toEqual(draft)
    expect(tab.prefs.getSortPref()).toBe('modified')
    expect(tab.prefs.getNotepadPref()).toBe(true)
    expect(tab.limits.getMaxImagesPerNote()).toBe(3)
  })

  it('takes over what an ordinary login left behind, without losing the draft', async () => {
    const before = await openTab()
    before.cache.cacheNotes('ann', [note])
    before.cache.cacheAuth('ann', auth)
    await before.drafts.saveDraft('ann', key, 'new', draft)
    before.remembered.rememberUser('ann')
    store.set('bpad.biometric', JSON.stringify({ username: 'ann' }))

    const tab = await openTab()
    tab.pub.setPublicComputer('ann', true)
    expect([...store.keys()]).toEqual([])
    expect(await tab.drafts.loadDraft('ann', key, 'new')).toEqual(draft)
  })

  it('leaves other people’s data alone, even with a similar username', async () => {
    const tab = await openTab()
    tab.cache.cacheNotes('ann.lee', [note])
    await tab.drafts.saveDraft('ann.lee', key, 'new', draft)
    tab.remembered.rememberUser('ann.lee')
    store.set('bpad.biometric', JSON.stringify({ username: 'ann.lee' }))
    const others = [...store.entries()]

    tab.pub.setPublicComputer('ann', true)
    expect([...store.entries()]).toEqual(others)
  })

  it('keeps a write that finishes after logout off the disk', async () => {
    const tab = await openTab()
    tab.pub.setPublicComputer('ann', true)
    const saving = tab.drafts.saveDraft('ann', key, 'new', draft)
    tab.pub.clearPublicData('ann')
    await saving
    tab.cache.cacheNotes('ann', [note])
    expect([...store.keys()]).toEqual([])
  })

  it('forgets the notes at logout but keeps the option ticked', async () => {
    const tab = await openTab()
    expect(tab.pub.wasPublicComputer()).toBe(false)
    tab.pub.setPublicComputer('ann', true)
    tab.cache.cacheNotes('ann', [note])
    tab.pub.clearPublicData('ann')
    expect(tab.cache.getCachedNotes('ann')).toBeNull()
    expect(tab.pub.wasPublicComputer()).toBe(true)
  })

  it('goes back to localStorage, draft included, when the option is unticked', async () => {
    const tab = await openTab()
    tab.pub.setPublicComputer('ann', true)
    await tab.drafts.saveDraft('ann', key, 'new', draft)
    tab.pub.setPublicComputer('ann', false)
    expect(store.has('bpad.draft.ann.new')).toBe(true)
    expect(await tab.drafts.loadDraft('ann', key, 'new')).toEqual(draft)
  })

  it('caps the auto-lock, and only there', async () => {
    const { pub } = await openTab()
    expect(pub.limitAutoLock('ann', null)).toBeNull()
    expect(pub.limitAutoLock('ann', 60)).toBe(60)
    pub.setPublicComputer('ann', true)
    expect(pub.limitAutoLock('ann', null)).toBe(5)
    expect(pub.limitAutoLock('ann', 60)).toBe(5)
    expect(pub.limitAutoLock('ann', 1)).toBe(1)
  })
})
