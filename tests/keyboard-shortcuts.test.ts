import { describe, expect, it } from 'vitest'
import { isEditPersonShortcut } from '../app/presentation/keyboard-shortcuts'

describe('keyboard shortcuts', () => {
  it('recognizes the edit shortcut in English and Ukrainian keyboard layouts', () => {
    expect(isEditPersonShortcut({ key: 'e', code: 'KeyE' })).toBe(true)
    expect(isEditPersonShortcut({ key: 'E', code: 'KeyE' })).toBe(true)
    expect(isEditPersonShortcut({ key: 'у', code: 'KeyE' })).toBe(true)
    expect(isEditPersonShortcut({ key: 'ы', code: 'KeyS' })).toBe(false)
  })
})