import { exportShareSnapshot, readShareSnapshot } from './backup'
import { familyTreeDatabase, type SharedSnapshotRecord } from './family-database'

const SHARE_HASH_PREFIX = 'share='
const GUEST_TOKEN_KEY = 'family-tree-gofile-guest-token'
const USER_TOKEN_KEY = 'family-tree-gofile-token'
const GOFILE_API = 'https://api.gofile.io'
const GOFILE_UPLOAD = 'https://upload.gofile.io/contents/uploadfile'

// Gofile signs API content requests with a website token derived from this
// secret (see https://gofile.io/js/wt.obf.js). The secret rotates server-side:
// when downloads start failing with auth errors, update it from their script.
const WEBSITE_TOKEN_SALT = '12af056dacea0b'
const WEBSITE_TOKEN_BUCKET_SECONDS = 14400

export interface ShareLinkPayload {
  v: 1
  id: string
  server: string
  name: string
  key: string
  code?: string
}

interface GofileResponse<T> {
  status: string
  data?: T
}

interface GofileUploadData {
  id: string
  name: string
  servers?: string[]
  guestToken?: string
  parentFolderCode?: string
}

interface GofileContentData {
  id?: string
  type?: 'folder' | 'file'
  link?: string
  canAccess?: boolean
  children?: Record<string, { id: string; type: 'folder' | 'file'; link?: string }>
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
  if (token.trim()) localStorage.setItem(GUEST_TOKEN_KEY, token.trim())
}

async function readGofileResponse<T>(response: Response, failureMessage: string): Promise<T> {
  let payload: GofileResponse<T>
  try {
    payload = await response.json() as GofileResponse<T>
  } catch {
    throw new Error(failureMessage)
  }
  if (!response.ok || payload.status !== 'ok' || !payload.data) throw new Error(failureMessage)
  return payload.data
}

async function createGuestAccount(): Promise<string> {
  const data = await readGofileResponse<{ token?: string }>(
    await fetch(`${GOFILE_API}/accounts`, { method: 'POST' }),
    'Could not create a Gofile guest session'
  )
  if (!data.token) throw new Error('Could not create a Gofile guest session')
  return data.token
}

// Reuse one guest account per browser to avoid minting Gofile accounts on
// every share or download.
async function ensureGuestAccount(): Promise<string> {
  const saved = localStorage.getItem(GUEST_TOKEN_KEY)
  if (saved) return saved

  const token = await createGuestAccount()
  saveGuestToken(token)
  return token
}

// Gofile rejects API content requests without this token; it is derived from
// browser identity plus a time bucket, matching what gofile.io signs in wt.obf.js.
async function websiteToken(accountToken: string): Promise<string> {
  const bucket = Math.floor(Date.now() / 1000 / WEBSITE_TOKEN_BUCKET_SECONDS).toString()
  const source = `${navigator.userAgent}::${navigator.language}::${accountToken}::${bucket}::${WEBSITE_TOKEN_SALT}`
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(source))
  return [...new Uint8Array(digest)].map(byte => byte.toString(16).padStart(2, '0')).join('')
}

async function uploadToGofile(file: Blob, fileName: string): Promise<{ id: string; server: string; name: string; code?: string }> {
  const tokens = getShareTokens()
  const accountToken = tokens.userToken || await ensureGuestAccount()

  const body = new FormData()
  body.append('file', file, fileName)
  body.append('token', accountToken)

  const data = await readGofileResponse<GofileUploadData>(
    await fetch(GOFILE_UPLOAD, { method: 'POST', body }),
    'Gofile upload failed'
  )
  if (!data.id || !data.name) throw new Error('Gofile upload failed')

  if (!tokens.userToken && data.guestToken) saveGuestToken(data.guestToken)

  return {
    id: data.id,
    server: data.servers?.[0] || 'store1',
    name: data.name,
    code: data.parentFolderCode
  }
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

// Resolve the file's canonical download link through the contents API. Every
// content request needs the signed website token, so this mirrors what the
// gofile.io download page does. Recreates the guest session once when its
// token is rejected.
async function resolveGofileDownloadLink(payload: ShareLinkPayload, initialAccountToken: string): Promise<string> {
  let accountToken = initialAccountToken

  for (let attempt = 0; attempt < 2; attempt++) {
    const token = await websiteToken(accountToken)
    let body: GofileResponse<GofileContentData> | null = null
    try {
      body = await fetch(`${GOFILE_API}/contents/${encodeURIComponent(payload.id)}`, {
        headers: { Authorization: `Bearer ${accountToken}`, 'X-Website-Token': token, 'X-BL': navigator.language }
      }).then(response => response.json()) as GofileResponse<GofileContentData> | null
    } catch {
      throw new Error('Could not look up the shared file on Gofile')
    }

    if (body?.status === 'ok' && body.data) {
      const data = body.data
      if (data.canAccess === false) throw new Error('The shared file is no longer publicly accessible on Gofile')
      const file = data.type === 'file' ? data : Object.values(data.children || {}).find(item => item.type === 'file')
      if (!file?.link) throw new Error('The shared file has no download link on Gofile')
      return file.link
    }

    const invalidSession = body?.status === 'error-token' || body?.status === 'error-wrongToken' || body?.status === 'error-accountId'
    if (attempt === 0 && invalidSession) {
      clearShareGuestToken()
      accountToken = await ensureGuestAccount()
      continue
    }
    if (body?.status === 'error-notFound') throw new Error('The shared file is gone or has expired on Gofile')
    throw new Error('Could not look up the shared file on Gofile')
  }

  throw new Error('Could not look up the shared file on Gofile')
}

async function readBytes(response: Response): Promise<Uint8Array> {
  const contentType = (response.headers.get('content-type') || '').toLowerCase()
  if (contentType.includes('text/html')) throw new Error('The shared file could not be downloaded directly')
  return new Uint8Array(await response.arrayBuffer())
}

async function downloadFromGofile(payload: ShareLinkPayload): Promise<Uint8Array> {
  const accountToken = await ensureGuestAccount()
  const headers = { Authorization: `Bearer ${accountToken}` }
  const url = `https://${payload.server}.gofile.io/download/web/${encodeURIComponent(payload.id)}/${encodeURIComponent(payload.name)}`

  // The file server authenticates with the account token. redirect:'manual'
  // turns its unauthorized redirect into an opaque marker instead of failing
  // CORS on the HTML download page.
  let direct: Response
  try {
    direct = await fetch(url, { headers, redirect: 'manual' })
  } catch {
    direct = null as unknown as Response
  }

  if (direct && direct.type !== 'opaqueredirect' && direct.ok) return readBytes(direct)

  // Header auth was not accepted: resolve the real link through the contents API.
  const link = await resolveGofileDownloadLink(payload, accountToken)
  return readBytes(await fetch(link, { headers }))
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
