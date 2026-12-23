import { describe, it, expect, beforeEach, vi } from 'vitest'

const store = new Map<string, string>()
const storage = {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => void store.set(k, v),
  removeItem: (k: string) => void store.delete(k),
}
const NOW = 1_000_000

// Module state is the open tab, so loading the page means a fresh module.
async function loadPage(type: string, now = NOW) {
  vi.resetModules()
  const guest = await import('./guestNote')
  guest.restoreGuestNote(type, storage, now)
  return guest
}

beforeEach(() => {
  store.clear()
  vi.stubGlobal('sessionStorage', storage)
  vi.spyOn(Date, 'now').mockReturnValue(NOW)
})

describe('restoring after a page load', () => {
  it('brings the text back after a reload', async () => {
    ;(await loadPage('navigate')).setGuestNote('hello')
    expect((await loadPage('reload')).getGuestNote()).toBe('hello')
  })

  it.each(['back_forward', 'navigate'])('deletes the text of a tab opened again (%s)', async (type) => {
    ;(await loadPage('navigate')).setGuestNote('hello')
    expect((await loadPage(type)).getGuestNote()).toBe('')
    // Reloading the reopened tab must not bring it back either.
    expect((await loadPage('reload')).getGuestNote()).toBe('')
  })

  it('deletes text left behind too long ago, whatever the browser calls the load', async () => {
    ;(await loadPage('navigate')).setGuestNote('hello')
    expect((await loadPage('reload', NOW + 61_000)).getGuestNote()).toBe('')
    expect(store.size).toBe(0)
  })

  it('survives a damaged record', async () => {
    store.set('bpad.guest', '{')
    expect((await loadPage('reload')).getGuestNote()).toBe('')
  })
})

describe('saving into an account', () => {
  it('forgets the text only once the note is stored', async () => {
    const guest = await loadPage('navigate')
    guest.setGuestNote('hello')
    await expect(guest.saveGuestNote(() => Promise.reject(new Error('offline')))).rejects.toThrow('offline')
    expect(guest.getGuestNote()).toBe('hello')
    expect(store.size).toBe(1)

    await guest.saveGuestNote(async () => ({ id: 'n1' }))
    expect(guest.getGuestNote()).toBe('')
    expect(store.size).toBe(0)
    expect(guest.takeSavedNoteId()).toBe('n1')
    expect(guest.takeSavedNoteId()).toBeNull()
  })

  it('stores one note when two callers save at once', async () => {
    const guest = await loadPage('navigate')
    guest.setGuestNote('hello')
    const create = vi.fn(async () => ({ id: 'n1' }))
    await Promise.all([guest.saveGuestNote(create), guest.saveGuestNote(create)])
    await guest.saveGuestNote(create)
    expect(create).toHaveBeenCalledExactlyOnceWith('hello')
  })

  it('stores nothing for blank text', async () => {
    const guest = await loadPage('navigate')
    guest.setGuestNote('  \n')
    const create = vi.fn(async () => ({ id: 'n1' }))
    await guest.saveGuestNote(create)
    expect(create).not.toHaveBeenCalled()
    expect(guest.hasGuestNote()).toBe(false)
  })
})

describe('size limit', () => {
  // The API takes at most 65536 characters of Base64 ciphertext (models.py).
  const ciphertextLength = (content: string) => {
    const payload = JSON.stringify({ title: content.split('\n')[0], content, url: null, tags: [] })
    return Math.ceil((new TextEncoder().encode(payload).length + 16) / 3) * 4
  }

  it.each(['a', 'ž', '"', '\n'])('agrees with the API for %j', async (char) => {
    const { fitsInNote } = await loadPage('navigate')
    let n = 1
    while (fitsInNote('title\n' + char.repeat(n + 500))) n += 500
    expect(ciphertextLength('title\n' + char.repeat(n))).toBeLessThanOrEqual(65536)
    expect(ciphertextLength('title\n' + char.repeat(n + 1000))).toBeGreaterThan(65536)
  })
})
