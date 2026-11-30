import { describe, expect, it } from 'vitest'
import { familyEventSchema, personSchema, relationshipSchema } from '../app/domain/family'
import { buildTimelineEntries } from '../app/presentation/timeline'

const treeId = '40000000-0000-4000-8000-000000000001'
const createdAt = '2024-01-01T00:00:00.000Z'
const metadata = { createdAt, updatedAt: createdAt }

describe('timeline entries', () => {
  it('combines dated person facts and relationship milestones with saved events in date order', () => {
    const personOne = personSchema.parse({
      id: '40000000-0000-4000-8000-000000000002', treeId, givenName: 'Ada',
      birthDate: '1950-02-03', birthPlace: 'London', deathDate: '2010-04-05', ...metadata
    })
    const personTwo = personSchema.parse({
      id: '40000000-0000-4000-8000-000000000003', treeId, givenName: 'Grace', ...metadata
    })
    const relationship = relationshipSchema.parse({
      id: '40000000-0000-4000-8000-000000000004', treeId, relationshipType: 'spouse',
      sourcePersonId: personOne.id, targetPersonId: personTwo.id,
      startDate: '1970-01-01', endDate: '1990-01-01', ...metadata
    })
    const event = familyEventSchema.parse({
      id: '40000000-0000-4000-8000-000000000005', treeId, type: 'other', title: 'Family gathering',
      date: '1980-06-07', participants: [{ personId: personOne.id }], ...metadata
    })

    const entries = buildTimelineEntries([personOne, personTwo], [relationship], [event])

    expect(entries.map(entry => [entry.kind, entry.date, entry.participantIds])).toEqual([
      ['person', '1950-02-03', [personOne.id]],
      ['relationship', '1970-01-01', [personOne.id, personTwo.id]],
      ['event', '1980-06-07', [personOne.id]],
      ['relationship', '1990-01-01', [personOne.id, personTwo.id]],
      ['person', '2010-04-05', [personOne.id]]
    ])
    expect(entries[0]).toMatchObject({ fact: 'birth', place: 'London' })
    expect(entries[1]).toMatchObject({ milestone: 'start', relationshipType: 'spouse' })
    expect(entries[3]).toMatchObject({ milestone: 'end', relationshipType: 'spouse' })
  })

  it('keeps undated saved events but omits undated person facts and relationship milestones', () => {
    const person = personSchema.parse({
      id: '40000000-0000-4000-8000-000000000006', treeId, givenName: 'Ada', ...metadata
    })
    const undatedRelationship = relationshipSchema.parse({
      id: '40000000-0000-4000-8000-000000000007', treeId, relationshipType: 'spouse',
      sourcePersonId: person.id, targetPersonId: '40000000-0000-4000-8000-000000000008', ...metadata
    })
    const undatedEvent = familyEventSchema.parse({
      id: '40000000-0000-4000-8000-000000000009', treeId, type: 'other', title: 'Undated event', ...metadata
    })

    expect(buildTimelineEntries([person], [undatedRelationship], [undatedEvent])).toMatchObject([
      { kind: 'event', date: undefined, event: { title: 'Undated event' } }
    ])
  })
})