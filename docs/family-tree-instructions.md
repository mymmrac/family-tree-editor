# Family Tree Visualizer & Editor --- Instructions

## 1. Project goal

Build a browser-based application for creating, exploring, editing, and
preserving complex family trees.

The application must let users:

-   Create and edit people and their relationships.
-   Explore a family through multiple interchangeable visualizations.
-   Represent a wide range of family and social relationships, not only
    a simple biological parent/child hierarchy.
-   Store a broad set of standard person details, events, sources,
    notes, photos, and other attachments.
-   Add custom metadata fields without changing the application schema.
-   Save data locally in the browser.
-   Export a complete portable backup to a file and import it later.
-   Use the application in English and Ukrainian.

This is a **local-first static website**. There must be no application
backend, server-side database, account system, or required external
service. Core functionality must work after the static site has loaded,
including offline use where browser caching permits it.

The project is an editor and personal data store, not merely a read-only
family-tree renderer.

## 2. Core architectural principles

### 2.1 Separate domain data from visualization

The family data model must be independent of any particular
visualization library or layout.

Do not store visualizer-specific concepts (for example, Vue Flow node
positions, edge IDs, viewport state, or component names) as the
canonical representation of family relationships.

Use three distinct layers:

1.  **Domain layer** --- people, relationships, events, media, sources,
    custom fields, and family-tree metadata.
2.  **Persistence and interchange layer** --- repositories backed by
    browser storage, plus versioned import/export.
3.  **Presentation layer** --- visualizers, editors, search, filters,
    and other UI.

A visualizer consumes domain data and produces a view model for
rendering. User actions in a visualizer must be translated into domain
commands or application-level operations. A visualizer must not directly
own or mutate the canonical database representation.

This separation must allow: - Replacing Vue Flow or another
visualization library without migrating family data. - Adding a new
visualizer without changing the domain model. - Switching between
visualizers while retaining the same people and relationships. - Using
different visualizers for different tasks, such as ancestry exploration
or relationship inspection.

Visualizer-specific preferences may be stored separately, keyed by
visualizer and optionally by family tree. Examples include node
positions, zoom, collapsed branches, and selected layout. Such
preferences must never be required to interpret the underlying family
data.

### 2.2 Use an adjacency-list relationship model

Store people as independent records and relationships as separate
records referencing people by stable IDs.

Do not represent the canonical family tree as nested people/children
JSON. Nested structures duplicate shared ancestors and cannot naturally
represent multiple partners, adoptions, step-relations, or other complex
connections.

A relationship record should have, at minimum:

-   A stable ID.
-   A relationship type.
-   A source person ID.
-   A target person ID.
-   Optional dates or validity period.
-   Optional descriptive details and custom metadata.

The meaning and direction of an edge must be defined by its relationship
type. For example, `parent_of` is directional, while a partnership is
conceptually symmetric. Avoid silently treating every relationship as a
directed parent-child edge.

For symmetric relationships, choose and document one consistent storage
convention (for example, store one canonical pair and normalize the
IDs). Do not create duplicate reciprocal records unless a specific
relationship type requires them.

The model should support, where applicable: - Biological parent and
child. - Adoptive parent and child. - Foster parent and child. -
Step-parent and step-child. - Guardian and ward. - Godparent and godchild. - Siblings,
half-siblings, and step-siblings. - Spouses, former spouses, and
partners. - Other user-defined relationship types.

Do not assume that every person has exactly two parents, one partner, or
one family branch. Marriage or partnership alone must not imply
biological parenthood. When a spouse is already recorded as a biological
parent, the application may infer the same biological-parent relationship
for the other spouse; this inference is editable and must not apply to
partners or former spouses.

A `godparent` relationship is directional from godparent to godchild and
does not imply legal guardianship or parenthood.

Relationship types should be extensible. The UI should present
understandable labels and descriptions, while the stored representation
uses stable machine-readable identifiers.

### 2.3 Keep domain entities independent

Use stable IDs (UUIDs or an equivalent collision-resistant identifier)
for people, relationships, events, media, sources, and custom-field
definitions.

Deleting a person must not silently leave invalid references. Define
explicit deletion behavior, including how related relationships, events,
and media are handled. Prefer confirmation and a clear summary of
affected records.

Validate referential integrity when importing data and when writing
relationships.

## 3. Suggested domain model

The following is a conceptual baseline, not a requirement to use these
exact field names. Keep types explicit and documented.

### 3.1 Family tree

A family tree is a container for a user's collection of records. It
should have: - Stable ID. - Name and optional description. - Creation
and modification timestamps. - Schema/data version information where
appropriate.

The design may initially support one active tree, but should not make
multiple trees impossible.

### 3.2 Person

A person should contain stable identity and commonly used genealogical
fields. Avoid making every possible attribute mandatory.

Potential standard fields include:

**Identity** - Given name(s). - Preferred name. - Middle name(s). -
Family name(s) / surname. - Birth/maiden name. - Other names and
aliases. - Gender (optional; not specified, female, male, or other). - Pronouns
(optional). - Title, prefix, and suffix. - Description or biography.

**Life** - Birth date, including support for approximate or partially
known dates. - Birth place. - Baptism or christening details, if
relevant. - Death date and place. - Burial or cremation details. - Cause
of death (optional and sensitive; do not expose unnecessarily). -
Living/deceased/unknown status if it cannot be reliably derived.

**Identity and background** - Nationality or citizenship. - Languages. -
Occupation. - Education. - Religion or cultural affiliation (optional
and sensitive; user-entered only). - Contact or external reference
details (optional).

**Other** - Notes. - Tags. - Custom fields. - Created/updated
timestamps.

Do not model dates as plain strings if the application needs to sort or
compare them. Support uncertain dates such as year-only, month/year,
approximate dates, ranges, and unknown components. Preserve the user's
original date expression when useful.

Places should eventually be reusable entities rather than unstructured
strings alone. At minimum, preserve a display string and allow optional
structured place details.

### 3.3 Relationships

Relationships connect two person records and carry a type plus optional
context.

Potential relationship properties: - Relationship type. - From-person
and to-person IDs. - Start and end dates. - Place. - Status or subtype
where relevant. - Notes. - Sources. - Custom fields.

The model and UI must distinguish a biological relationship from a
legal, adoptive, social, or partnership relationship. Do not infer one
from another except for the explicit spouse-and-known-biological-parent
inference described above.

### 3.4 Events

Support events as separate records associated with one or more people.
Examples: - Birth. - Death. - Marriage or partnership. - Divorce or
separation. - Adoption. - Baptism. - Education. - Residence. -
Migration. - Military service. - Other user-defined events.

An event may have: - Type. - Date or date range, including uncertain
dates. - Place. - Description. - Associated people and their roles. -
Sources. - Custom fields.

Avoid duplicating event data across person records when a shared event
can be represented once and linked to multiple people.

### 3.5 Photos and other files

People may have multiple photos and other attachments. Do not store file
contents as Base64 strings in JSON or as large inline fields in person
records.

Use binary `Blob` storage in IndexedDB, with separate metadata records.
A media record should support: - Stable ID. - Associated person ID(s),
where applicable. - Media kind (photo, document, audio, video, or
other). - Original filename. - MIME type. - Blob content in local
storage. - File size. - Creation/import timestamp. - Optional caption,
description, date, place, and source. - Optional primary/profile-photo
designation. - Optional thumbnail reference or generated thumbnail.

Support more than one photo per person. A person may have no photo, one
primary photo, and additional gallery images. A media item may also be
associated with an event or relationship, not only a person.

Keep original files intact. Thumbnails may be generated for efficient
rendering, but must not replace the original. Handle unsupported image
formats and failed thumbnail generation gracefully.

For larger files, consider browser memory use: avoid loading every
original image into memory at once. Create object URLs when needed and
revoke them when no longer used.

### 3.6 Sources and citations

Genealogical facts may have different levels of certainty. Support
sources and citations so users can record where information came from.

A source may include title, author/creator, publication details, URL,
archive/reference identifier, notes, and attached files. Facts, events,
and relationships should be able to reference one or more sources.

Do not present user-entered facts as verified facts unless the user has
marked them as such.

### 3.7 Custom metadata

Users must be able to define custom fields for people and, where useful,
for relationships, events, and media.

A custom-field definition should include: - Stable ID. - Display name. -
Machine-readable key. - Target entity type. - Field type (text, long
text, number, date, boolean, single choice, multiple choice, URL,
etc.). - Optional choices/options. - Required/optional status. -
Optional description and display settings.

Store custom values separately from the fixed standard schema or in a
structured, validated custom-fields object. Do not let custom fields
overwrite standard properties.

Renaming a custom field should not lose its values. Deleting a field
should require confirmation and explain what happens to existing values.

## 4. Persistence: static website with no backend

Use browser storage as the only required persistence layer.

### IndexedDB

Use **Dexie.js** as the IndexedDB abstraction.

Store structured records in separate tables, for example: - Trees. -
People. - Relationships. - Events. - Places. - Sources. - Media metadata
and Blob contents. - Custom-field definitions and values. - Application
preferences.

Define indexes for common lookups, including IDs, tree IDs, person IDs,
relationship endpoints, entity associations, and media associations.

Use Dexie transactions for operations that update multiple related
records. For example, deleting a person and cleaning up or reassigning
related records should be atomic where possible.

Keep persistence behind repository/service interfaces. UI components
must not issue arbitrary IndexedDB queries directly.

### Browser storage limits and durability

Browser storage is quota-limited and may be cleared by the user or
browser. Request persistent storage with the Storage API where
available, but do not assume the request will be granted.

Show storage usage/quota information when available. Explain that
browser storage is not a substitute for backups.

The application must remain usable when persistence APIs are unavailable
or storage operations fail: show a clear error and avoid claiming that
unsaved edits were saved.

### No server dependency

The deployed application should be static files. Do not add API routes,
server endpoints, server-side database access, authentication, or
mandatory cloud services.

All core operations---including editing, search, visualization, photo
management, import, and export---must run in the browser.

Do not make core functionality depend on a third-party API. Any optional
external links or future integrations must be non-essential.

## 5. Import and export

Provide a complete backup/restore workflow.

### Archive format

Use a ZIP archive rather than putting binary files into JSON as Base64.

A possible archive layout:

``` text
family-tree-backup.zip
├── manifest.json
├── data/
│   ├── trees.json
│   ├── people.json
│   ├── relationships.json
│   ├── events.json
│   ├── places.json
│   ├── sources.json
│   └── custom-fields.json
└── media/
    ├── <media-id-1>
    ├── <media-id-2>
    └── ...
```

The exact layout may evolve, but it must be documented and versioned.
The manifest should include: - Archive format identifier. - Archive
format version. - Application/schema version. - Export timestamp. - Tree
identifiers and names. - Media inventory and paths. - Optional file
sizes and checksums.

Use **JSZip** for archive creation and extraction.

### Export requirements

-   Export all records needed to reconstruct the tree.
-   Include original media files and required metadata.
-   Preserve stable IDs and all relationships.
-   Preserve custom-field definitions and values.
-   Preserve dates, uncertainty, notes, and sources.
-   Do not export transient UI state unless explicitly intended.
-   Do not silently omit unsupported data.

### Import requirements

-   Validate the archive structure, manifest, schema version, JSON data,
    media references, and relationship references before committing
    changes.
-   Reject malformed or unsupported archives with useful errors.
-   Protect against path traversal and unsafe archive paths.
-   Support a clear restore mode (replace current tree/data) and, if
    implemented, a merge mode.
-   Show a summary before applying an import.
-   Avoid partial imports: validate first and apply changes
    transactionally where practical.
-   Handle duplicate IDs and conflicting records explicitly during
    merge.
-   Keep import logic separate from UI components.

Implement schema migrations for future archive/data versions. Never
silently reinterpret an unknown newer version.

## 6. Multiple interchangeable visualizers

The application should support multiple ways to explore the same
underlying family data.

Potential visualizers include:

1.  **Pedigree / ancestor view** --- starts from a selected person and
    expands toward parents and earlier generations.
2.  **Descendant view** --- starts from a selected person or couple and
    expands toward descendants.
3.  **Traditional family tree** --- displays multiple generations with
    parent/child connections.
4.  **Horizontal tree** --- lays out generations from left to right.
5.  **Radial view** --- arranges generations around a selected person.
6.  **Relationship network** --- displays people as nodes and all
    selected relationship types as edges.
7.  **Focused person view** --- centers one person and displays
    configurable nearby relatives and connections.
8.  **Event timeline**  --- timeline of all events that happened during 
    some period of time.

These are different presentations of the same domain records. A
visualizer may intentionally show only a subset of relationship types,
but it must communicate which types are hidden or displayed.

The horizontal tree places generations from left to right using explicit
biological, adoptive, foster, and step-parent relationships. Symmetric
spouse and sibling relationships keep people in the same generation;
other relationship types do not determine generation placement. Its
layout is deterministic and independent of saved network node positions.
When children share the same two distinct biological parents in the horizontal
view, join both parent lines once, draw one shared trunk in a lane reserved for
that parent pair, then branch from a shared split point to each child. Keep
both parent-child relationship records in the family data.
Vertical spacing follows family branches: recorded partners stay adjacent
within compact household groups, card height follows the displayed label,
parent groups align with the children they connect to, and unrelated branches
may have gaps between them. Sibling links keep people in the same generation
without merging their household groups.
People without visible relationships are grouped in a separate column
after connected generations.

### Visualizer contract

Define a stable interface between the application/domain layer and each
visualizer. Conceptually, each visualizer needs: - A way to receive the
relevant people and relationships. - A way to receive the selected
person/tree and active filters. - A way to receive display
preferences. - A way to emit user intents such as select person, open
editor, create relationship, or change focus. - A way to save and
restore visualizer-specific preferences.

Do not make the domain model depend on a particular visualizer's
node/edge format.

### Editing from visualizers

Users should be able to initiate edits from a visualization, but the
visualization must call application-level commands. For example: - Add a
person. - Connect two existing people. - Create a new relationship. -
Edit a person. - Remove a relationship. - Change the focused person.

Validate all commands in the domain/application layer, not only in the
UI.

### Vue Flow

Use **Vue Flow** as the initial graph-rendering and interaction library.
Its nodes and edges are presentation objects, not the canonical data
model.

Create adapters that convert domain people and relationships into Vue
Flow nodes and edges. Keep this mapping isolated so another renderer can
be introduced later.

Node positions and layout state may be persisted as optional
visualization preferences. They must not be required to rebuild the
family tree.

## 7. Internationalization: English and Ukrainian

Implement i18n from the beginning, with **English (`en`) and Ukrainian
(`uk` or the chosen project convention, consistently applied)** as
supported locales.

Use a proper localization system rather than hard-coded strings or
scattered conditional expressions.

Requirements: - All user-facing UI text must come from translation
messages. - Provide English and Ukrainian translations. - Include a
language selector. - Persist the selected locale locally. - Use
locale-aware date and number formatting. - Keep domain values and stored
relationship identifiers language-neutral. - Translate relationship
labels, field labels, validation errors, empty states, menus, dialogs,
and accessibility labels. - Do not store translated labels as canonical
data. - Custom-field display names are user data; allow users to enter
them in their preferred language. A future enhancement may support
localized custom-field labels.

Choose and configure a Nuxt-compatible i18n solution. Keep translation
files organized by locale and feature/domain where practical. Missing
translations should be detectable during development.

## 8. UI and interaction expectations

The interface should be designed for exploring and editing potentially
large and complex families.

Provide: - A main visualization workspace. - Search by person name and
other useful fields. - A person details/editor panel. - A way to add,
edit, and remove people and relationships. - Relationship-type
filters. - A focused-person or center-on-person action. - Zoom, pan,
fit-to-view, and minimap where appropriate. - A photo gallery and
primary-photo selection. - Event, source, notes, and custom-field
editing. - Import/export and backup controls. - Clear
unsaved/error/storage states.

Avoid putting every field into one enormous form. Organize person
editing into logical sections (identity, life events, relationships,
media, sources, notes, and custom fields). Make optional and unknown
information easy to leave blank.

Do not assume the graph itself is the only way to edit data. Provide
accessible forms and lists for relationship management, because some
complex relationships are difficult to create or understand through
drag-and-drop alone.

Large graphs need performance-conscious rendering. Avoid rendering every
person and every original photo at once. Support focused subgraphs,
filtering, progressive expansion, and efficient thumbnails.

## 9. Data integrity and validation

Implement validation in shared domain/application code.

At minimum: - Every relationship endpoint must reference an existing
person. - IDs must be unique within their entity type and scope. -
Relationship types must be recognized or explicitly supported as custom
types. - Invalid self-relations should be rejected where the
relationship type disallows them. - Deletion must handle dependent
records explicitly. - Media references must resolve to available media
records. - Custom values must match their field definitions. - Imports
must be validated before replacing existing data.

Do not impose assumptions that make legitimate family structures
impossible. For example, avoid globally enforcing exactly two parents,
exactly one spouse, or a strict acyclic graph across all relationship
types. If a particular relationship type has domain-specific
constraints, validate those constraints explicitly and explain them to
the user.

## 10. Suggested dependency responsibilities

The project scaffold and dependencies already exist. Do not recreate the
project or reinstall dependencies unless explicitly requested.

Use the installed dependencies for these responsibilities:

-   **Nuxt 4** --- application framework, routing, development server,
    and static generation.
-   **Vue 3 / TypeScript** --- UI components and typed
    application/domain code.
-   **Vue Flow (`@vue-flow/core`)** --- initial interactive graph
    renderer and editor surface.
-   **Vue Flow Background** --- optional graph background/grid.
-   **Vue Flow Controls** --- zoom and viewport controls.
-   **Vue Flow Minimap** --- navigation in large graphs.
-   **Dexie** --- IndexedDB persistence and transactions.
-   **Zod** --- runtime validation of imported data and
    external/untrusted values; share schemas where appropriate.
-   **JSZip** --- ZIP archive import and export.
-   **TypeScript** --- static typing across domain, services, and UI.

If an i18n dependency is not already present, choose and add a
Nuxt-compatible i18n package. Do not assume a package is installed
merely because i18n is required.

Do not introduce a graph database, backend, remote file store, or
additional state-management library without a concrete need. Prefer
small, explicit domain services and composables.

## 11. Implementation guidance for coding agents

Work incrementally. Preserve a working application at each stage.

Suggested implementation order:

1.  Inspect the existing scaffold and dependencies. Do not replace the
    project's setup without a reason.
2.  Define and document domain types and Zod schemas.
3.  Implement IndexedDB schema, migrations, repositories, and
    transaction boundaries.
4.  Implement person, relationship, event, source, media, and
    custom-field operations.
5.  Implement the versioned ZIP import/export format, including binary
    files.
6.  Add English/Ukrainian i18n and ensure all UI strings are localized.
7.  Build the first visualizer using Vue Flow and an adapter from domain
    data to graph nodes/edges.
8.  Add person and relationship editing through application-level
    commands.
9.  Add additional visualizers using the same domain and repository
    layers.
10. Add validation, error handling, accessibility, and performance
    improvements.

For every feature: - Keep domain logic out of Vue components. - Keep
IndexedDB access out of visualization components. - Do not couple
canonical records to renderer-specific structures. - Validate data at
boundaries. - Handle empty, loading, error, and unavailable-storage
states. - Add tests for domain logic, import/export, migrations, and
relationship edge cases. - Update documentation when the data model or
archive format changes.

## 12. Acceptance criteria

The project is not considered complete until:

-   It can be deployed as static files without an application backend.
-   It can create, edit, and delete people.
-   It can create and edit multiple relationship types between people.
-   It supports complex structures such as multiple partnerships,
    adoption, and step-relations.
-   People, relationships, events, sources, and custom metadata persist
    after a page reload.
-   Multiple photos and other attachments can be associated with people
    and relevant records.
-   Original media files are preserved.
-   At least two distinct visualizers can display the same underlying
    family data without data migration.
-   Editing through a visualizer updates the domain data, not a
    renderer-specific copy.
-   English and Ukrainian are available throughout the UI.
-   A complete ZIP backup can be exported and imported, including photos
    and other attachments.
-   Invalid imports do not corrupt or partially overwrite existing data.
-   The application clearly communicates browser storage limitations and
    encourages regular backups.

### Current implementation archive notes

The ZIP backup currently contains `manifest.json`, record arrays in `data/trees.json`, `people.json`, `relationships.json`, `events.json`, `sources.json`, `media.json`, and `customFields.json`, plus original binary files at `media/<media-id>`. Its manifest uses format identifier `family-tree-backup` and format version `1`. Restore is replace-only; merge and migrations for later versions remain future work.
