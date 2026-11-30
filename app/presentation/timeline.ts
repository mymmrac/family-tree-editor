import type { FamilyEvent, GenealogicalDate, Person, Relationship } from '../domain/family'

export type TimelineEntry =
  | { kind: 'event'; id: string; date?: GenealogicalDate; event: FamilyEvent; participantIds: string[]; place?: string; description?: string }
  | { kind: 'person'; id: string; date: GenealogicalDate; fact: 'birth' | 'death'; participantIds: [string]; place?: string }
  | { kind: 'relationship'; id: string; date: GenealogicalDate; milestone: 'start' | 'end'; relationshipType: string; participantIds: [string, string] }

function timelineSortDate(date?: GenealogicalDate): string {
  if (!date) return '9999'
  return typeof date === 'string' ? date : date.earliest || `${date.year || 9999}-01-01`
}

export function buildTimelineEntries(
  people: Person[], relationships: Relationship[], events: FamilyEvent[]
): TimelineEntry[] {
  const entries: TimelineEntry[] = events.map(event => ({
    kind: 'event',
    id: `event:${event.id}`,
    date: event.date,
    event,
    participantIds: event.participants.map(participant => participant.personId),
    place: event.place,
    description: event.description
  }))

  for (const person of people) {
    if (person.birthDate) {
      entries.push({
        kind: 'person',
        id: `person:${person.id}:birth`,
        date: person.birthDate,
        fact: 'birth',
        participantIds: [person.id],
        place: person.birthPlace
      })
    }

    if (person.deathDate) {
      entries.push({
        kind: 'person',
        id: `person:${person.id}:death`,
        date: person.deathDate,
        fact: 'death',
        participantIds: [person.id],
        place: person.deathPlace
      })
    }
  }

  for (const relationship of relationships) {
    if (relationship.startDate) {
      entries.push({
        kind: 'relationship',
        id: `relationship:${relationship.id}:start`,
        date: relationship.startDate,
        milestone: 'start',
        relationshipType: relationship.relationshipType,
        participantIds: [relationship.sourcePersonId, relationship.targetPersonId]
      })
    }

    if (relationship.endDate) {
      entries.push({
        kind: 'relationship',
        id: `relationship:${relationship.id}:end`,
        date: relationship.endDate,
        milestone: 'end',
        relationshipType: relationship.relationshipType,
        participantIds: [relationship.sourcePersonId, relationship.targetPersonId]
      })
    }
  }

  return entries.sort((a, b) => timelineSortDate(a.date).localeCompare(timelineSortDate(b.date)))
}