export function isEditPersonShortcut(event: Pick<KeyboardEvent, 'key' | 'code'>): boolean {
  return event.key.toLowerCase() === 'e' || event.code === 'KeyE'
}