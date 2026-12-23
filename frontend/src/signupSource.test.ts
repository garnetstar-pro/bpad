import { describe, it, expect } from 'vitest'
import { readSource } from './signupSource'

describe('readSource', () => {
  it('reads a campaign tag next to other parameters', () => {
    expect(readSource('?signup=&src=ads1')).toBe('ads1')
  })

  it('ignores a missing or malformed tag', () => {
    for (const s of ['', '?signup', '?src=', '?src=Ads-1', `?src=${'a'.repeat(17)}`]) {
      expect(readSource(s)).toBeUndefined()
    }
  })
})
