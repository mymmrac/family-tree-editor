# Family Tree

A local-first browser application for creating and exploring complex family trees. Family records and original attachments stay in the browser's IndexedDB storage; the application does not require an account, backend, or external service.

## Development

Use the project's existing dependencies with pnpm:

```bash
pnpm dev
pnpm test
pnpm build
```

Generate deployable static files with `pnpm generate`. The generated site is written to `.output/public`; deploy that directory to any static web host. Because data is stored locally in the browser, each browser profile has its own data and regular ZIP backups are important.

The GitHub Actions workflow publishes the generated site to GitHub Pages from the repository's default branch. Set the repository's Pages build and deployment source to **GitHub Actions** in its settings to enable publishing.

## Features

- Multiple family trees with editable people, typed relationships, events, sources, custom fields, and attachments.
- Relationship network and event timeline views over the same domain records.
- English and Ukrainian interface with locally remembered language selection.
- IndexedDB persistence through Dexie, including binary Blob storage for original media files.
- ZIP backup export and validated replace/restore import.

## Backup format

Backups are versioned ZIP files containing `manifest.json`, JSON records under `data/` (`trees.json`, `people.json`, `relationships.json`, `events.json`, `sources.json`, `media.json`, and `customFields.json`), and original files under `media/<media-id>`. The manifest inventories trees and media. Import validates record schemas, IDs, relationship endpoints, citations, associations, custom-field values, and media sizes before replacing local data in one IndexedDB transaction. Import currently supports replace/restore only; it does not merge records.

Browser storage is quota-limited and may be cleared by the browser or user. The application requests persistent storage when supported, shows available quota information, and recommends exporting backups regularly. ZIP backups are the portable recovery mechanism.
