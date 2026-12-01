# Automatic Relationship Creation

## 1. Purpose

When a user creates a relationship between two people, the system should automatically create other relationships that are highly likely to exist based on the existing family structure.

These automatically created relationships must be regular relationship records using the existing relationship types.

The user can edit or delete them like any other relationship.

The system should favor convenience over strict certainty: some automatically created relationships may be incorrect, but users can correct them manually.

## 2. General Rules

- Automatically create relationships only when a known relationship provides a strong reason to expect another relationship.
- Use only the existing relationship types.
- Do not create duplicate relationships.
- Do not overwrite existing relationships.
- Do not replace explicitly configured relationship types.
- Automatically created relationships must be editable and deletable.
- Automatic relationship creation must trigger the same rules as manually created relationships.
- Prevent infinite recursion when automatically created relationships trigger additional rules.
- When a user deletes an automatically created relationship, do not immediately recreate it through the same inference rule.
- If the user explicitly changes an automatically created relationship, treat the new value as the user's decision.

## 3. Automatic Creation Rules

### 3.1. Married Couple and Biological Parent

When two people are married and one of them is a biological parent of a child, automatically create a `biological_parent` relationship between the other spouse and the same child.

Example:

Existing:
- A → B: `spouse`
- A → C: `biological_parent`

Automatically create:
- B → C: `biological_parent`

This is the default assumption for married couples. If it is incorrect, the user can change the relationship to `step_parent`, `adoptive_parent`, or another appropriate type, or delete it.

Apply the same rule regardless of which spouse is the biological parent.

### 3.2. Children with the Same Biological Parents

When two people have the same biological parent, automatically create a `sibling` relationship between them.

Example:

Existing:
- A → C: `biological_parent`
- A → D: `biological_parent`

Automatically create:
- C → D: `sibling`

Apply this rule when a second shared biological parent is added as well.

Do not automatically use `half_sibling` in this case. The default relationship is `sibling`, which the user can correct if necessary.

### 3.3. Children with the Same Adoptive Parents

When two people have the same adoptive parent, automatically create a `sibling` relationship between them.

Example:

Existing:
- A → C: `adoptive_parent`
- A → D: `adoptive_parent`

Automatically create:
- C → D: `sibling`

### 3.4. Children with the Same Foster Parents

When two people have the same foster parent, automatically create a `sibling` relationship between them.

Example:

Existing:
- A → C: `foster_parent`
- A → D: `foster_parent`

Automatically create:
- C → D: `sibling`

### 3.5. Children with the Same Step-Parent

When two people have the same step-parent, automatically create a `step_sibling` relationship between them.

Example:

Existing:
- A → C: `step_parent`
- A → D: `step_parent`

Automatically create:
- C → D: `step_sibling`

### 3.6. Spouse and Former Spouse

When a spouse relationship is changed to `former_spouse`, do not automatically remove any parent or sibling relationships created previously.

Historical relationships must remain until explicitly changed by the user.

Do not automatically create a `former_spouse` relationship based on other relationship types.

## 4. Rules That Must Not Be Applied

Do not automatically create relationships in the following cases:

- A `partner` relationship does not imply biological parenthood.
- A `former_spouse` relationship does not imply biological parenthood.
- A `guardian` relationship does not imply parenthood.
- A shared `guardian` does not imply sibling relationships.
- A shared biological and adoptive parent must not produce duplicate sibling relationships.
- A shared parent of different types must not automatically create multiple sibling relationships between the same people.

## 5. Duplicate Prevention

Before creating a relationship:

1. Check whether a relationship of the target type already exists between the people.
2. If it exists, do nothing.
3. If another relationship type already exists between the same people, do not overwrite it.
4. Allow multiple different relationship records between the same people only when explicitly supported by the application.

For example, if two people already have a `half_sibling` relationship, do not automatically replace it with `sibling`.

## 6. Relationship Direction

Parent relationships are directional:

- `biological_parent`: parent → child
- `adoptive_parent`: parent → child
- `foster_parent`: parent → child
- `step_parent`: step-parent → step-child
- `guardian`: guardian → dependent
- `godparent`: godparent → godchild

Sibling, spouse, former spouse, and partner relationships are symmetric.
Godparent relationships are directional and do not imply parenthood or
guardianship.

When automatically creating symmetric relationships, use the same canonical endpoint ordering as the rest of the application.

## 7. Processing Rules

Automatic relationship creation must be processed as part of the relationship creation workflow.

Recommended process:

1. Save the explicitly requested relationship.
2. Find all automatic creation rules affected by the new relationship.
3. Generate candidate relationships.
4. Check candidates for duplicates and conflicts.
5. Create valid candidates.
6. Process newly created relationships against applicable rules.
7. Stop when no additional relationships can be created.

Use a recursion guard or work queue to avoid recursive calls and infinite loops.

## 8. User Control

Automatically created relationships are normal relationship records.

The user must be able to:
- Change their type.
- Delete them.
- Add additional relationships between the same people when appropriate.

Do not automatically recreate a relationship that the user explicitly deleted.

Track the origin of a relationship internally:

- `manual`
- `automatic`

This metadata should not change how relationships are displayed or edited. Store a suppression record when an automatic relationship is explicitly deleted or changed, so the same inference does not recreate the user's decision. Preserve suppression records in backups.

## 9. Important Implementation Notes

- All rules must be deterministic.
- Rules must work regardless of which relationship is added first.
- Adding the same relationship multiple times must not create duplicates.
- Updating a relationship must trigger the relevant rules.
- Deleting a relationship must not automatically delete other relationships.
- Automatically created relationships must not overwrite manual relationships.
- Keep automatic relationship creation independent of the graph visualization implementation.

The relationship records remain the single source of truth. Automatic rules only help populate them.
