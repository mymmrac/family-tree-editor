export function autocompleteValues<T extends object>(records: readonly T[], field: string): string[] {
  return uniqueAutocompleteValues(records.map(record => (record as Record<string, unknown>)[field]))
}

export function uniqueAutocompleteValues(values: readonly unknown[]): string[] {
  const seen = new Set<string>()
  const suggestions: string[] = []

  function add(value: unknown): void {
    if (Array.isArray(value)) {
      value.forEach(add)
      return
    }

    if (typeof value === 'object' && value !== null && 'display' in value) {
      add(value.display)
      return
    }

    if (typeof value !== 'string') return
    const suggestion = value.trim()
    const normalized = suggestion.toLocaleLowerCase()
    if (!suggestion || seen.has(normalized)) return

    seen.add(normalized)
    suggestions.push(suggestion)
  }

  values.forEach(add)
  return suggestions
}