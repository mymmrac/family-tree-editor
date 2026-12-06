import { describe, expect, it } from 'vitest'
import { parseShareHash } from '../app/persistence/share'

describe('share links', () => {
  it('parses a valid share hash payload', () => {
    const payload = { v: 1, id: 'file-1', server: 'store1', name: 'tree.bin', key: 'abc123' }
    const hash = '#share=' + btoa(JSON.stringify(payload)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '')

    expect(parseShareHash(hash)).toEqual(payload)
  })

  it('rejects invalid share hashes', () => {
    expect(parseShareHash('')).toBeNull()
    expect(parseShareHash('#nope')).toBeNull()
    expect(parseShareHash('#share=not-base64')).toBeNull()
  })
})
