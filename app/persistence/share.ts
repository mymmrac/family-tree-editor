import { exportShareSnapshot, readShareSnapshot } from './backup'
import { familyTreeDatabase, type SharedSnapshotRecord } from './family-database'

const SHARE_HASH_PREFIX = 'share='
const GUEST_TOKEN_KEY = 'family-tree-gofile-guest-token'
const USER_TOKEN_KEY = 'family-tree-gofile-token'

export interface ShareLinkPayload {
  v: 1
  id: string
  server: string
  name: string
  key: string
  code?: string
}

interface GofileUploadResponse {
  status: string
  data?: {
    id?: string
    name?: string
    servers?: string[]
    guestToken?: string
    downloadPage?: string
    parentFolderCode?: string
  }
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = ''
  for (const byte of bytes) binary += String.fromCharCode(byte)
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '')
}

function base64UrlToBytes(value: string): Uint8Array {
  const base64 = value.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(value.length / 4) * 4, '=')
  const binary = atob(base64)
  return Uint8Array.from(binary, char => char.charCodeAt(0))
}

async function encryptBytes(data: Uint8Array): Promise<{ encrypted: Blob; key: string }> {
  const key = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, true, ['encrypt', 'decrypt'])
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const ciphertext = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, data))
  const payload = new Uint8Array(1 + iv.length + ciphertext.length)
  payload[0] = 1
  payload.set(iv, 1)
  payload.set(ciphertext, 1 + iv.length)
  const rawKey = new Uint8Array(await crypto.subtle.exportKey('raw', key))
  return { encrypted: new Blob([payload], { type: 'application/octet-stream' }), key: bytesToBase64Url(rawKey) }
}

async function decryptBytes(data: Uint8Array, keyValue: string): Promise<Uint8Array> {
  if (data[0] !== 1) throw new Error('Unsupported encrypted share format')
  const iv = data.slice(1, 13)
  const ciphertext = data.slice(13)
  const key = await crypto.subtle.importKey('raw', base64UrlToBytes(keyValue), { name: 'AES-GCM' }, false, ['decrypt'])
  return new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, ciphertext))
}

function getStoredGuestToken(): string {
  return localStorage.getItem(GUEST_TOKEN_KEY) || ''
}

export function getShareTokens(): { guestToken: string; userToken: string } {
  return {
    guestToken: localStorage.getItem(GUEST_TOKEN_KEY) || '',
    userToken: localStorage.getItem(USER_TOKEN_KEY) || ''
  }
}

export function saveShareUserToken(token: string): void {
  const value = token.trim()
  if (value) localStorage.setItem(USER_TOKEN_KEY, value)
  else localStorage.removeItem(USER_TOKEN_KEY)
}

export function clearShareGuestToken(): void {
  localStorage.removeItem(GUEST_TOKEN_KEY)
}

function saveGuestToken(token: string): void {
  const value = token.trim()
  if (value) localStorage.setItem(GUEST_TOKEN_KEY, value)
}

async function uploadToGofile(file: Blob, fileName: string): Promise<{ id: string; server: string; name: string; code?: string }> {
  const tokens = getShareTokens()
  const token = tokens.userToken || tokens.guestToken

  const body = new FormData()
  body.append('file', file, fileName)
  if (token) body.append('token', token)

  const response = await fetch('https://upload.gofile.io/contents/uploadfile', {
    method: 'POST',
    body
  })

  let payload: GofileUploadResponse
  try {
    payload = await response.json() as GofileUploadResponse
  } catch {
    throw new Error('Gofile upload failed')
  }

  if (!response.ok || payload.status !== 'ok' || !payload.data?.id || !payload.data?.name) {
    throw new Error('Gofile upload failed')
  }

  if (!tokens.userToken && payload.data.guestToken) saveGuestToken(payload.data.guestToken)

  const server = payload.data.servers?.[0] || 'store1'
  return { id: payload.data.id, server, name: payload.data.name, code: payload.data.parentFolderCode }
}

function buildShareHash(payload: ShareLinkPayload): string {
  return `#${SHARE_HASH_PREFIX}${bytesToBase64Url(new TextEncoder().encode(JSON.stringify(payload)))}`
}

export function parseShareHash(hash: string): ShareLinkPayload | null {
  const raw = hash.startsWith('#') ? hash.slice(1) : hash
  if (!raw.startsWith(SHARE_HASH_PREFIX)) return null

  try {
    const parsed = JSON.parse(new TextDecoder().decode(base64UrlToBytes(raw.slice(SHARE_HASH_PREFIX.length)))) as Partial<ShareLinkPayload>
    if (parsed.v !== 1 || typeof parsed.id !== 'string' || typeof parsed.server !== 'string' || typeof parsed.name !== 'string' || typeof parsed.key !== 'string') return null
    if (!parsed.id || !parsed.server || !parsed.name || !parsed.key) return null
    return { v: 1, id: parsed.id, server: parsed.server, name: parsed.name, key: parsed.key, ...(typeof parsed.code === 'string' && parsed.code ? { code: parsed.code } : {}) }
  } catch {
    return null
  }
}

export async function createShareLink(treeId: string): Promise<string> {
  const zip = await exportShareSnapshot(treeId)
  const { encrypted, key } = await encryptBytes(new Uint8Array(await zip.arrayBuffer()))
  const uploaded = await uploadToGofile(encrypted, `family-tree-share-${treeId}.bin`)

  const payload: ShareLinkPayload = { v: 1, id: uploaded.id, server: uploaded.server, name: uploaded.name, key, code: uploaded.code }
  const url = new URL(window.location.href)
  url.search = ''
  url.hash = buildShareHash(payload)
  return url.toString()
}

async function downloadFromGofile(payload: ShareLinkPayload): Promise<Uint8Array> {
  const candidates = [
    `https://${payload.server}.gofile.io/download/web/${encodeURIComponent(payload.id)}/${encodeURIComponent(payload.name)}`,
    `https://${payload.server}.gofile.io/download/direct/${encodeURIComponent(payload.id)}/${encodeURIComponent(payload.name)}`
  ]

  let lastError: Error | undefined
  for (const url of candidates) {
    try {
      const response = await fetch(url)
      if (!response.ok) {
        lastError = new Error('Could not download shared tree')
        continue
      }
      const contentType = (response.headers.get('content-type') || '').toLowerCase()
      if (contentType.includes('text/html')) {
        lastError = new Error('Shared file is not directly downloadable')
        continue
      }
      return new Uint8Array(await response.arrayBuffer())
    } catch (error) {
      lastError = error instanceof Error ? error : new Error('Could not download shared tree')
    }
  }

  throw lastError || new Error('Could not download shared tree')
}

export async function loadSharedSnapshot(payload: ShareLinkPayload): Promise<SharedSnapshotRecord> {
  const existing = await familyTreeDatabase.sharedSnapshots.get(payload.id)
  if (existing) return existing

  const encrypted = await downloadFromGofile(payload)
  const decrypted = await decryptBytes(encrypted, payload.key)
  const { data } = await readShareSnapshot(new Blob([decrypted], { type: 'application/zip' }))

  const tree = data.trees[0]
  if (!tree) throw new Error('Shared snapshot is invalid')

  const snapshot: SharedSnapshotRecord = {
    id: payload.id,
    sourceFileId: payload.id,
    fileName: payload.name,
    importedAt: new Date().toISOString(),
    tree: {
      id: tree.id,
      name: tree.name,
      description: tree.description,
      createdAt: tree.createdAt,
      updatedAt: tree.updatedAt
    },
    people: data.people,
    relationships: data.relationships,
    events: data.events,
    sources: data.sources,
    media: data.media,
    customFields: data.customFields,
    relationshipInferenceSuppressions: data.relationshipInferenceSuppressions
  }

  await familyTreeDatabase.sharedSnapshots.put(snapshot)
  return snapshot
}

export async function importSharedSnapshot(payload: ShareLinkPayload): Promise<SharedSnapshotRecord> {
  return loadSharedSnapshot(payload)
}

export function shareLinkFromPayload(payload: ShareLinkPayload): string {
  const url = new URL(window.location.href)
  url.search = ''
  url.hash = buildShareHash(payload)
  return url.toString()
}
