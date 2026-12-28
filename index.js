/**
 * Tiiny Pocket management tools and web-UI backend.
 *
 * Talks to the device's local HTTP management API (the same API the `tiiny`
 * CLI uses). The device multiplexes service APIs by HTTP Host header:
 * openai.api.tiiny, anthropic.api.tiiny, ollama.api.tiiny, auth.api.tiiny,
 * wifi.api.tiiny, hardware-upgrade.api.tiiny, and so on.
 *
 * @module dsh-tiiny
 */

import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { createHash, randomUUID } from 'node:crypto'
import { homedir, tmpdir } from 'node:os'
import { basename, dirname, extname, join, relative, resolve, sep } from 'node:path'
import { execFile, execFileSync, spawn } from 'node:child_process'
import { promisify } from 'node:util'
import { request as httpRequest } from 'node:http'

const execFileAsync = promisify(execFile)

/** Cordis plugin name. */
export const name = 'tiiny'
/** Services used by the tool registry and provider credential bridge. */
export const inject = ['tools', 'credentials']

const TIINY_CONFIG = join(homedir(), '.local', 'tiiny', 'config.json')
// ---------------------------------------------------------------------------
// Asset store: every file a tool produces, named and remembered
// ---------------------------------------------------------------------------
//
// Generation used to drop `tiiny-image-2026-12-26T21-04-11-330Z.png` into whatever
// directory the agent was in, with nothing to say where it came from, nothing to
// dedupe it against the next run, and no record of whether it was any good.
//
// Each workspace now keeps `.tiiny-assets/`:
//   blobs/<sha256>.<ext>   the bytes, content-addressed, so a re-run costs one file
//   <sha256>.json          provenance: kind, model, prompt, parameters, decisions
//
// Default file names are semantic (`brass-desk-lamp-3f9a2c.png`): a prompt slug
// plus a short hash of the inputs, so re-running the same prompt overwrites its
// own file instead of adding another. Assets are copied into the workspace on
// creation (the default), and the record is what makes "reject this and remember
// why" or "pull that lamp into the other project" possible later.

const ASSET_DIR = '.tiiny-assets'

function assetRoot(cwd) {
  return join(cwd, ASSET_DIR)
}

/** A readable, stable file stem: prompt slug plus a short hash of the inputs. */
function artifactStem({ prompt = '', model = null, params = {} }) {
  const slug = String(prompt)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .split('-')
    .slice(0, 8)
    .join('-')
    .slice(0, 48)
  const fingerprint = createHash('sha256')
    .update(JSON.stringify({ model, prompt, params }))
    .digest('hex')
    .slice(0, 6)
  return slug ? `${slug}-${fingerprint}` : `tiiny-${fingerprint}`
}

/** Extension for a media type, used when a tool did not choose a name. */
function extensionForMediaType(mediaType, fallback = '.bin') {
  const map = {
    'image/png': '.png', 'image/jpeg': '.jpg', 'image/webp': '.webp', 'image/gif': '.gif',
    'video/mp4': '.mp4', 'video/webm': '.webm', 'audio/wav': '.wav', 'audio/mpeg': '.mp3',
    'audio/flac': '.flac', 'audio/ogg': '.ogg', 'model/gltf-binary': '.glb', 'image/svg+xml': '.svg',
  }
  return map[String(mediaType ?? '').split(';')[0]] ?? fallback
}

/**
 * Record a produced file as an asset: copy the bytes into the content-addressed
 * blob store and write its provenance. Returns the asset id (its sha256) and
 * whether those exact bytes were already known here.
 */
function recordAsset(cwd, { path, kind, model = null, prompt = null, params = null, mediaType = null, status = 'approved' }) {
  try {
    if (!cwd || !path || !existsSync(path)) return null
    const bytes = readFileSync(path)
    const sha = createHash('sha256').update(bytes).digest('hex')
    const root = assetRoot(cwd)
    const extension = extname(path) || extensionForMediaType(mediaType)
    const blobPath = join(root, 'blobs', `${sha}${extension}`)
    const metaPath = join(root, `${sha}.json`)
    mkdirSync(dirname(blobPath), { recursive: true })
    const duplicate = existsSync(blobPath)
    if (!duplicate) writeFileSync(blobPath, bytes)
    const previous = duplicate && existsSync(metaPath) ? safeJson(metaPath) : null
    const record = {
      id: sha,
      kind: kind ?? previous?.kind ?? 'file',
      name: basename(path),
      workspacePath: relative(cwd, path),
      bytes: bytes.length,
      mediaType: mediaType ?? previous?.mediaType ?? null,
      model: model ?? previous?.model ?? null,
      prompt: prompt ?? previous?.prompt ?? null,
      params: params ?? previous?.params ?? null,
      status: previous?.status ?? status,
      reason: previous?.reason ?? null,
      decidedBy: previous?.decidedBy ?? null,
      createdAt: previous?.createdAt ?? new Date().toISOString(),
      uses: [...(previous?.uses ?? []), { path: relative(cwd, path), at: new Date().toISOString(), prompt }].slice(-20),
    }
    writeFileSync(metaPath, JSON.stringify(record, null, 2))
    return { id: sha, duplicate, blobPath, name: basename(path), record }
  } catch {
    // Asset bookkeeping must never fail the tool call that produced the file.
    return null
  }
}

function safeJson(path) {
  try { return JSON.parse(readFileSync(path, 'utf8')) } catch { return null }
}

/** Every recorded asset in this workspace, newest first. */
function listAssets(cwd, { kind = null, status = null } = {}) {
  const root = assetRoot(cwd)
  let names = []
  try { names = readdirSync(root).filter((name) => name.endsWith('.json')) } catch { return [] }
  const records = []
  for (const name of names) {
    const record = safeJson(join(root, name))
    if (!record?.id) continue
    if (kind && record.kind !== kind) continue
    if (status && record.status !== status) continue
    records.push(record)
  }
  return records.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))
}

/** Find one asset by id, or by a unique prefix / file name. */
function findAsset(cwd, query) {
  const wanted = String(query ?? '').trim().toLowerCase()
  if (!wanted) return null
  const all = listAssets(cwd)
  return all.find((record) => record.id.startsWith(wanted))
    ?? all.find((record) => String(record.name).toLowerCase() === wanted)
    ?? all.find((record) => String(record.name).toLowerCase().includes(wanted))
    ?? null
}

const ADOPTABLE = { '.png': 'image', '.jpg': 'image', '.jpeg': 'image', '.webp': 'image', '.gif': 'image', '.svg': 'svg', '.mp4': 'video', '.webm': 'video', '.mov': 'video', '.wav': 'music', '.mp3': 'music', '.flac': 'music', '.glb': '3d', '.stl': '3d' }

/**
 * Index media that was produced before the store existed.
 *
 * Files made by an older version have no provenance, but they can still be
 * listed, rejected and pruned. Adoption records them **without copying bytes**: a
 * linked record points at the file where it already lives, so adopting a workspace
 * of a thousand renders does not double its disk use.
 */
function adoptAssets(cwd, { dryRun = true, limit = 500, kind = null } = {}) {
  const known = new Set(listAssets(cwd).map((record) => record.workspacePath))
  const found = []
  const walk = (dir, depth) => {
    if (depth > 4) return
    let names = []
    try { names = readdirSync(dir, { withFileTypes: true }) } catch { return }
    for (const entry of names) {
      if (found.length >= limit) return
      if (entry.name.startsWith('.') || entry.name === 'node_modules' || entry.name === 'docs') continue
      const full = join(dir, entry.name)
      if (entry.isDirectory()) { walk(full, depth + 1); continue }
      const extension = extname(entry.name).toLowerCase()
      const inferred = ADOPTABLE[extension]
      if (!inferred || (kind && inferred !== kind)) continue
      const path = relative(cwd, full)
      if (known.has(path)) continue
      found.push({ path: full, relativePath: path, kind: inferred })
    }
  }
  walk(cwd, 0)

  if (dryRun) {
    const bytes = found.reduce((sum, item) => { try { return sum + readFileSync(item.path).length } catch { return sum } }, 0)
    return { dryRun: true, candidates: found.length, bytes, sample: found.slice(0, 12).map((item) => item.relativePath) }
  }

  const root = assetRoot(cwd)
  mkdirSync(root, { recursive: true })
  let adopted = 0
  let duplicates = 0
  let bytes = 0
  for (const item of found) {
    try {
      const data = readFileSync(item.path)
      const sha = createHash('sha256').update(data).digest('hex')
      const metaPath = join(root, `${sha}.json`)
      if (existsSync(metaPath)) { duplicates += 1; continue }
      const record = {
        id: sha,
        kind: item.kind,
        name: basename(item.path),
        workspacePath: item.relativePath,
        bytes: data.length,
        mediaType: null,
        model: null,
        prompt: null,
        params: null,
        status: 'approved',
        reason: null,
        decidedBy: 'adopt',
        decidedAt: new Date().toISOString(),
        createdAt: new Date().toISOString(),
        linked: true,
        uses: [{ path: item.relativePath, at: new Date().toISOString(), prompt: null }],
      }
      writeFileSync(metaPath, JSON.stringify(record, null, 2))
      adopted += 1
      bytes += data.length
    } catch { /* an unreadable file is skipped, not fatal */ }
  }
  return { dryRun: false, adopted, duplicates, bytes, candidates: found.length }
}

/** Approve or reject an asset, keeping the reason — that is the useful part. */
function decideAsset(cwd, id, { status, reason = null, by = 'tool' }) {
  const record = findAsset(cwd, id)
  if (!record) return null
  const metaPath = join(assetRoot(cwd), `${record.id}.json`)
  const next = { ...record, status, reason, decidedBy: by, decidedAt: new Date().toISOString() }
  writeFileSync(metaPath, JSON.stringify(next, null, 2))
  return next
}

/** Copy an asset's bytes to a path inside the workspace, returning the target. */
function materialiseAsset(cwd, record, target) {
  const source = join(assetRoot(cwd), 'blobs', `${record.id}${extname(record.name) || extensionForMediaType(record.mediaType)}`)
  if (!existsSync(source)) throw new Error(`Asset ${record.id.slice(0, 8)} has no blob on disk; it may have been pruned.`)
  const absolute = resolve(cwd, String(target))
  mkdirSync(dirname(absolute), { recursive: true })
  copyFileSync(source, absolute)
  return absolute
}

// ---------------------------------------------------------------------------
// Device leases: who is using the Tiiny right now
// ---------------------------------------------------------------------------
//
// The device is shared. It reports running models and `active_request_count`,
// which proves *someone* is computing, but it has no idea which session asked.
// Several DSH workspaces drive one NPU, so an agent that only looks at
// `npu_available` will happily evict a model another project is mid-render on —
// which is exactly what happened before this existed.
//
// Leases are advisory attribution: one file per session under a shared
// directory, refreshed as a heartbeat and expiring on its own, so a crashed
// session cannot hold the device hostage. They bind only agents using this
// plugin; `active_request_count` stays the ground truth for everyone else.

const LEASES_DIR = process.env.TIINY_LEASES_DIR ?? join(homedir(), '.dsh', 'storages', 'tiiny-device', 'leases')
const LEASE_TTL_MS = 10 * 60 * 1000
// NPU headroom kept free while a conversation is running (percent).
const VIDEO_CONVERSATION_MARGIN = 12

function leaseDir() {
  const dir = LEASES_DIR
  try { mkdirSync(dir, { recursive: true }) } catch { /* read-only profile: leases degrade to nothing */ }
  return dir
}

/** A filesystem-safe name for a session, so each session owns exactly one file. */
function leaseKey(session) {
  return String(session ?? 'unknown').replace(/[^A-Za-z0-9._-]/g, '_').slice(0, 120) || 'unknown'
}

function leasePath(session) {
  return join(leaseDir(), `${leaseKey(session)}.json`)
}

/** Every lease on disk, including expired ones (the caller decides). */
function readLeaseRecords() {
  const dir = leaseDir()
  let names = []
  try { names = readdirSync(dir).filter((n) => n.endsWith('.json')) } catch { return [] }
  const out = []
  for (const name of names) {
    try {
      const record = JSON.parse(readFileSync(join(dir, name), 'utf8'))
      if (record && typeof record.session === 'string') out.push(record)
    } catch { /* a half-written or foreign file is not a lease */ }
  }
  return out
}

/** Leases that have not expired yet. */
function liveLeases(now = Date.now()) {
  return readLeaseRecords()
    .filter((record) => Array.isArray(record.holds))
    .map((record) => ({ ...record, holds: record.holds.filter((hold) => (hold.expiresAt ?? 0) > now) }))
    .filter((record) => record.holds.length > 0)
}

/**
 * Record that this session holds `models`, refreshing the heartbeat on any it
 * already held. Written atomically: a reader never sees a torn file.
 */
function claimModels({ session, workspace = null, models = [], intent = null, now = Date.now() }) {
  try {
    return claimModelsUnsafe({ session, workspace, models, intent, now })
  } catch {
    // Advisory attribution only: an unwritable lease directory (a sandbox, a
    // read-only profile) must not turn a working tool call into a failure.
    return null
  }
}

function claimModelsUnsafe({ session, workspace = null, models = [], intent = null, now = Date.now() }) {
  if (!session || models.length === 0) return null
  const path = leasePath(session)
  let record = { session, workspace, holds: [] }
  try {
    const existing = JSON.parse(readFileSync(path, 'utf8'))
    if (existing && existing.session === session) record = { ...existing, holds: Array.isArray(existing.holds) ? existing.holds : [] }
  } catch { /* first claim for this session */ }
  record.workspace = workspace ?? record.workspace ?? null
  record.updatedAt = now
  for (const model of models) {
    const held = record.holds.find((hold) => hold.model === model)
    const entry = { model, intent: intent ?? held?.intent ?? null, since: held?.since ?? now, heartbeatAt: now, expiresAt: now + LEASE_TTL_MS }
    if (held) Object.assign(held, entry)
    else record.holds.push(entry)
  }
  const tmp = `${path}.${process.pid}.tmp`
  writeFileSync(tmp, JSON.stringify(record, null, 2))
  renameSync(tmp, path)
  return record
}

/** Drop one model, or every model, from this session's lease. */
function releaseModels({ session, models = null }) {
  try { releaseModelsUnsafe({ session, models }) } catch { /* advisory */ }
}

function releaseModelsUnsafe({ session, models = null }) {
  if (!session) return
  const path = leasePath(session)
  let record
  try { record = JSON.parse(readFileSync(path, 'utf8')) } catch { return }
  if (!record || record.session !== session) return
  if (models === null) { rmSync(path, { force: true }); return }
  record.holds = (record.holds ?? []).filter((hold) => !models.includes(hold.model))
  if (record.holds.length === 0) rmSync(path, { force: true })
  else {
    const tmp = `${path}.${process.pid}.tmp`
    writeFileSync(tmp, JSON.stringify(record, null, 2))
    renameSync(tmp, path)
  }
}

/** Live leases held by sessions other than `session`. */
function foreignLeases(session, now = Date.now()) {
  return liveLeases(now).filter((record) => record.session !== session)
}

/** Describe the other sessions holding the device, for an error or a status line. */
function describeHolders(records, now = Date.now()) {
  return records.map((record) => {
    const held = record.holds.map((hold) => {
      const age = Math.max(0, Math.round((now - (hold.heartbeatAt ?? hold.since ?? now)) / 1000))
      return `${hold.model.split('/').pop()}${hold.intent ? ` (${hold.intent})` : ''} ${age < 60 ? `${age}s` : `${Math.round(age / 60)}m`} ago`
    })
    return `${record.workspace ?? record.session}: ${held.join(', ')}`
  })
}

const TIINY_BIN = join(homedir(), '.local', 'tiiny', 'bin', 'tiiny')
/** This package's version, reported by /summary so a stale tab can notice it. */
const PLUGIN_VERSION = (() => {
  try {
    return JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')).version ?? null
  } catch {
    return null
  }
})()
const DSH_ENV = join(homedir(), '.config', 'tiiny', 'dsh.env')

/** Service hostnames the device routes by HTTP Host header. */
const SERVICES = [
  { host: 'openai.api.tiiny', note: 'OpenAI-compatible models (/v1)' },
  { host: 'anthropic.api.tiiny', note: 'Anthropic-compatible API' },
  { host: 'ollama.api.tiiny', note: 'Ollama-compatible API' },
  { host: 'auth.api.tiiny', note: 'Account sign-in and device unlock' },
  { host: 'wifi.api.tiiny', note: 'Wi-Fi state and network addresses' },
  { host: 'agents.api.tiiny', note: 'Agent/media services (/health)' },
  { host: 'hardware-upgrade.api.tiiny', note: 'Firmware update checks' },
  { host: 'addressconnector.api.tiiny', note: 'Connector services (/health)' },
  { host: 'servicep8800.api.tiiny', note: 'Service port 8800' },
  { host: 'kb.tiiny.local', note: 'Knowledge-base mDNS name' },
]

function readTiinyConfig() {
  try {
    return JSON.parse(readFileSync(TIINY_CONFIG, 'utf8'))
  } catch {
    return {}
  }
}

function readProviderKey() {
  try {
    const text = readFileSync(DSH_ENV, 'utf8')
    const match = text.match(/TIINY_API_KEY\s*=\s*['"]?([^'"\s]+)/)
    return match?.[1]
  } catch {
    return undefined
  }
}

/** Credential reference the DSH Tiiny provider route reads. */
const PROVIDER_CREDENTIAL_REF = 'TIINY_API_KEY'

async function describeProviderCredential(ctx) {
  try {
    return await ctx.credentials.describe(PROVIDER_CREDENTIAL_REF)
  } catch (error) {
    return { configured: false, writable: false, error: String(error?.message ?? error) }
  }
}

async function syncProviderCredential(ctx, config) {
  const { authKey } = resolveConnection(config)
  if (!authKey) throw new Error('The device has no auth key to use as a provider credential.')
  await ctx.credentials.set(PROVIDER_CREDENTIAL_REF, authKey)
  return await describeProviderCredential(ctx)
}

function resolveAddress(config = {}) {
  const file = readTiinyConfig()
  const address = config.deviceAddress || process.env.TIINY_DEVICE_ADDRESS || file.deviceAddress
  if (!address) {
    throw new Error('No Tiiny device address. Set config.deviceAddress, TIINY_DEVICE_ADDRESS, or run `tiiny connect <ip>`.')
  }
  return address
}

function resolveConnection(config = {}) {
  const file = readTiinyConfig()
  const address = resolveAddress(config)
  const authKey = config.authKey || process.env.TIINY_AUTH_KEY || file?.account?.authKey
  const port = Number(config.devicePort ?? file?.devicePort ?? 80)
  return { address, authKey, port, timeoutMs: config.timeoutMs ?? 15000 }
}

/** Minimal JSON HTTP call that can set a custom Host header (fetch cannot). */
function httpJson(address, path, { method = 'GET', headers = {}, body, timeoutMs = 15000, signal, port = 80, raw = false } = {}) {
  return new Promise((resolve, reject) => {
    const payload = body === undefined ? undefined
      : (typeof body === 'string' ? body : Buffer.isBuffer(body) ? body : JSON.stringify(body))
    const req = httpRequest({
      host: address,
      port,
      path,
      method,
      headers: {
        ...(payload === undefined ? {} : { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(payload) }),
        // Long jobs reuse nothing: a keep-alive socket the device has since closed
        // shows up as ETIMEDOUT minutes in, which is what a music generation hit.
        ...(timeoutMs > 120000 ? { Connection: 'close' } : {}),
        ...headers,
      },
      timeout: timeoutMs,
    }, (res) => {
      if (raw) {
        const chunks = []
        res.on('data', (chunk) => { chunks.push(chunk) })
        // Keep the response headers: speech responses carry X-Audio-Format and
        // X-Sample-Rate, which name the format better than sniffing bytes can.
        res.on('end', () => resolve({ status: res.statusCode ?? 0, body: Buffer.concat(chunks), text: '', headers: res.headers }))
        res.on('error', reject)
      } else {
        let text = ''
        res.setEncoding('utf8')
        res.on('data', (chunk) => { text += chunk })
        res.on('end', () => {
          let parsed = text
          try { parsed = JSON.parse(text) } catch { /* keep text */ }
          resolve({ status: res.statusCode ?? 0, body: parsed, text })
        })
      }
    })
    req.on('timeout', () => req.destroy(new Error(`timed out after ${timeoutMs}ms`)))
    req.on('error', reject)
    if (signal) {
      const onAbort = () => req.destroy(new Error('aborted'))
      if (signal.aborted) onAbort()
      else {
        signal.addEventListener('abort', onAbort, { once: true })
        req.on('close', () => signal.removeEventListener('abort', onAbort))
      }
    }
    if (payload !== undefined) req.write(payload)
    req.end()
  })
}

async function call(config, path, { method = 'GET', body, host, auth = true, timeoutMs, signal, headers: extraHeaders, port, raw, withResponse = false } = {}) {
  const connection = resolveConnection(config)
  const { address, authKey } = connection
  const headers = { ...(extraHeaders ?? {}) }
  if (host) headers.Host = host
  if (auth && authKey) headers.Authorization = `Bearer ${authKey}`
  let response
  try {
    response = await httpJson(address, path, { method, headers, body, timeoutMs: timeoutMs ?? connection.timeoutMs, signal, port: port ?? connection.port, raw })
  } catch (error) {
    throw new Error(`Cannot reach Tiiny at ${address}: ${error?.message ?? error}`)
  }
  const describeBody = () => {
    const text = Buffer.isBuffer(response.body) ? response.body.toString('utf8') : typeof response.body === 'string' ? response.body : JSON.stringify(response.body)
    return String(text).slice(0, 300)
  }
  if (response.status < 200 || response.status >= 300) {
    throw new Error(`Tiiny ${method} ${host ? `[${host}] ` : ''}${path} failed (${response.status}): ${describeBody()}`)
  }
  if (withResponse) return { body: response.body, headers: response.headers ?? {}, status: response.status }
  if (Buffer.isBuffer(response.body) && /^\s*application\/json/i.test(response.headers?.['content-type'] ?? '')) {
    // A JSON body on a binary endpoint is the device reporting an error with 200.
    let parsed
    try { parsed = JSON.parse(response.body.toString('utf8')) } catch { parsed = null }
    if (parsed && typeof parsed === 'object') return parsed
  }
  return response.body
}

function api(config, path, options = {}) {
  return call(config, path, options)
}

function vhost(config, host, path, options = {}) {
  return call(config, path, { ...options, host })
}

async function runTiiny(args, timeoutMs = 30000) {
  try {
    const { stdout, stderr } = await execFileAsync(TIINY_BIN, args, { timeout: timeoutMs })
    return `${stdout}${stderr}`.trim()
  } catch (error) {
    const detail = `${error?.stdout ?? ''}${error?.stderr ?? ''}`.trim() || error?.message || String(error)
    throw new Error(`tiiny ${args.join(' ')} failed: ${detail}`)
  }
}

async function settle(promise) {
  try {
    return { ok: true, value: await promise }
  } catch (error) {
    return { ok: false, error: String(error?.message ?? error) }
  }
}

function parseScan(text) {
  const rows = []
  for (const line of text.split('\n')) {
    if (!line.startsWith('|')) continue
    const cells = line.split('|').map((cell) => cell.trim())
    // | # | Name | Device ID | Connection | IP Address | Status |
    if (cells.length < 7 || cells[1] === '#' || !/^\d+$/.test(cells[1] ?? '')) continue
    rows.push({
      name: cells[2],
      id: cells[3],
      connection: cells[4],
      ips: (cells[5] ?? '').split(',').map((ip) => ip.trim()).filter(Boolean),
      status: cells[6],
    })
  }
  return rows
}

let scanCache = { at: 0, value: null }

async function scanDevices() {
  if (scanCache.value && Date.now() - scanCache.at < 15000) return scanCache.value
  const text = await runTiiny(['scan'], 20000)
  const devices = parseScan(text)
  const value = devices[0] ?? null
  scanCache = { at: Date.now(), value }
  return value
}

function parseAuthInfo(text) {
  if (!text) return null
  const username = text.match(/Username:\s*(.+)/)?.[1]?.trim()
  const email = text.match(/Email:\s*(.+)/)?.[1]?.trim()
  return username || email ? { username: username ?? null, email: email ?? null } : null
}

function parseCredential(text) {
  if (!text) return null
  return text.match(/API Credentials:\s*(\S+)/)?.[1] ?? null
}

async function attemptUnlock(config, authKey) {
  return await settle(vhost(config, 'auth.api.tiiny', '/api/v1/account/unlock_with_auth_key', {
    method: 'POST',
    body: { auth_key: authKey },
  }))
}

let identityCache = { at: 0, value: null }

async function readIdentity() {
  if (identityCache.value && Date.now() - identityCache.at < 60000) return identityCache.value
  const [account, credential] = await Promise.all([
    settle(runTiiny(['auth', 'info'])),
    settle(runTiiny(['auth', 'key'])),
  ])
  const value = {
    account: account.ok ? parseAuthInfo(account.value) : null,
    credential: credential.ok ? parseCredential(credential.value) : null,
  }
  identityCache = { at: Date.now(), value }
  return value
}

function authState(authKey, unlock) {
  if (!authKey) return { state: 'missing', message: 'No device credential configured.' }
  if (unlock.ok) {
    const dataState = unlock.value?.data_state
    if (dataState === 'unlocked') return { state: 'unlocked', message: 'Device unlocked.' }
    return { state: 'locked', message: `Device state: ${dataState ?? 'unknown'}.` }
  }
  const error = unlock.error ?? ''
  if (/requires_password|main_password_wrong|auth_failed|forbidden|\b403\b/.test(error)) {
    return { state: 'locked', message: 'Device is locked. Sign in or unlock with the main password.' }
  }
  return { state: 'unreachable', message: unlock.error ?? 'Device unreachable.' }
}

async function checkMainPassword(config, mainPassword) {
  if (!mainPassword) return { ok: true }
  return await settle(vhost(config, 'auth.api.tiiny', '/api/v1/account/check_main_password', {
    method: 'POST',
    body: { password: mainPassword, main_password: mainPassword },
  }))
}

function buildEndpoints(config, scan, wifi) {
  const address = resolveAddress(config)
  const endpoints = []
  const seen = new Set()
  const add = (value, label, kind) => {
    if (!value || seen.has(value)) return
    seen.add(value)
    endpoints.push({ address: value, label, kind })
  }
  add(address, 'USB-C', 'usb')
  if (wifi?.ipv4_address) add(wifi.ipv4_address, 'Wi-Fi', 'wifi')
  for (const ip of wifi?.ipv6_addresses ?? []) add(ip, 'Wi-Fi IPv6', 'ipv6')
  for (const ip of scan?.ips ?? []) add(ip, 'Discovered', 'other')
  return endpoints
}

async function buildSummary(ctx, config) {
  const { authKey, address } = resolveConnection(config)
  const [npu, running, hardware, models, wifi, upgrade, unlock] = await Promise.all([
    settle(api(config, '/api/v1/models/npu/status')),
    settle(api(config, '/api/v1/models/running')),
    settle(api(config, '/api/v1/npu/status')),
    settle(api(config, '/api/v1/models/')),
    settle(vhost(config, 'wifi.api.tiiny', '/api/v1/sys/wifi/connection_status')),
    settle(vhost(config, 'hardware-upgrade.api.tiiny', '/api/upgrade/status')),
    authKey ? attemptUnlock(config, authKey) : Promise.resolve({ ok: false, error: 'missing auth key' }),
  ])
  const auth = authState(authKey, unlock)
  const [scan, identity] = await Promise.all([
    settle(scanDevices()),
    auth.state === 'unlocked' ? settle(readIdentity()) : Promise.resolve({ ok: false }),
  ])
  const wifiValue = wifi.ok ? wifi.value : null
  return {
    plugin: { version: PLUGIN_VERSION },
    device: {
      name: scan.ok ? scan.value?.name ?? null : null,
      id: scan.ok ? scan.value?.id ?? null : null,
      connection: scan.ok ? scan.value?.connection ?? null : null,
      status: scan.ok ? scan.value?.status ?? null : null,
      version: upgrade.ok ? upgrade.value?.data?.current_version ?? null : null,
      loadedModel: npu.ok ? npu.value?.models?.[0]?.model_id ?? null : null,
    },
    auth: {
      ...auth,
      account: identity.ok ? identity.value.account : null,
      credential: identity.ok ? identity.value.credential : null,
      deviceKey: authKey ?? null,
      providerKey: readProviderKey() ?? null,
      mainPasswordExists: unlock.ok ? (unlock.value?.main_password_exists ?? null) : null,
      requiresPassword: !unlock.ok && /requires_password/.test(unlock.error ?? ''),
    },
    status: {
      npu: npu.ok ? npu.value : null,
      running: running.ok ? running.value : null,
      hardware: hardware.ok ? hardware.value : null,
    },
    models: models.ok ? models.value?.data ?? [] : [],
    wifi: wifiValue,
    upgrade: upgrade.ok ? upgrade.value?.data ?? null : null,
    endpoints: buildEndpoints(config, scan.ok ? scan.value : null, wifiValue),
    services: SERVICES,
    provider: {
      id: 'tiiny',
      displayName: 'Tiiny Pocket',
      baseURL: `http://${address}/v1`,
      model: npu.ok ? npu.value?.models?.[0]?.model_id ?? null : null,
      credentialRef: PROVIDER_CREDENTIAL_REF,
      credential: await describeProviderCredential(ctx),
    },
  }
}

function persistAuthKey(authKey) {
  const file = readTiinyConfig()
  file.account = { ...(file.account ?? {}), authKey }
  writeFileSync(TIINY_CONFIG, `${JSON.stringify(file, null, 2)}\n`, { mode: 0o600 })
  identityCache = { at: 0, value: null }
}

function extractAuthKey(data) {
  const nested = data?.data ?? {}
  return data?.auth_key ?? data?.authKey ?? data?.auth_token ?? data?.token
    ?? nested.auth_key ?? nested.authKey ?? nested.auth_token ?? nested.token
    ?? null
}

async function login(config, { username, password, mainPassword } = {}) {
  if (!username || !password) throw new Error('Username and password are required.')
  const address = resolveAddress(config)
  let response
  try {
    response = await httpJson(address, '/api/v1/account/auth', {
      method: 'POST',
      headers: { Host: 'auth.api.tiiny' },
      body: { username, user_name: username, password },
      timeoutMs: config.timeoutMs ?? 15000,
    })
  } catch (error) {
    throw new Error(`Cannot reach Tiiny at ${address}: ${error?.message ?? error}`)
  }
  const data = response.body ?? {}
  if (response.status === 403 && data.error === 'password_wrong') throw new Error('Wrong username or password.')
  if (response.status >= 400) throw new Error(`Sign-in failed (${response.status}): ${JSON.stringify(data)}`)

  const nested = data.data ?? {}
  const mainPasswordExists = data.main_password_exists ?? nested.main_password_exists ?? null
  let authKey = extractAuthKey(data)
  if (authKey && !mainPassword) persistAuthKey(authKey)
  if (!authKey) {
    if (data.need_password === true || mainPasswordExists === true) {
      if (!mainPassword) return { needPassword: true, mainPasswordExists }
      const checked = await checkMainPassword(config, mainPassword)
      if (!checked.ok) throw new Error('Wrong main password.')
      authKey = extractAuthKey(checked.value)
      if (!authKey) return { needPassword: true, mainPasswordExists, awaitingUnlock: true }
    } else {
      throw new Error(`Sign-in response had no credential: ${JSON.stringify(data)}`)
    }
  }

  if (mainPassword) {
    const checked = await checkMainPassword(config, mainPassword)
    if (!checked.ok) throw new Error('Wrong main password.')
  }
  const unlock = await attemptUnlock(config, authKey)
  if (!unlock.ok) {
    const requiresPassword = /requires_password/.test(unlock.error ?? '')
    if (requiresPassword) {
      return { needPassword: true, mainPasswordExists, signedIn: true }
    }
    throw new Error(unlock.error ?? 'Sign-in succeeded but the device did not unlock.')
  }
  persistAuthKey(authKey)
  return {
    ok: true,
    state: unlock.value?.data_state ?? 'unlocked',
    mainPasswordExists,
    user: unlock.value?.user_info ?? null,
  }
}

async function unlock(config, { mainPassword } = {}) {
  const { authKey } = resolveConnection(config)
  if (!authKey) throw new Error('No device credential is configured. Sign in with your Tiiny account first.')
  if (!mainPassword) throw new Error('The main password is required to unlock the device.')
  const checked = await checkMainPassword(config, mainPassword)
  if (!checked.ok) throw new Error('Wrong main password.')
  const result = await attemptUnlock(config, authKey)
  if (!result.ok) throw new Error(result.error ?? 'Device did not unlock.')
  return {
    ok: true,
    state: result.value?.data_state ?? 'unlocked',
    user: result.value?.user_info ?? null,
  }
}

// ---------------------------------------------------------------------------
// Model loading for conversation model switches
// ---------------------------------------------------------------------------

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

/** Running/pending instances plus the device's NPU budget, in one read. */
async function deviceModelState(config) {
  const [running, npu] = await Promise.all([
    api(config, '/api/v1/models/running'),
    settle(api(config, '/api/v1/models/npu/status')),
  ])
  const instances = [
    ...(running?.instances?.running ?? []),
    ...(running?.instances?.pending ?? []),
  ]
  return {
    runningIds: running?.running ?? [],
    pendingIds: running?.pending ?? [],
    instances,
    npu: npu.ok ? npu.value : null,
  }
}

function instanceOf(state, model) {
  return state.instances.find((i) => i.model_id === model || i.fullname === model) ?? null
}

/** Loaded models a user may unload to make room, richest metadata first. */
function unloadCandidates(state, installed, exclude) {
  return state.instances
    .filter((i) => i.status === 'running' && i.model_id !== exclude)
    .map((i) => {
      const meta = installed.find((m) => m.model_id === i.model_id) ?? {}
      return {
        model_id: i.model_id,
        display_name: i.display_name ?? meta.display_name ?? i.model_id,
        type: i.type ?? meta.type ?? null,
        npu_usage: i.npu_usage ?? meta.npu_usage ?? null,
        active_request_count: i.active_request_count ?? 0,
        capabilities: i.capabilities ?? meta.capabilities ?? [],
      }
    })
}

/** Poll until the model reports running, fails, or the wait runs out. */
async function waitForModelRunning(config, model, timeoutMs = 120000) {
  const deadline = Date.now() + timeoutMs
  const appearedBy = Date.now() + 20000
  let state = await deviceModelState(config)
  while (Date.now() < deadline) {
    const instance = instanceOf(state, model)
    if (instance?.status === 'running' && (instance.progress == null || instance.progress >= 100)) {
      return { ok: true, state, instance }
    }
    if (instance && /fail|error|cancel/i.test(String(instance.status ?? ''))) {
      return { ok: false, state, error: instance.error ?? `The device reported "${instance.status}" while loading ${model}.` }
    }
    if (!instance && Date.now() > appearedBy) {
      return { ok: false, state, error: `The device accepted the request but never started loading ${model}.` }
    }
    await sleep(1500)
    state = await deviceModelState(config)
  }
  return { ok: false, state, error: `Timed out waiting for ${model} to finish loading.` }
}

/**
 * Make sure a model is loaded on the device, for a conversation model switch.
 * Optionally unload the given models first to free NPU room. Returns either
 * `ready`, or `needs-room` with the loaded models the user can unload.
 */
/**
 * Refuse to displace another session's work.
 *
 * Called before a load that will not fit in free NPU. Two independent signals:
 *   - the device's own `active_request_count`, which proves someone is computing
 *     even if they are not using this plugin;
 *   - live leases from other sessions, which say who, with what intent.
 * `force: true` overrides, because sometimes you do need the device.
 */
function conflictVerdict({ model = null, free, needed, computing = [], holders = [], protect = [], force = false, now = Date.now() }) {
  if (force) return null
  // It fits with room to spare: nothing is displaced, so nobody's work is at risk.
  // The device evicts conservatively — a model can disappear at a load that its
  // advertised share says should fit — so leave a margin while a conversation is
  // running rather than winning the arithmetic and losing the model.
  const conversationRunning = computing.some((m) => protect.includes(m.model))
  const margin = conversationRunning ? VIDEO_CONVERSATION_MARGIN : 0
  if (!(needed > free - margin)) return null
  // The conversation's own model is never a displacement candidate. Losing it
  // mid-turn does not slow the agent down, it leaves the turn with no model to
  // continue on — which is how a background image job used to end a session.
  const guarded = computing.filter((m) => protect.includes(m.model) && m.model !== model)
  if (guarded.length > 0) {
    const names = guarded.map((m) => String(m.model).split('/').pop()).join(', ')
    const message = `Loading ${model ?? 'that model'} needs ${needed}% NPU and only ${free}% is free, `
      + `and ${names} is the model running this conversation: evicting it would leave the agent unable to continue. `
      + 'Free space first (tiiny_unload), choose a smaller model, or pass force: true to accept a broken turn.'
    return { message, conflict: { free, needed, conversation: guarded.map((m) => m.model), computing: guarded } }
  }
  const busy = computing.filter((m) => Number(m.requests ?? 0) > 0 && m.model !== model)
  if (busy.length === 0 && holders.length === 0) return null
  const parts = []
  if (busy.length > 0) parts.push(busy.map((m) => `${String(m.model).split('/').pop()} has ${m.requests} request(s) in flight`).join('; '))
  if (holders.length > 0) parts.push(`held by ${describeHolders(holders, now).join(' | ')}`)
  const message = `The Tiiny is in use: ${parts.join(', ')}. `
    + `Loading ${model ?? 'that model'} needs ${needed}% NPU and only ${free}% is free, so it would displace them. `
    + 'Wait, or retry with force: true to take the device anyway.'
  return { message, conflict: { free, needed, computing: busy, holders } }
}

async function deviceConflict(config, { model, meta, exec, intent = null, force = false }) {
  if (force) return null
  const npu = await settle(api(config, '/api/v1/models/npu/status'))
  const free = npu.ok ? Number(npu.value?.npu_available ?? 100) : 100
  const needed = Number(meta?.npu_usage ?? 0)
  if (!(needed > free)) return null
  const running = await settle(api(config, '/api/v1/models/running'))
  const instances = running.ok ? running.value?.instances?.running ?? [] : []
  const conversation = conversationModel(exec)
  const verdict = conflictVerdict({
    model,
    free,
    needed,
    computing: instances.map((m) => ({ model: m.model_id, requests: Number(m.active_request_count ?? 0) })),
    holders: foreignLeases(exec?.agent?.id ?? null),
    protect: conversation ? [conversation] : [],
  })
  if (!verdict) return null
  const error = new Error(verdict.message)
  error.code = 'DEVICE_BUSY'
  error.conflict = verdict.conflict
  return error
}

async function ensureModelLoaded(config, model, unload = [], context = {}) {
  if (!model) throw new Error('model is required')
  const installed = (await api(config, '/api/v1/models/'))?.data ?? []
  const meta = installed.find((m) => m.model_id === model || m.fullname === model)
  if (!meta) {
    return { state: 'error', model, error: `${model} is not downloaded on the device. Download it from Settings → Tiiny first.` }
  }

  // Attribution and the shared-device guard. The guard throws when this load
  // would displace work another session is doing; a lease is written once the
  // model is actually up, so other agents can see who holds it.
  const session = context.exec?.agent?.id ?? null
  await noteConversation(config, context.exec)
  const conflict = await settle(deviceConflict(config, { model, meta, exec: context.exec, intent: context.intent, force: context.force === true }))
  if (!conflict.ok && conflict.error) {
    // Callers that can restore the model afterwards (image, 3D, video, music all
    // do) prefer a deliberate swap over a refusal: suspend the conversation's
    // model now, and let the existing restore bring it back when the work ends.
    const conversation = conflict.error.conflict?.conversation ?? []
    if (context.allowSwap && conversation.length > 0) {
      for (const id of conversation) {
        await api(config, `/api/v1/models/${encodeURIComponent(id)}/stop`, { method: 'POST' })
        releaseModels({ session, models: [id] })
      }
      context.onSuspend?.(conversation)
    } else throw conflict.error
  }

  for (const id of unload) {
    if (id === model) continue
    await api(config, `/api/v1/models/${encodeURIComponent(id)}/stop`, { method: 'POST' })
  }
  if (unload.length > 0) {
    const deadline = Date.now() + 30000
    let state = await deviceModelState(config)
    while (Date.now() < deadline && unload.some((id) => state.runningIds.includes(id) || state.pendingIds.includes(id))) {
      await sleep(1000)
      state = await deviceModelState(config)
    }
  }

  const before = await deviceModelState(config)
  if (before.runningIds.includes(model) && instanceOf(before, model)?.status === 'running') {
    claimModels({ session, workspace: context.workspace ?? null, models: [model], intent: context.intent ?? null })
    return {
      state: 'ready',
      model,
      displayName: meta.display_name ?? model,
      alreadyRunning: true,
      running: unloadCandidates(before, installed, model),
      npu: before.npu,
    }
  }

  let startError = null
  try {
    await api(config, `/api/v1/models/${encodeURIComponent(model)}/start`, { method: 'POST' })
  } catch (error) {
    startError = String(error?.message ?? error)
  }

  const waited = startError
    ? { ok: false, state: await deviceModelState(config), error: startError }
    : await waitForModelRunning(config, model)

  if (waited.ok) {
    const evicted = before.runningIds.filter((id) => id !== model && !waited.state.runningIds.includes(id))
    claimModels({ session, workspace: context.workspace ?? null, models: [model], intent: context.intent ?? null })

    // Did the device take the conversation's own model to make room, even
    // though the new one appeared to fit? Then nothing this call wanted to do
    // can run: put the conversation's model back (unloading the newcomer if
    // that is what it takes) and fail loudly instead of leaving a turn with no
    // model to continue on.
    const conversation = conversationModel(context.exec)
    if (!context.restoring && conversation && conversation !== model && before.runningIds.includes(conversation) && !waited.state.runningIds.includes(conversation)) {
      const restored = await ensureModelLoaded(config, conversation, [model], { exec: context.exec, force: true, restoring: true, intent: 'conversation' })
      if (restored.state === 'ready') {
        return {
          state: 'error',
          model,
          error: `The device evicted ${conversation} — the model running this conversation — to load ${model}. `
            + `${conversation} has been restored and ${model} unloaded, so nothing ran. `
            + 'Free NPU first (tiiny_unload another model) and retry.',
        }
      }
      return {
        state: 'error',
        model,
        error: `The device evicted ${conversation} (this conversation's model) to load ${model}, and restoring it failed: ${restored.error ?? 'unknown reason'}. `
          + `Load ${conversation} again with tiiny_load before continuing.`,
      }
    }

    return {
      state: 'ready',
      model,
      displayName: meta.display_name ?? model,
      evicted,
      running: unloadCandidates(waited.state, installed, model),
      npu: waited.state.npu,
    }
  }

  const state = waited.state ?? before
  return {
    state: 'needs-room',
    model,
    displayName: meta.display_name ?? model,
    error: waited.error,
    requiredNpu: meta.npu_usage ?? null,
    availableNpu: state.npu?.npu_available ?? null,
    running: unloadCandidates(state, installed, model),
    npu: state.npu,
  }
}

// ---------------------------------------------------------------------------
// Image generation and editing on the device's image models
// ---------------------------------------------------------------------------

const IMAGE_CALL_TIMEOUT_MS = 300000
const IMAGE_HEALTH_FILE = join(homedir(), '.local', 'tiiny', 'image-model-health.json')
const IMAGE_HEALTH_TTL_MS = 24 * 60 * 60 * 1000

/**
 * Read the failure ledger, dropping entries older than the TTL.
 *
 * Without pruning the file grew by one entry per broken model forever, and a
 * stale entry kept a model that had since recovered ranked last.
 */
function readImageHealth() {
  let stored
  try {
    stored = JSON.parse(readFileSync(IMAGE_HEALTH_FILE, 'utf8'))
  } catch {
    return {}
  }
  if (stored === null || typeof stored !== 'object' || Array.isArray(stored)) return {}
  const now = Date.now()
  const live = {}
  let dropped = false
  for (const [model, entry] of Object.entries(stored)) {
    const at = Number(entry?.at)
    if (!Number.isFinite(at) || now - at >= IMAGE_HEALTH_TTL_MS) {
      dropped = true
      continue
    }
    live[model] = entry
  }
  if (dropped) {
    try {
      if (Object.keys(live).length === 0) rmSync(IMAGE_HEALTH_FILE, { force: true })
      else writeFileSync(IMAGE_HEALTH_FILE, JSON.stringify(live, null, 2))
    } catch { /* best effort */ }
  }
  return live
}

/** Remember device-side (5xx) image failures so auto mode stops retrying broken models. */
function recordImageFailure(model, error) {
  const message = String(error?.message ?? error)
  if (!/failed \(5\d\d\)/.test(message)) return
  const health = readImageHealth()
  health[model] = { at: Date.now(), error: message.slice(0, 200) }
  try {
    mkdirSync(dirname(IMAGE_HEALTH_FILE), { recursive: true })
    writeFileSync(IMAGE_HEALTH_FILE, JSON.stringify(health, null, 2))
  } catch { /* best effort */ }
}

function isImageModel(meta) {
  return (meta.capabilities ?? []).includes('image') || meta.type === 'Text-to-Image'
}

function supportsImageEditing(meta) {
  return (meta.supported ?? []).includes('Image Editing')
}

/**
 * Image model candidates: healthy running models first, then healthy installed
 * models, then models with a recent device-side failure (still tried when they
 * are the only option).
 */
async function imageModelCandidates(config, { edit = false, exec = null } = {}) {
  const installed = (await api(config, '/api/v1/models/'))?.data ?? []
  const state = await deviceModelState(config)
  let candidates = installed.filter(isImageModel)
  if (edit) candidates = candidates.filter(supportsImageEditing)
  const health = readImageHealth()
  const suspect = (m) => health[m.model_id] !== undefined && Date.now() - health[m.model_id].at < IMAGE_HEALTH_TTL_MS
  const healthy = candidates.filter((m) => !suspect(m))
  const broken = candidates.filter(suspect)

  // Offline, the chat model and the image model share one NPU. Prefer a model
  // that fits *beside* the conversation's model over a bigger one that would
  // force it out — 63% Qwen-Image next to a 48% chat model cannot both stay.
  const conversation = conversationModel(exec)
  const conversationLoaded = conversation && state.runningIds.includes(conversation)
  let budget = Infinity
  if (conversationLoaded) {
    const free = Number(state.npu?.npu_available ?? 100)
    budget = free - VIDEO_CONVERSATION_MARGIN
  }
  const fits = (m) => !conversationLoaded || Number(m.npu_usage ?? 0) <= budget

  const rank = (list) => [
    ...list.filter((m) => state.runningIds.includes(m.model_id)),
    ...list.filter((m) => !state.runningIds.includes(m.model_id) && fits(m)),
    ...list.filter((m) => !state.runningIds.includes(m.model_id) && !fits(m)),
  ]
  return [...rank(healthy), ...rank(broken)]
}

/**
 * Loading an image model can evict the conversation's own chat model. Put it
 * back after the image operation so the conversation keeps working.
 */
/**
 * The model this conversation is running on, whatever the route is called.
 *
 * Evicting it is uniquely bad: the agent's next completion goes to that model,
 * so the turn does not merely slow down, it has no brain to continue with. The
 * provider name is deliberately not required to be "tiiny" — a route pointing at
 * the device under any name is still this device's model.
 */
function conversationModel(exec) {
  try {
    const routed = exec?.agent?.session?.requestHeader?.()?.config ?? {}
    const model = routed.model ?? exec?.agent?.options?.model ?? null
    return model ? String(model) : null
  } catch { return null }
}

/** Record a lease for the conversation model so other sessions see it too. */
async function noteConversation(config, exec) {
  try {
  const model = conversationModel(exec)
  if (!model || !exec?.agent?.id) return
  const running = await settle(api(config, '/api/v1/models/running'))
  const ids = running.ok ? (running.value?.instances?.running ?? []).map((m) => m.model_id) : []
  if (!ids.includes(model)) return
  claimModels({ session: exec.agent.id, models: [model], intent: 'conversation' })
  } catch { /* advisory: never fail a turn over bookkeeping */ }
}

/**
 * Awareness: if the conversation's model has been evicted and the device is
 * otherwise idle, put it back before doing anything else.
 *
 * A text model can vanish for reasons this plugin never sees — another session,
 * a device reset, a job that swapped it out — and an agent whose own model is
 * gone cannot reply at all. This costs one cheap status read per tool call and
 * only acts when nothing else is loaded, so it can never displace anyone.
 */
async function keepConversationModel(config, exec) {
  try {
    const model = conversationModel(exec)
    if (!model || !exec?.agent) return null
    const state = await deviceModelState(config)
    if (state.runningIds.includes(model)) {
      claimModels({ session: exec.agent.id, models: [model], intent: 'conversation' })
      return null
    }
    // Something else holds the device: not ours to rearrange here.
    if (state.runningIds.length > 0) return null
    const loaded = await ensureModelLoaded(config, model, [], { exec, intent: 'conversation' })
    if (loaded.state !== 'ready') return null
    return `${model} was not loaded, so it was loaded again for this conversation before continuing.`
  } catch {
    return null
  }
}

/**
 * Wrap a tool so every call starts by checking the conversation's model is still
 * there. Registered tools are the only moment the plugin is consulted, so this is
 * where awareness of an evicted text model has to live.
 */
/** Register a tool through the conversation keeper. */
function registerGuarded(registry, config, tool) {
  return registry.register(withConversationKeeper(tool, config))
}

function withConversationKeeper(tool, config) {
  const execute = tool.execute
  if (typeof execute !== 'function') return tool
  return {
    ...tool,
    async execute(args, exec) {
      const note = await keepConversationModel(config, exec)
      const result = await execute.call(this, args, exec)
      // Surface the repair on whatever the tool returned, without changing its shape.
      if (note && result && typeof result === 'object' && !Buffer.isBuffer(result)) {
        if (Array.isArray(result.notes)) result.notes = [note, ...result.notes]
        else if (typeof result.text === 'string') result.text = `${note}\n${result.text}`
      }
      return result
    },
  }
}

/** Is the model running this conversation currently loaded on the device? */
async function conversationOnDevice(config, exec) {
  const model = conversationModel(exec)
  if (!model) return null
  const state = await deviceModelState(config)
  return state.runningIds.includes(model) ? { model, free: Number(state.npu?.npu_available ?? 100) } : null
}

/**
 * Take the conversation's model out deliberately, so we decide when it returns.
 *
 * Offline, a chat model (48%) and a large image model (63%) cannot both sit on
 * one NPU. Left to itself the device evicts the chat model and nothing brings it
 * back; suspending it first means we know it is out, and can resume it when the
 * work is done.
 */
async function suspendConversation(config, exec, note) {
  const loaded = await conversationOnDevice(config, exec)
  if (!loaded) return null
  await api(config, `/api/v1/models/${encodeURIComponent(loaded.model)}/stop`, { method: 'POST' })
  releaseModels({ session: exec?.agent?.id ?? null, models: [loaded.model] })
  note?.(`Suspended ${loaded.model} — the model running this conversation — to make room; it is restored when this finishes.`)
  return loaded.model
}

/** Bring the conversation's model back after a swap, and say what happened. */
async function resumeConversation(config, exec, note) {
  const noteFn = note ?? (() => {})
  const restored = await restoreChatModel(config, exec)
  if (restored) noteFn(restored)
  return restored
}

async function restoreChatModel(config, exec) {
  try {
    if (!exec?.agent) return null
    // Not gated on the provider name: a route pointing at this device is this
    // device's model whatever it is called, and losing it ends the turn.
    const model = conversationModel(exec)
    if (!model) return null
    const state = await deviceModelState(config)
    if (state.runningIds.includes(model)) return null
    let restored = await ensureModelLoaded(config, model)
    if (restored.state !== 'ready') {
      // The device can stall starting the chat model beside a loaded image
      // model. The image work is already done, so unload image models (never
      // other chat models) and retry.
      const imageIds = (restored.running ?? [])
        .filter((r) => (r.capabilities ?? []).includes('image') || /image/i.test(r.type ?? ''))
        .map((r) => r.model_id)
      if (imageIds.length > 0) restored = await ensureModelLoaded(config, model, imageIds)
    }
    if (restored.state === 'ready') return `Reloaded ${model} for the conversation after the image load.`
    // Silently returning here is what made this feel like a dead session: the
    // model was gone and nothing said so.
    return `WARNING: ${model} — the model running this conversation — is not loaded and could not be restored (${restored.error ?? 'unknown reason'}). `
      + 'The next reply may fail until it is loaded again with tiiny_load.'
  } catch (error) {
    return `WARNING: could not verify the conversation model (${String(error?.message ?? error).slice(0, 120)}).`
  }
}

function sniffImageMediaType(bytes) {
  if (bytes.length >= 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return 'image/png'
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'image/jpeg'
  const head = Buffer.from(bytes.subarray(0, 12)).toString('latin1')
  if (head.startsWith('GIF87a') || head.startsWith('GIF89a')) return 'image/gif'
  if (head.startsWith('RIFF') && head.slice(8, 12) === 'WEBP') return 'image/webp'
  return null
}

/** Multipart form-data: plain fields plus named binary files. */
function multipartForm(fields, files = []) {
  const boundary = `----tiiny${Date.now().toString(16)}${Math.random().toString(16).slice(2)}`
  const parts = []
  for (const [name, value] of Object.entries(fields)) {
    parts.push(Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="${name}"\r\n\r\n${value}\r\n`))
  }
  for (const file of files) {
    parts.push(Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="${file.field}"; filename="${file.name}"\r\nContent-Type: ${file.mediaType}\r\n\r\n`))
    parts.push(file.data)
    parts.push(Buffer.from('\r\n'))
  }
  parts.push(Buffer.from(`--${boundary}--\r\n`))
  return { body: Buffer.concat(parts), contentType: `multipart/form-data; boundary=${boundary}` }
}

/** The device's edits endpoint takes multipart form-data, not JSON data URLs. */
function multipartImageBody(fields, file) {
  return multipartForm(fields, [{ ...file, field: 'image' }])
}

/** Decode the OpenAI-style images response into raw bytes. */
function imageBytesFromResponse(body) {
  const item = body?.data?.[0]
  const b64 = item?.b64_json ?? item?.b64 ?? null
  if (!b64) throw new Error(`The device returned no image data: ${JSON.stringify(body).slice(0, 200)}`)
  return Buffer.from(b64, 'base64')
}

/**
 * Run one image operation: pick a model (explicit or auto), load it through the
 * same ensure flow the UI uses, and call the device's OpenAI-compatible images
 * API. In auto mode a failing model falls through to the next candidate.
 */
async function runImageOperation(config, { edit = false, model = null, signal, makeBody, exec, editFile, onProgress, force = false }) {
  // Set when the conversation's model had to be suspended for this operation;
  // the existing restoreChatModel calls on both exits bring it back.
  let resumeAfter = null
  let candidates
  if (model) {
    const installed = (await api(config, '/api/v1/models/'))?.data ?? []
    const meta = installed.find((m) => m.model_id === model || m.fullname === model)
    if (!meta) throw new Error(`${model} is not downloaded on the device.`)
    if (!isImageModel(meta)) throw new Error(`${model} is not an image model.`)
    if (edit && !supportsImageEditing(meta)) throw new Error(`${model} does not support image editing.`)
    candidates = [meta]
  } else {
    candidates = await imageModelCandidates(config, { edit, exec })
    if (candidates.length === 0) {
      throw new Error(`${edit
        ? 'No image-editing model is downloaded on the device. Install one (for example Qwen/Qwen-Image-2.1) from Settings → Tiiny.'
        : 'No image model is downloaded on the device. Install one from Settings → Tiiny.'}${await deviceContext(config)}`)
    }
  }

  const notes = []
  const failures = []
  for (const meta of candidates) {
    if (signal?.aborted) throw new Error('aborted')
      // If this model cannot sit beside the conversation's model, take the
      // conversation's model out on purpose rather than letting the device evict
      // it silently: an evicted chat model never comes back on its own, and the
      // next reply has nowhere to go.
      {
        const chat = await conversationOnDevice(config, exec)
        const need = Number(meta.npu_usage ?? 0)
        if (chat && need > chat.free - VIDEO_CONVERSATION_MARGIN) {
          const stopped = await suspendConversation(config, exec, (line) => notes.push(line))
          if (stopped) resumeAfter = stopped
        }
      }
    onProgress?.({ line: `preparing ${meta.display_name ?? meta.model_id}` })
    const loaded = await ensureModelLoaded(config, meta.model_id, [], { exec, intent: 'image', force })
    if (loaded.state !== 'ready') {
      const room = (loaded.running ?? []).map((r) => `${r.display_name} (${r.npu_usage ?? '?'}% NPU)`).join(', ')
      failures.push(`${meta.model_id}: ${loaded.error ?? 'could not be loaded'}${room ? ` — loaded models: ${room}` : ''}`)
      if (model) break
      continue
    }
    if (loaded.evicted?.length) notes.push(`The device unloaded ${loaded.evicted.join(', ')} to make room for ${meta.model_id}.`)
    try {
      const fields = await makeBody(meta.model_id)
      const multipart = edit ? multipartImageBody(fields, editFile) : null
      onProgress?.({ line: `${edit ? 'editing' : 'generating'} with ${meta.display_name ?? meta.model_id} (usually under a minute)` })
      const response = await call(config, edit ? '/v1/images/edits' : '/v1/images/generations', {
        method: 'POST',
        host: 'openai.api.tiiny',
        body: multipart ? multipart.body : fields,
        ...(multipart ? { headers: { 'Content-Type': multipart.contentType } } : {}),
        timeoutMs: IMAGE_CALL_TIMEOUT_MS,
        signal,
      })
      const bytes = imageBytesFromResponse(response)
      const mediaType = sniffImageMediaType(bytes)
      if (!mediaType) throw new Error('The device returned bytes that are not a PNG/JPEG/WebP/GIF image.')
      onProgress?.({ line: 'saving image' })
      const restoreNote = await restoreChatModel(config, exec)
      if (restoreNote) notes.push(restoreNote)
      return { bytes, mediaType, model: meta.model_id, notes }
    } catch (error) {
      recordImageFailure(meta.model_id, error)
      failures.push(`${meta.model_id}: ${error?.message ?? error}`)
      if (model) break
    }
  }
  await restoreChatModel(config, exec)
  throw new Error(`Image ${edit ? 'edit' : 'generation'} failed. ${failures.join(' | ')}${await deviceContext(config)}`)
}

/**
 * What the device is doing right now, appended to a failure so the next step is
 * obvious without a second round trip: which models hold the NPU, whether the
 * Tiiny itself answers, and whether a speech model is serving.
 */
async function deviceContext(config, signal) {
  const parts = []
  const [npu, running, speech, reachable] = await Promise.all([
    settle(api(config, '/api/v1/models/npu/status')),
    settle(api(config, '/api/v1/models/running')),
    settle(speechInstances(config, signal)),
    settle(api(config, '/api/v1/models/', { signal, timeoutMs: 8000 })),
  ])
  if (!reachable.ok) {
    parts.push(`The Tiiny management API did not answer: ${String(reachable.error).slice(0, 160)}. Check the device is powered and reachable (USB-C or Wi-Fi), then retry.`)
    return ` ${parts.join(' ')}`
  }
  const held = npu.ok ? (npu.value?.models ?? []) : []
  if (npu.ok) {
    const free = npu.value?.npu_available
    parts.push(`NPU ${npu.value?.npu_used ?? '?'}/${npu.value?.npu_total ?? '?'} used${free != null ? ` (${free} free)` : ''}.`)
  }
  if (held.length) parts.push(`In memory: ${held.map((m) => `${m.model_id} (${m.npu_usage ?? '?'}% NPU, ${m.status})`).join(', ')}.`)
  const serving = running.ok ? (running.value?.instances?.running ?? []).map((i) => i.model_id) : []
  if (running.ok) parts.push(serving.length ? `Serving: ${serving.join(', ')}.` : 'Nothing is serving.')
  if (speech.ok && speech.value.length) parts.push(`Speech running: ${speech.value.map((m) => `${m.id} (${m.modes.join('/')})`).join(', ')}.`)
  parts.push('Room can be made with tiiny_unload (or unload in Settings → Tiiny), then retry; the plugin will not evict another agent\'s model by itself.')
  return ` ${parts.join(' ')}`
}

/** Whether the calling conversation's model route can view image results. */
async function routeSeesImages(ctx, exec) {
  try {
    const routed = exec.agent?.session.requestHeader()?.config
    const provider = routed?.provider ?? exec.agent?.options.provider
    const model = routed?.model ?? exec.agent?.options.model
    const llm = ctx.get('llm')
    if (!provider || !model || !llm) return false
    const info = await llm.resolveModelInfo(provider, model, exec.signal)
    return (info.inputModalities ?? []).includes('image')
  } catch {
    return false
  }
}

const IMAGE_MEDIA_EXTENSIONS = { 'image/png': '.png', 'image/jpeg': '.jpg', 'image/webp': '.webp', 'image/gif': '.gif' }

/** Deliver a finished background image as a follow-up message the user sees. */
/**
 * Record a finished background image in the conversation.
 *
 * `inject` queues model-facing context for the next pre-step WITHOUT waking the
 * driver. That is what a completion notice needs: the job registry already
 * announces the result, so this rides along. `followup` would instead turn each
 * image into "the sole ordinary message of its own turn", which queues a whole
 * new agent turn per image — twelve renders left twelve turns stuck in the
 * composer's queue, none of which ever needed to run.
 */
async function notifyBackgroundImage(ctx, exec, image, caption) {
  if (!image) return
  try {
    const agent = ctx.get('agents')?.get(exec.agent?.id)
    if (!agent) return
    const message = {
      id: randomUUID(),
      role: 'user',
      content: [{ type: 'text', text: caption }, { type: 'image', attachment: image }],
      source: { kind: 'user' },
    }
    if (typeof agent.inject === 'function') agent.inject(message)
    else agent.followup(message)
  } catch { /* best effort */ }
}

/** Save the image under the session working directory and commit it as an attachment. */
async function finishImage(ctx, exec, result, { prompt, savePath, label, background = false }) {
  if (!exec.agent) throw new Error('The Tiiny image tools require an agent session.')
  const cwd = await ctx.workingDirectory.ensure(exec.agent, exec.signal)
  const extension = IMAGE_MEDIA_EXTENSIONS[result.mediaType] ?? '.png'
  // Default names say what they are (`brass-desk-lamp-3f9a2c.png`) and re-running
  // the same prompt overwrites its own file instead of adding another timestamp.
  const stem = artifactStem({ prompt: prompt ?? label, model: result.model, params: { size: result.size ?? null } })
  const target = savePath
    ? resolve(cwd, String(savePath))
    : join(cwd, 'tiiny-images', `${stem}${extension}`)
  mkdirSync(dirname(target), { recursive: true })
  writeFileSync(target, result.bytes)

  const notes = [...result.notes]
  const asset = recordAsset(cwd, { path: target, kind: 'image', model: result.model, prompt, mediaType: result.mediaType, params: { size: result.size ?? null } })
  if (asset?.duplicate) notes.push(`Same bytes as asset ${asset.id.slice(0, 8)}; the blob store deduped it.`)
  let image = null
  const attachments = ctx.get('attachments')
  if (attachments) {
    try {
      const ref = await attachments.saveImage({ data: result.bytes, mediaType: result.mediaType, name: basename(target) })
      image = {
        attachmentId: ref.attachmentId,
        mediaType: ref.mediaType,
        bytes: ref.bytes,
        width: ref.width,
        height: ref.height,
        ...(ref.name === undefined ? {} : { name: ref.name }),
      }
    } catch (error) {
      notes.push(`The image was saved to disk but could not be attached for viewing: ${error?.message ?? error}`)
    }
  } else {
    notes.push('No attachment service is mounted; the image is saved to disk only.')
  }
  const includeImage = image !== null && await routeSeesImages(ctx, exec)
  // Append the image to the conversation itself, after the tool result. Tool
  // rows fold into the collapsible work-details group, but a logged user-role
  // image message renders inline in every client, independent of plugin UI.
  const caption = `Tiiny image (${result.model}): ${target}`
  if (image !== null) {
    if (background) await notifyBackgroundImage(ctx, exec, image, caption)
    else if (typeof exec.deferContext === 'function') {
      exec.deferContext({
        id: randomUUID(),
        role: 'user',
        content: [{ type: 'text', text: caption }, { type: 'image', attachment: image }],
        source: { kind: 'user' },
      })
    }
  }
  return {
    status: 'completed',
    path: target,
    model: result.model,
    prompt,
    includeImage,
    notes,
    ...(image === null ? {} : { image }),
  }
}

function imageResultSchema() {
  return {
    type: 'object',
    additionalProperties: false,
    required: ['status', 'notes'],
    properties: {
      status: { type: 'string', description: '"running" for a background job, otherwise "completed".' },
      jobId: { type: 'string', description: 'Background job id, when the run is asynchronous.' },
      path: { type: 'string', description: 'Absolute path of the saved image file.' },
      model: { type: 'string', description: 'Device model that produced the image.' },
      prompt: { type: 'string' },
      includeImage: { type: 'boolean', description: 'Whether the image itself rides the result for image-capable routes.' },
      notes: { type: 'array', items: { type: 'string' } },
      image: {
        type: 'object',
        additionalProperties: false,
        required: ['attachmentId', 'mediaType', 'bytes', 'width', 'height'],
        properties: {
          attachmentId: { type: 'string' },
          mediaType: { type: 'string' },
          bytes: { type: 'integer' },
          width: { type: 'integer' },
          height: { type: 'integer' },
          name: { type: 'string' },
        },
      },
    },
  }
}

function renderImageResult(value) {
  if (value.status === 'running') {
    return [{
      type: 'text',
      text: [
        `<job>${value.jobId}</job>`,
        '<status>running</status>',
        '<content>The image is being generated in the background. The conversation is free; progress and ETA appear in the conversation card and the Jobs list, and the finished image is posted here automatically.</content>',
        ...(value.notes ?? []).map((note) => `<note>${note}</note>`),
      ].join('\n'),
    }]
  }
  const lines = [`<path>${value.path}</path>`, '<type>image</type>', `<model>${value.model}</model>`]
  if (value.image) {
    lines.push(`<content>${value.image.mediaType} image, ${value.image.width}x${value.image.height} px, ${value.image.bytes} bytes</content>`)
  }
  for (const note of value.notes ?? []) lines.push(`<note>${note}</note>`)
  if (value.image && !value.includeImage) {
    lines.push('<note>The current model route cannot view images; the file is saved at the path above.</note>')
  }
  const blocks = [{ type: 'text', text: lines.join('\n') }]
  if (value.includeImage && value.image) blocks.push({ type: 'image', attachment: value.image })
  return blocks
}

// ---------------------------------------------------------------------------
// Image-to-3D (Hunyuan3D): staged task pipeline on the model instance port
// ---------------------------------------------------------------------------

const HUNYUAN_STAGE_TIMEOUT_MS = 20 * 60 * 1000

// The same staged 3D API is also served through the management port's hub
// (`POST /v1/3d/tasks`), with the device token instead of an instance port.
// On this firmware the hub is the reachable path: instance ports can refuse
// connections entirely. Stage params and inputs are validated per stage, and the
// device's own error lists the allowed set:
//   background  in image    params return_mask
//   shape       in image    params auto_smooth_angle, guidance_scale, mc_level,
//                                  merge_vertices, runtime_profile, shade_type, step
//   texture     in image    params export, export_options, guidance_scale, paint_step
//   simplify    in mesh
//   render      in mesh
//   export      in material_artifact, mesh_glb, projection_bundle, projection_image
const HUB_3D = { host: 'openai.api.tiiny' }

function hub3DCall(config, path, options = {}) {
  return call(config, `/v1/3d${path}`, { ...HUB_3D, timeoutMs: options.timeoutMs ?? 60000, ...options })
}

/** Submit one stage through the hub and wait for it. The hub is the only
 * transport: instance ports refuse connections on some networks, so the
 * port-based path this replaced was unreachable and was removed. */
async function hub3DStage(config, { stage, files = [], refs = {}, params: stageParams = {}, signal, onProgress, index = 1, total = 1 }) {
  if (process.env.TIINY_DEBUG_3D) console.error('[3d] submit', stage, 'fields=', JSON.stringify({ params: stageParams, input_refs: refs, files: files.map((f) => f.field) }).slice(0, 240))
  const form = multipartForm({
    stage,
    params: JSON.stringify(stageParams),
    input_refs: JSON.stringify(refs),
  }, files)
  onProgress?.({ line: `${stage} queued · stage ${index}/${total}`, stage, index, total, percent: 0, eta: null })
  let submitted
  for (let attempt = 0; ; attempt += 1) {
    try {
      submitted = await hub3DCall(config, '/tasks', {
        method: 'POST',
        body: form.body,
        headers: { 'Content-Type': form.contentType },
        signal,
      })
      break
    } catch (error) {
      // The 3D service runs one task at a time.
      const busy = /SERVER_BUSY|service is busy|one request may execute|429/i.test(String(error?.message ?? error))
      if (!busy || attempt >= 120 || signal?.aborted) throw error
      onProgress?.({ line: `${stage}: waiting for the 3D service · stage ${index}/${total}`, stage, index, total, percent: 0, eta: null })
      await sleep(5000)
    }
  }
  const taskId = submitted?.data?.task_id
  if (!taskId) throw new Error(`3D ${stage} submit returned no task id: ${JSON.stringify(submitted).slice(0, 200)}`)
  return await pollHub3DTask(config, taskId, { stage, index, total, onProgress, signal })
}

/** Poll one hub 3D task until it completes, reporting its own progress lines. */
async function pollHub3DTask(config, taskId, { stage, index, total, onProgress, signal, timeoutMs = HUNYUAN_STAGE_TIMEOUT_MS }) {
  const started = Date.now()
  let lastLine = null
  for (;;) {
    if (signal?.aborted) throw new Error('aborted')
    if (Date.now() - started > timeoutMs) throw new Error(`3D ${stage} timed out after ${Math.round(timeoutMs / 60000)} minutes.`)
    const body = await hub3DCall(config, `/tasks/${taskId}`, { signal, timeoutMs: 20000 })
    const data = body?.data ?? body
    if (!data) throw new Error(`3D ${stage} returned no state for task ${taskId}.`)
    const percent = typeof data.progress === 'number' ? Math.round(data.progress) : 0
    const step = String(data.message ?? '')
    const line = step ? `${stage} ${percent}% · ${step}` : `${stage} ${percent}%`
    if (line !== lastLine) {
      lastLine = line
      onProgress?.({ line, stage, index, total, percent, eta: null })
    }
    // The hub nests artifacts under result.output.artifacts (the instance API
    // returns them flat); accept both so neither transport is a guess.
    if (data.status === 'completed') {
      const artifacts = data.result?.output?.artifacts ?? data.result?.artifacts ?? data.artifacts ?? []
      return { taskId, artifacts }
    }
    if (data.status === 'failed' || data.error) {
      throw new Error(`3D ${stage} failed: ${data.error ?? data.message ?? 'unknown error'}`)
    }
    await sleep(3000)
  }
}

/** Grayscale mean and standard deviation of an image, in 0..1. */
async function imageStats(path) {
  const out = await runMedia('magick', [path, '-colorspace', 'Gray', '-format', '%[fx:mean] %[fx:standard_deviation]', 'info:'])
  const [mean, sd] = out.trim().split(/\s+/).map(Number)
  return { mean: Number.isFinite(mean) ? mean : 0, sd: Number.isFinite(sd) ? sd : 0 }
}

/** Alpha coverage (0..1) of an image, used to judge whether isolation removed anything. */
async function alphaCoverage(path) {
  const out = await runMedia('magick', [path, '-alpha', 'on', '-format', '%[fx:mean.a]', 'info:'])
  const value = Number(out.trim())
  return Number.isFinite(value) ? value : 1
}

/**
 * Normalize an image for the 3D model: auto-orient, cap the long side, and
 * raise low contrast to a usable range.
 */
async function normalizeFor3D(dir, sourcePath, { maxSide = 1024, minContrast = 0.16 } = {}) {
  const before = await imageStats(sourcePath)
  const dimsBefore = await pngSize(sourcePath)
  const output = join(dir, 'normalized.png')
  const args = [sourcePath, '-auto-orient', '-resize', `${maxSide}x${maxSide}>`]
  const boost = before.sd < minContrast
  if (boost) args.push('-auto-level', '-sigmoidal-contrast', '3,50%')
  args.push('-colorspace', 'sRGB', '-strip', output)
  await runMedia('magick', args)
  const after = await imageStats(output)
  const dimsAfter = await pngSize(output)
  const resized = dimsBefore.width !== dimsAfter.width || dimsBefore.height !== dimsAfter.height
  return { path: output, before, after, boosted: boost, resized, size: dimsAfter }
}

/** Local fallback isolation: remove a near-uniform border color, then flatten on white. */
async function isolateLocally(dir, inputPath) {
  const fuzzed = join(dir, 'isolated.png')
  // Flood from all four corners: a single 0,0 flood leaves any other corner's
  // background intact when the border is not perfectly uniform.
  await runMedia('magick', [
    inputPath, '-alpha', 'on', '-bordercolor', 'white', '-border', '1',
    '-fuzz', '14%', '-fill', 'none',
    ...['0,0', '%[fx:w-1],0', '0,%[fx:h-1]', '%[fx:w-1],%[fx:h-1]'].flatMap((point) => ['-draw', `color ${point} floodfill`]),
    '-shave', '1x1', '-trim', '+repage',
    '-background', 'white', '-alpha', 'remove', '-alpha', 'off',
    '-resize', '1024x1024>', '-colorspace', 'sRGB', fuzzed,
  ])
  return fuzzed
}

/**
 * Mandatory pre-passes before the 3D stages: contrast normalization, then
 * subject isolation (device background stage, local fallback), then a square
 * white matte. Returns prepared PNG bytes plus notes describing what changed.
 */
/**
 * Run a 3D stage, falling back to no params when the model rejects them.
 *
 * Stage params are model-specific as well as stage-specific: `hunyuan3d` takes
 * `runtime_profile` on shape, `trellis2` takes `shape_steps`/`sparse_steps` and
 * rejects the former outright. Rather than hard-code one model's dialect, try the
 * preferred params and retry bare, which every pipeline accepts.
 */
function allowedList(message, label) {
  const match = new RegExp(`${label}=\\[([^\\]]*)\\]`).exec(String(message))
  if (!match) return null
  return match[1].split(',').map((x) => x.trim().replace(/['"]/g, '')).filter(Boolean)
}

/**
 * Run a 3D stage, adapting to what this model actually accepts.
 *
 * Stage params AND input references are model-specific: `hunyuan3d` takes
 * `runtime_profile` on shape and a `mesh` reference on texture, while `trellis2`
 * takes `shape_steps` and accepts only `geometry_artifact`/`mesh_glb`/
 * `shape_artifact`. The device names the allowed set in its own rejection, so
 * parse it and retry rather than hard-coding one vendor's dialect.
 */
/**
 * Run one stage attempt. Some models take the source image on a stage and some do
 * not — `hunyuan3d` texture wants it, `trellis2` texture rejects it outright — so
 * a rejected upload is retried without the files rather than failing the pass.
 */
async function attemptStage(stage, options) {
  try {
    return await stage(options)
  } catch (error) {
    const message = String(error?.message ?? error)
    if (/Unsupported inputs/i.test(message) && /'image'/.test(message) && (options.files?.length ?? 0) > 0) {
      if (process.env.TIINY_DEBUG_3D) console.error('[3d]', options.stage, 'retrying without files; refs =', Object.keys(options.refs ?? {}).join(','))
      return await stage({ ...options, files: [] })
    }
    throw error
  }
}

async function stageTolerant(stage, options, notes, refCandidates = null) {
  try {
    return await attemptStage(stage, options)
  } catch (error) {
    const message = String(error?.message ?? error)
    if (!/Unsupported params|Unsupported inputs|Unknown input reference field|Missing stage input|INVALID_REQUEST/i.test(message)) throw error
    const next = { ...options }
    let changed = false
    if (options.params && Object.keys(options.params).length > 0 && /Unsupported params/i.test(message)) {
      const allowed = allowedList(message, 'allowed params')
      const kept = allowed ? Object.fromEntries(Object.entries(options.params).filter(([key]) => allowed.includes(key))) : {}
      next.params = kept
      notes?.push(`${options.stage}: this model does not accept ${Object.keys(options.params).join(', ')}; ran with ${Object.keys(kept).length ? Object.keys(kept).join(', ') : 'defaults'}.`)
      changed = true
    }
    // Input names differ per model, and a wrong one only says "unknown field", not
    // what is allowed. Try the plausible names in order; each rejection is a fast 400.
    if (refCandidates && /Unsupported inputs|Unknown input reference field|Missing stage input/i.test(message)) {
      const allowed = allowedList(message, 'allowed')
      const rejected = /Unknown input reference field: (\w+)/.exec(message)?.[1] ?? null
      const candidates = allowed
        ? refCandidates.filter((refs) => Object.keys(refs).every((key) => allowed.includes(key)))
        : refCandidates.filter((refs) => !refs[rejected])
      for (const refs of candidates) {
        try {
          if (process.env.TIINY_DEBUG_3D) console.error('[3d]', options.stage, 'trying', Object.keys(refs).join(','))
          const result = await attemptStage(stage, { ...options, refs })
          notes?.push(`${options.stage}: this model names the input ${Object.keys(refs).join(', ')}.`)
          return result
        } catch (retryError) {
          if (process.env.TIINY_DEBUG_3D) console.error('[3d]', options.stage, Object.keys(refs).join(','), 'FAILED:', String(retryError?.message ?? retryError).slice(0, 150))
          if (!/Unsupported inputs|Unknown input reference field|Missing stage input|INVALID_REQUEST/i.test(String(retryError?.message ?? retryError))) throw retryError
        }
      }
      if (!changed) throw error
    } else if (!changed) throw error
    return await stage(next)
  }
}

async function prepare3DInput(config, stage, dir, { image, mediaType, name, signal, onProgress }) {
  const notes = []
  const sourcePath = join(dir, 'source.png')
  writeFileSync(sourcePath, image)

  const normalized = await normalizeFor3D(dir, sourcePath)
  notes.push(
    `Contrast normalized: σ ${normalized.before.sd.toFixed(2)} → ${normalized.after.sd.toFixed(2)}`
    + `${normalized.boosted ? ' (auto-level + sigmoidal contrast)' : ' (already adequate)'}.`,
  )

  let subjectPath = normalized.path
  let isolatedBy = null
  try {
    const background = await stage({
      stage: 'background',
      files: [{ field: 'image', name: 'normalized.png', mediaType: 'image/png', data: readFileSync(normalized.path) }],
      params: { return_mask: true },
      signal,
      onProgress,
      index: 1,
      total: 4,
    })
    const cut = background.artifacts.find((a) => /image|background|rgba|cutout/i.test(a.artifact_type ?? '') || /\.png$/i.test(a.filename ?? ''))
    const mask = background.artifacts.find((a) => /mask/i.test(a.artifact_type ?? '') || /mask/i.test(a.filename ?? ''))
    if (cut) {
      const download = await call(config, `/v1/tasks/${background.taskId}/artifacts/${cut.artifact_id}`, {
        port, auth: false, raw: true, timeoutMs: 60000, signal,
      })
      if (Buffer.isBuffer(download) && download.length > 0 && sniffImageMediaType(download)) {
        const path = join(dir, 'cutout.png')
        writeFileSync(path, download)
        subjectPath = path
        isolatedBy = 'device background stage'
      }
    } else if (mask) {
      const download = await call(config, `/v1/tasks/${background.taskId}/artifacts/${mask.artifact_id}`, {
        port, auth: false, raw: true, timeoutMs: 60000, signal,
      })
      if (Buffer.isBuffer(download) && download.length > 0 && sniffImageMediaType(download)) {
        const maskPath = join(dir, 'mask.png')
        const cutPath = join(dir, 'cutout.png')
        writeFileSync(maskPath, download)
        // Use the mask as the alpha channel of the normalized image.
        await runMedia('magick', [
          normalized.path, maskPath,
          '-alpha', 'off', '-compose', 'copy_opacity', '-composite',
          '-background', 'white', '-alpha', 'remove', '-alpha', 'off', cutPath,
        ])
        subjectPath = cutPath
        isolatedBy = 'device background mask'
      }
    }
  } catch (error) {
    notes.push(`Device background isolation unavailable (${String(error?.message ?? error).slice(0, 90)}); used local isolation.`)
  }

  if (isolatedBy === null) {
    const fallback = await isolateLocally(dir, normalized.path)
    const coverage = await alphaCoverage(fallback)
    subjectPath = fallback
    isolatedBy = 'local border flood-fill'
    notes.push(`Subject isolated locally (retained ${Math.round(coverage * 100)}% of the frame).`)
  } else {
    notes.push(`Subject isolated by the ${isolatedBy}.`)
  }

  // Square white matte so the model sees a centered subject with neutral edges.
  const finalPath = join(dir, 'prepared.png')
  await runMedia('magick', [
    subjectPath,
    '-resize', '1024x1024>',
    '-background', 'white', '-gravity', 'center', '-extent', '1024x1024',
    '-colorspace', 'sRGB', '-strip', finalPath,
  ])
  const stats = await imageStats(finalPath)
  notes.push(`Prepared input: 1024×1024 white matte, final contrast σ ${stats.sd.toFixed(2)}.`)
  return { data: readFileSync(finalPath), mediaType: 'image/png', name: 'prepared.png', notes }
}

function artifactRef(taskId, artifact) {
  return { task_id: taskId, artifact_id: artifact.artifact_id }
}

function pickArtifact(artifacts, type) {
  return artifacts.find((a) => a.artifact_type === type) ?? null
}

/**
 * Run the full image-to-3D pipeline: shape → texture → export, and download the
 * painted GLB. Returns the mesh bytes plus per-stage task ids for provenance.
 */
async function runImageTo3D(config, { image, mediaType, name, quality, signal, onProgress, preprocess = true, exec = null, force = false, model = null }) {
  // Any installed image-to-3D model, whichever runs first; the hub carries the
  // staged pipeline, so no instance port is needed (they can refuse connections).
  const installed = (await api(config, '/api/v1/models/'))?.data ?? []
  const candidates = installed.filter((m) => m.type === 'Image-to-3D' || (m.capabilities ?? []).includes('3d'))
  if (candidates.length === 0) throw new Error('No image-to-3D model is downloaded. Install Tencent/Hunyuan3d-2.1 or microsoft/TRELLIS.2-4B from Settings → Tiiny.')
  const state = await deviceModelState(config)
  const wanted = model
    ? candidates.find((m) => m.model_id === model)
    : (candidates.find((m) => state.runningIds.includes(m.model_id)) ?? candidates[0])
  if (!wanted) throw new Error(`${model} is not an installed image-to-3D model. Installed: ${candidates.map((m) => m.model_id).join(', ')}.`)
  const loaded = await ensureModelLoaded(config, wanted.model_id, [], { exec, intent: '3d', force, allowSwap: true })
  if (loaded.state !== 'ready') throw new Error(`Could not load ${wanted.model_id}: ${loaded.error ?? 'unknown error'}`)
  const notes = []
  if (loaded.evicted?.length) notes.push(`The device unloaded ${loaded.evicted.join(', ')} to make room for ${wanted.model_id}.`)

  const stage = (options) => hub3DStage(config, options)
  // Each stage validates its own params; runtime_profile belongs to shape only.
  const shapeParams = quality ? { runtime_profile: quality } : {}

  const dir = mediaTemp()
  let prepared
  try {
    if (preprocess) {
      onProgress?.({ line: 'preparing image · stage 1/4', stage: 'prepare', index: 1, total: 4, percent: 0, eta: null })
      prepared = await prepare3DInput(config, stage, dir, { image, mediaType, name, signal, onProgress })
      notes.push(...prepared.notes)
    } else {
      prepared = { data: image, mediaType, name }
      onProgress?.({ line: 'shape queued · stage 1/3', stage: 'shape', index: 1, total: 3, percent: 0, eta: null })
    }
  } catch (error) {
    rmSync(dir, { recursive: true, force: true })
    throw error
  }

  const imageFile = { field: 'image', name: prepared.name ?? name, mediaType: prepared.mediaType, data: prepared.data }
  const total = preprocess ? 4 : 3
  const offset = preprocess ? 1 : 0

  const shape = await stageTolerant(stage, { stage: 'shape', files: [imageFile], params: shapeParams, signal, onProgress, index: 1 + offset, total }, notes)
  const shapeMesh = pickArtifact(shape.artifacts, 'shape')
  if (!shapeMesh) throw new Error(`${wanted.model_id} shape stage produced no mesh artifact.`)

  const texture = await stageTolerant(stage, {
    stage: 'texture',
    files: [imageFile],
    refs: { mesh: artifactRef(shape.taskId, shapeMesh) },
    params: {},
    signal,
    onProgress,
    index: 2 + offset,
    total,
  }, notes, ['mesh', 'shape_artifact', 'geometry_artifact', 'mesh_glb'].map((key) => ({ [key]: artifactRef(shape.taskId, shapeMesh) })))
  const material = pickArtifact(texture.artifacts, 'material')
  if (!material) throw new Error(`${wanted.model_id} texture stage produced no material artifact.`)

  const exported = await stageTolerant(stage, {
    stage: 'export',
    refs: { material_artifact: artifactRef(texture.taskId, material), mesh_glb: artifactRef(shape.taskId, shapeMesh) },
    params: {},
    signal,
    onProgress,
    index: 3 + offset,
    total,
  }, notes, [
    { material_artifact: artifactRef(texture.taskId, material), mesh_glb: artifactRef(shape.taskId, shapeMesh) },
    { material_artifact: artifactRef(texture.taskId, material), shape_artifact: artifactRef(shape.taskId, shapeMesh) },
    { material_artifact: artifactRef(texture.taskId, material), geometry_artifact: artifactRef(shape.taskId, shapeMesh) },
    { shape_artifact: artifactRef(shape.taskId, shapeMesh) },
    { mesh_glb: artifactRef(shape.taskId, shapeMesh) },
  ])
  const painted = pickArtifact(exported.artifacts, 'mesh_glb')
  if (!painted) throw new Error(`${wanted.model_id} export stage produced no GLB artifact.`)

  const download = await hub3DCall(config, `/tasks/${exported.taskId}/artifacts/${painted.artifact_id}`, { raw: true, timeoutMs: 120000, signal })
  const bytes = Buffer.isBuffer(download) ? download : Buffer.from(download?.data ?? '')
  if (bytes.length < 8) throw new Error('The export download returned no bytes.')
  rmSync(dir, { recursive: true, force: true })
  return { bytes, model: wanted.model_id, filename: painted.filename ?? 'painted.glb', notes }
}

/**
 * Text (and optionally a start image) to video through the hub's video job API:
 * `POST /v1/videos {prompt, model?}` to queue, `GET /v1/videos/<id>` to poll.
 *
 * Verified on firmware 0.1.62/0.1.64 against completed generations: the queue,
 * the poll, `progress` 0-100, the MP4 at `/v1/videos/<id>/content`, and
 * conditioning via the multipart field `input_reference` (which works only on the
 * 1344x768 canvas). The tool still reports exactly what it received if a poll or
 * download does not match, rather than guessing silently.
 */
// Measured on firmware 0.1.62, both rendering 5 s with audio: LTX-2.5-distilled
// took 139 s at 768x512 and 480 s at 1344x768 (46% NPU, loads in 11 s), while
// MiniMax-H3-Turbo took 3603 s at 1344x768 (49% NPU). LTX is 7.5x faster at the
// same resolution, so it is preferred whenever it is installed.
const VIDEO_PREFERENCE = ['Lightricks/LTX-2.5-distilled', 'Pika-Labs/Pika-H3-Flex-Turbo', 'lightx2v/MiniMax-H3-Turbo']
// Each model declares its own canvases, and rejects anything else: LTX renders
// 768x512 or 1344x768, Wan2.2 only 704x1280 or 1280x704 (121 frames at 24 fps).
const VIDEO_CANVASES = {
  'Lightricks/LTX-2.5-distilled': { sizes: [[768, 512], [1344, 768]], default: [768, 512] },
  'Wan-AI/Wan2.2-TI2V-5B-Turbo': { sizes: [[1280, 704], [704, 1280]], default: [1280, 704] },
}
const VIDEO_SIZE_DEFAULTS = Object.fromEntries(
  Object.entries(VIDEO_CANVASES).map(([id, spec]) => [id, { width: spec.default[0], height: spec.default[1] }]),
)

/** Rank installed video models: preferred ids first, slower models after. */
function rankVideoModels(models) {
  const rank = (id) => {
    const i = VIDEO_PREFERENCE.indexOf(id)
    return i < 0 ? VIDEO_PREFERENCE.length : i
  }
  return [...models].sort((a, b) => rank(a.model_id) - rank(b.model_id))
}

async function runTextToVideo(config, { prompt, model = null, image = null, signal, onProgress, seconds = null, width = null, height = null, fps = null, exec = null, force = false }) {
  // Reject impossible requests before touching the device: the canvases declare
  // exactly one duration (5 s, 121 frames, 24 fps), and another length is accepted
  // at submit only to fail later with "LTX frame count is not declared".
  if (seconds !== null && Number(seconds) !== 5) {
    throw new Error(`Only 5-second clips are supported: the device declares one canvas per size (5 s, 121 frames, 24 fps), `
      + `and ${seconds} s fails with "LTX frame count is not declared for this canvas". `
      + 'Get shorter shots from the edit — trim, crossfade and hold — not from the duration.')
  }
  // The video endpoint takes model-specific fields: MiniMax ignores unknown keys
  // and picks its own size, while LTX requires width and height and rejects the
  // request without them ("width must be a positive integer").
  const notes = []
  let chosen = model
  let modelLoaded = null
  const suspendNote = (ids) => notes.push(`Suspended ${ids.join(', ')} — the model running this conversation — to make room; it is restored when the render finishes.`)
  if (!chosen) {
    const picked = await pickVideoModel(config, signal, exec, force, suspendNote)
    chosen = picked.model
    modelLoaded = picked.loaded
    if (modelLoaded?.evicted?.length) notes.push(`The device unloaded ${modelLoaded.evicted.join(', ')} to make room for ${chosen}.`)
  }
  // (an explicitly named model is loaded further down, after the pure argument
  // validation — so a bad canvas is refused even with no device attached)
  // Pure argument validation comes before any device call, so a request the model
  // can never serve is refused even with no device attached.
  // LTX only: conditioning on a start frame kernel-faults on the 768x512 canvas
  // (ERR_KERNEL on the hmm submodel after ~25 minutes) but renders at 1344x768.
  if (image && /ltx/i.test(chosen)) {
    if (width === null || height === null) {
      width = 1344
      height = 768
      notes.push('A start frame defaults to 1344x768: conditioning kernel-faults on the 768x512 canvas.')
    }
    if (Number(width) === 768 && Number(height) === 512) {
      throw new Error('768x512 with a start frame fails after about 25 minutes with a kernel fault (ERR_KERNEL on the hmm submodel). '
        + 'Use the 1344x768 canvas for conditioned renders; 768x512 is only reliable for text-only clips.')
    }
  }
  const canvas = VIDEO_CANVASES[chosen] ?? null
  if (canvas && width !== null && height !== null) {
    const allowed = canvas.sizes.some(([w, h]) => Number(width) === w && Number(height) === h)
    if (!allowed) {
      const list = canvas.sizes.map(([w, h]) => `${w}x${h}`).join(', ')
      throw new Error(`${chosen} only renders ${list} on this firmware: ${width}x${height} is rejected with `
        + '"unsupported frame bucket". Pass one of those, or omit width and height to use its default.')
    }
  }
  const sizeDefault = VIDEO_SIZE_DEFAULTS[chosen] ?? null
  if (sizeDefault && (width === null || height === null)) {
    width = width ?? sizeDefault.width
    height = height ?? sizeDefault.height
    notes.push(`Defaulted to ${width}x${height} for ${chosen}; pass width and height to change it.`)
  }
  // An explicitly named model must still be loaded: it may simply not be running.
  if (model) {
    const running = await deviceModelState(config)
    if (!running.runningIds.includes(chosen)) {
      const installed = (await api(config, '/api/v1/models/'))?.data ?? []
      const meta = installed.find((m) => m.model_id === chosen)
      if (!meta) throw new Error(`${chosen} is not installed on the device. Installed video models: ${installed.filter((m) => m.type === 'Text-to-Video').map((m) => m.model_id).join(', ') || 'none'}.`)
      modelLoaded = await ensureModelLoaded(config, chosen, [], { exec, intent: 'video', force, allowSwap: true, onSuspend: suspendNote })
      if (modelLoaded.state !== 'ready') throw new Error(`Could not load ${chosen}: ${modelLoaded.error ?? 'unknown error'}`)
      if (modelLoaded.evicted?.length) notes.push(`The device unloaded ${modelLoaded.evicted.join(', ')} to make room for ${chosen}.`)
    }
  }
  if (/minimax/i.test(chosen)) {
    notes.push(`${chosen} is about 7.5x slower than Lightricks/LTX-2.5-distilled for the same output; install LTX if you want faster iteration.`)
  }
  const body = { prompt, model: chosen }
  if (seconds !== null) body.seconds = seconds
  if (width !== null) body.width = width
  if (height !== null) body.height = height
  if (fps !== null) body.fps = fps
  let created
  if (image) {
    // Extra fields are rejected by strict validators, so try with the image and
    // fall back to a text-only request that names the image in the prompt.
    // The start frame must be the multipart file field `input_reference`; the
    // device rejects `image` with "unexpected file field 'image'".
    const form = multipartForm({ prompt, model: chosen, ...(width !== null ? { width: String(width), height: String(height), ...(seconds !== null ? { seconds: String(seconds) } : {}) } : {}) }, [{ field: 'input_reference', name: image.name ?? 'start.png', mediaType: image.mediaType ?? 'image/png', data: image.data }])
    try {
      created = await call(config, '/v1/videos', { method: 'POST', host: 'openai.api.tiiny', body: form.body, headers: { 'Content-Type': form.contentType }, signal, timeoutMs: 120000 })
    } catch (error) {
      notes.push(`The video service rejected a start image (${String(error?.message ?? error).slice(0, 120)}); generated from text only.`)
    }
  }
  if (!created) {
    created = await call(config, '/v1/videos', { method: 'POST', host: 'openai.api.tiiny', body, signal, timeoutMs: 120000 })
  }
  const id = created?.id ?? created?.video_id ?? created?.data?.id
  if (!id) throw new Error(`The video service returned no job id: ${JSON.stringify(created).slice(0, 300)}`)
  onProgress?.({ line: `video queued (${id})`, stage: 'video', percent: 0, eta: null })

  const started = Date.now()
  for (;;) {
    if (signal?.aborted) throw new Error('aborted')
    // Measured on this device: MiniMax-H3-Turbo (33B) took about 100 minutes for
    // one short clip. A shorter ceiling kills work that is still progressing.
    if (Date.now() - started > 3 * 60 * 60 * 1000) throw new Error('Video generation timed out after 3 hours.')
    const state = await call(config, `/v1/videos/${id}`, { host: 'openai.api.tiiny', signal, timeoutMs: 30000 })
    const job = state?.data ?? state
    const status = String(job?.status ?? '').toLowerCase()
    const percent = typeof job?.progress === 'number' ? Math.round(job.progress) : null
    onProgress?.({ line: `video ${status || 'running'}${percent === null ? '' : ` ${percent}%`}`, stage: 'video', percent, eta: null })
    if (status === 'failed' || job?.error) {
      const detail = typeof job?.error === 'object' ? (job.error.message ?? JSON.stringify(job.error)) : (job?.error ?? job?.message)
      // Seen on 0.1.62: MiniMax reports ~49% NPU but loads an extra submodel
      // mid-render ("load hmm model failed: UNINITIALIZED(1)") when little else is
      // free, so a device with other models loaded fails partway through.
      const headroom = /hmm model|UNINITIALIZED/i.test(String(detail))
      throw new Error(`Video generation failed at ${percent ?? 0}%: ${detail}`
        + (headroom ? '. The video model needs more free NPU than it advertises; unload other models (tiiny_unload) and retry.' : ''))
    }
    if (status === 'completed' || status === 'succeeded' || job?.url || job?.video_url) {
      const url = job?.url ?? job?.video_url ?? job?.output?.[0]?.url ?? null
      const bytes = await fetchVideoBytes(config, id, job, signal)
      if (!bytes) {
        // Measured on 0.1.62: the job reports completion with full metadata
        // (size, seconds, frames, fps) but no URL, `/v1/videos/<id>/content`
        // then answers video_not_found within seconds, and the listing is empty.
        // The file appears not to be retained by the hub; say exactly that.
        const meta = [job?.seconds && `${job.seconds}s`, job?.size, job?.frames && `${job.frames} frames`, job?.fps && `${job.fps} fps`]
          .filter(Boolean).join(', ')
        // Retrieval does work: `/v1/videos/<id>/content` returns the MP4 and was
        // read minutes after completion. It has also been seen to answer
        // video_not_found for a finished clip, so report the render rather than
        // claiming the file never existed.
        throw new Error(`The video rendered (${meta || 'metadata unavailable'}) but the device did not serve the file `
          + `(/v1/videos/${id}/content did not return bytes). The clip may have expired or been cleared; `
          + `check tiiny_jobs or retry, and note that each retry costs about an hour of NPU.`
        )
      }
      return { bytes, model: job?.model ?? model ?? 'video', filename: job?.filename ?? `video-${id}.mp4`, url, notes }
    }
    await sleep(5000)
  }
}

/**
 * Choose the video model to use: the fastest installed one that is running,
 * else the fastest installed one (loading it), ranked by VIDEO_PREFERENCE rather
 * than by whatever the device happens to list first.
 */
async function pickVideoModel(config, signal, exec = null, force = false, onSuspend = null) {
  const installed = (await api(config, '/api/v1/models/'))?.data ?? []
  const video = installed.filter((m) => m.type === 'Text-to-Video' || (m.capabilities ?? []).includes('Video') || (m.capabilities ?? []).includes('video'))
  if (video.length === 0) {
    throw new Error('No video model is installed. Add one from Settings → Tiiny; Lightricks/LTX-2.5-distilled renders a 5 s clip in about 139 s on this device.')
  }
  const ranked = rankVideoModels(video)
  const state = await deviceModelState(config)
  const running = ranked.find((m) => state.runningIds.includes(m.model_id))
  if (running) return { model: running.model_id, loaded: null }

  // Offline, the conversation's own model shares the NPU. Prefer a video model
  // that fits beside it: Wan2.2 holds 32% where LTX wants 46%, so Wan is the one
  // that can render while the agent keeps thinking.
  const conversation = conversationModel(exec)
  const conversationLoaded = conversation && state.runningIds.includes(conversation)
  let target = ranked[0]
  if (conversationLoaded) {
    const budget = Number(state.npu?.npu_available ?? 100) - VIDEO_CONVERSATION_MARGIN
    const fits = ranked.find((m) => Number(m.npu_usage ?? 0) <= budget)
    if (fits) target = fits
  }
  const loaded = await ensureModelLoaded(config, target.model_id, [], {
    exec, intent: 'video', force, allowSwap: true,
    onSuspend: (ids) => onSuspend?.(ids),
  })
  if (loaded.state !== 'ready') throw new Error(`Could not load ${target.model_id}: ${loaded.error ?? 'unknown error'}`)
  return { model: target.model_id, loaded }
}

/** Download the finished video: hub content route first, then any URL reported. */
async function fetchVideoBytes(config, id, job, signal) {
  const answers = []
  for (const path of [`/v1/videos/${id}/content`, `/v1/videos/${id}/download`]) {
    const attempt = await settle(call(config, path, { host: 'openai.api.tiiny', raw: true, signal, timeoutMs: 180000 }))
    if (attempt.ok && Buffer.isBuffer(attempt.value) && attempt.value.length > 0) return attempt.value
    if (!attempt.ok) answers.push(String(attempt.error).slice(0, 80))
  }
  const url = job?.url ?? job?.video_url ?? job?.output?.[0]?.url
  if (typeof url === 'string' && /^https?:\/\//.test(url)) {
    const attempt = await settle(fetch(url, { signal }).then((r) => (r.ok ? r.arrayBuffer().then((b) => Buffer.from(b)) : null)))
    if (attempt.ok && Buffer.isBuffer(attempt.value)) return attempt.value
  }
  return null
}

/**
 * Music generation on a running music model.
 *
 * No generation has ever completed here. On 0.1.62 the hub had no music route at
 * all; on 0.1.64 `/v1/music`, `/v1/music/generations` and `/v1/audio/generations`
 * exist but answer "No model serving music is loaded" even with a music model
 * running, and the installed `ACE-Music-V1-Flash` cannot launch (`status: error`).
 * Rather than hard-code one guess, the tool tries the endpoints a music runtime
 * plausibly serves, uses the first that answers, and reports which one worked.
 */
async function runMusic(config, { prompt, lyrics = null, model = null, signal, onProgress, format = 'wav', exec = null, force = false }) {
  // Documented endpoint (dev.tiiny.ai, "Music Generation"): POST /music/generate/wav
  // with {model, config: {lyrics, caption}} answering raw audio bytes plus an
  // X-Session-Id header. The route is NOT /v1/music, which is why every guess at
  // it returned "no model serving music".
  const { model: chosen } = await musicInstance(config, model, signal, exec, force)
  const notes = []
  // Music models differ in what they accept. `text2music` (YuE2) requires lyrics
  // and rejects generation_type=bgm; a caption alone is not enough for it. Send
  // what we have and turn the device's own complaint into advice.
  const config_ = {
    caption: String(prompt ?? '').trim(),
    ...(lyrics ? { lyrics: String(lyrics), generation_type: 'mixed' } : {}),
  }
  onProgress?.({ line: `generating with ${chosen} (a song takes several minutes)`, stage: 'music', percent: 0, eta: null })
  // One dropped connection is a network event, not a failed generation. Try twice.
  // Our own HTTP client, not fetch: a song takes minutes and Node's fetch gives up
  // on the body after 300 s ("fetch failed" mid-generation).
  let response = null
  for (let attempt = 1; attempt <= 2; attempt += 1) {
    try {
      response = await call(config, `/v1/music/generate/${format === 'mp3' ? 'mp3' : 'wav'}`, {
        method: 'POST',
        host: 'openai.api.tiiny',
        body: { model: chosen, config: config_ },
        raw: true,
        withResponse: true,
        timeoutMs: 60 * 60 * 1000,
        signal,
      })
      break
    } catch (error) {
      const message = String(error?.message ?? error)
      // The device's own complaint about lyrics is worth translating: this model
      // cannot make an instrumental, and saying so saves the next attempt.
      if (/lyric_text|generation_type is not supported/i.test(message)) {
        throw new Error('This music model needs lyrics: it is a text2music model, and a caption alone is not enough. '
          + 'Pass lyrics="[verse] …\\n[chorus] …" — public-domain words are fine — to generate a song.')
      }
      if (attempt === 2 || !/ETIMEDOUT|ECONNRESET|socket hang up|Cannot reach/i.test(message)) throw error
      notes.push(`The connection dropped mid-generation; retried once (${message.slice(0, 80)}).`)
    }
  }
  const bytes = Buffer.isBuffer(response.body) ? response.body : Buffer.from(response.body ?? '')
  const sessionId = response.headers['x-session-id'] ?? null
  if (sessionId) notes.push(`Session ${sessionId}: download MP3 later with /music/sessions/${sessionId}/download?format=mp3, for about an hour.`)
  const mediaType = format === 'mp3' ? 'audio/mpeg' : 'audio/wav'
  const contentType = String(response.headers['content-type'] ?? '')
  if (!/^(audio\/|application\/octet-stream)/.test(contentType)) {
    notes.push(`Unexpected content type ${contentType || '(none)'}; saved anyway.`)
  }
  const seconds = await audioSeconds(bytes)
  return { bytes, model: chosen, mediaType, sessionId, seconds, notes }
}

/** Duration of an audio buffer, when ffprobe is available. */
async function audioSeconds(bytes) {
  try {
    const out = await runMedia('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=nw=1:nk=1', '-'], { input: bytes })
    const value = parseFloat(String(out).trim())
    return Number.isFinite(value) ? Number(value.toFixed(2)) : null
  } catch { return null }
}

async function musicInstance(config, model, signal, exec = null, force = false) {
  const installed = (await api(config, '/api/v1/models/'))?.data ?? []
  const music = installed.filter((m) => (m.capabilities ?? []).includes('music') || m.type === 'Music Generation')
  if (music.length === 0) throw new Error('No music model is installed. Add one from Settings → Tiiny (for example m-a-p/YuE2-3B).')
  const state = await deviceModelState(config)
  const wanted = model ? music.find((m) => m.model_id === model) : (music.find((m) => state.runningIds.includes(m.model_id)) ?? music[0])
  if (!wanted) throw new Error(`${model} is not an installed music model. Installed: ${music.map((m) => m.model_id).join(', ')}.`)
  const loaded = await ensureModelLoaded(config, wanted.model_id, [], { exec, intent: 'music', force, allowSwap: true })
  if (loaded.state !== 'ready') throw new Error(`Could not load ${wanted.model_id}: ${loaded.error ?? 'unknown error'}`)
  const after = await deviceModelState(config)
  const instance = after.instances.find((i) => i.model_id === wanted.model_id && i.status === 'running')
  if (!instance?.port) throw new Error(`The device reports no running instance port for ${wanted.model_id}.`)
  return { model: wanted.model_id, port: instance.port }
}

/**
 * Turn a text prompt into a textured GLB without a source image. This device has
 * no text-to-3D model (all four in the store are Image-to-3D), so the prompt is
 * rendered by an image model first and the result goes through the same 3D
 * pipeline. The intermediate image is kept and reported.
 */
async function runTextTo3D(config, { prompt, quality, signal, onProgress, exec, model: imageModel = null, threeDModel = null }) {
  onProgress?.({ line: 'rendering the prompt as an image · stage 1/4', stage: 'image', index: 1, total: 4, percent: 0, eta: null })
  const generated = await runImageOperation(config, {
    edit: false,
    model: imageModel,
    signal,
    exec,
    makeBody: (selected) => ({ model: selected, prompt, n: 1 }),
    onProgress: (update) => onProgress?.({ ...update, stage: 'image', index: 1, total: 4 }),
  })
  const notes = [...generated.notes, `Image for the mesh was rendered by ${generated.model} from the prompt.`]

  // Each stage validates its own params: runtime_profile belongs to shape only,
  // and passing it to texture is rejected outright.
  const shapeParams = quality ? { runtime_profile: quality } : {}
  const imageFile = { field: 'image', name: 'prompt.png', mediaType: generated.mediaType, data: generated.bytes }

  const shape = await stageTolerant((options) => hub3DStage(config, options), { stage: 'shape', files: [imageFile], params: shapeParams, signal, onProgress, index: 2, total: 4 }, notes)
  const shapeMesh = pickArtifact(shape.artifacts, 'shape')
  if (!shapeMesh) throw new Error('Hunyuan3D shape stage produced no mesh artifact.')

  const texture = await hub3DStage(config, {
    stage: 'texture', files: [imageFile], refs: { mesh: artifactRef(shape.taskId, shapeMesh) }, params: {}, signal, onProgress, index: 3, total: 4,
  })
  const material = pickArtifact(texture.artifacts, 'material')
  if (!material) throw new Error('Hunyuan3D texture stage produced no material artifact.')

  const exported = await hub3DStage(config, {
    stage: 'export',
    refs: { material_artifact: artifactRef(texture.taskId, material), mesh_glb: artifactRef(shape.taskId, shapeMesh) },
    params: {}, signal, onProgress, index: 4, total: 4,
  })
  const painted = pickArtifact(exported.artifacts, 'mesh_glb')
  if (!painted) throw new Error('Hunyuan3D export stage produced no GLB artifact.')

  const download = await hub3DCall(config, `/tasks/${exported.taskId}/artifacts/${painted.artifact_id}`, { raw: true, timeoutMs: 120000, signal })
  if (!Buffer.isBuffer(download) || download.length === 0) throw new Error('Hunyuan3D export download returned no bytes.')
  const glb = Buffer.isBuffer(download) ? download : Buffer.from(download?.data ?? '')
  if (glb.length < 8) throw new Error('Hunyuan3D export download returned no bytes.')
  return { bytes: glb, model: exported.model ?? 'hunyuan3d', image: generated, filename: painted.filename ?? 'painted.glb', notes }
}

// ---------------------------------------------------------------------------
// Voice: described-voice and cloned-voice speech on the device's speech models
// ---------------------------------------------------------------------------
//
// The device serves every running speech model through one OpenAI-compatible
// front door, `POST /v1/audio/speech` on the management port (Host:
// openai.api.tiiny): `{model, input, voice, instructions?, speed?,
// response_format?}` answered with raw audio bytes. Which TTS models are
// running is read from `GET /v1/models`, a list of the running instances whose
// `supported` lists say which voice-control modes the build can do
// (`Voice Design`, `Voice Clone`).
//
// Voice control modes the device exposes:
//   design    — a natural-language description of the voice (no reference)
//   instruct  — a natural-language style instruction on a preset voice
//   clone     — a reference audio clip
//   custom    — a preset/speaker name
// A described voice is synthesized once and kept at
// <voices>/<slug>/{reference.wav,voice.json}. Later calls name it
// instead of describing it again (either as `voice` or as the clone reference),
// which keeps a character's voice identical across sessions.

const SPEECH_CALL_TIMEOUT_MS = 10 * 60 * 1000
// Where learned voices live. A voice is a learned artifact, so by default it
// belongs with the work that produced it: the session workspace's
// `tiiny-voices/` directory. A user-wide library is opt-in through
// `config.voicesDir` or TIINY_VOICES_DIR, because under the harness file
// sandbox the rest of ~/.local is read-only and a save there fails.
const VOICES_DIR = (process.env.TIINY_VOICES_DIR && process.env.TIINY_VOICES_DIR.trim())
  ? resolve(process.env.TIINY_VOICES_DIR.trim())
  : null
const VOICE_SLUG = /^[a-z0-9][a-z0-9_-]{0,63}$/
const AUDIO_MEDIA_EXTENSIONS = { 'audio/wav': '.wav', 'audio/x-wav': '.wav', 'audio/wave': '.wav', 'audio/mpeg': '.mp3', 'audio/mp3': '.mp3', 'audio/mp4': '.m4a', 'audio/aac': '.m4a', 'audio/flac': '.flac', 'audio/ogg': '.ogg', 'audio/opus': '.opus', 'audio/webm': '.webm' }
const AUDIO_RESPONSE_FORMATS = { wav: 'audio/wav', mp3: 'audio/mpeg', flac: 'audio/flac', ogg: 'audio/ogg', opus: 'audio/opus', aac: 'audio/mp4', m4a: 'audio/mp4', pcm: 'audio/pcm' }

/** Mode weights: lower wins when several models fit, so cloning beats designing a fresh voice. */
const VOICE_MODES = {
  clone: { capability: 'Voice Clone', weight: 1 },
  design: { capability: 'Voice Design', weight: 2 },
  instruct: { capability: 'Custom Voice', weight: 3 },
  preset: { capability: 'Custom Voice', weight: 4 },
}

function normalizeVoiceName(value) {
  return String(value ?? '').trim().toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9_-]/g, '').replace(/-+/g, '-').slice(0, 64)
}

function speechModes(meta) {
  const supported = (meta?.supported ?? []).map((item) => String(item).toLowerCase())
  const modes = []
  if (supported.includes('voice clone')) modes.push('clone')
  if (supported.includes('voice design')) modes.push('design')
  if (supported.includes('custom voice')) modes.push('instruct', 'preset')
  return modes
}

/**
 * Running speech instances, read from the management API's running list (each
 * running model on the device owns a port), so the caller talks to a model
 * instance directly. The voice-control modes come from the instance's own
 * `/v1/models` configuration, which is what the runtime enforces.
 */
async function speechInstances(config, signal) {
  const running = await api(config, '/api/v1/models/running', { signal })
  const list = Array.isArray(running?.instances?.running) ? running.instances.running : []
  // The catalogue is the authored source of a model's voice capabilities; a
  // running record can carry `supported: null` even when the catalogue names the
  // mode (Voice Design, Custom Voice, …).
  const catalog = await settle(api(config, '/api/v1/models/', { signal }))
    .then((r) => (r.ok && Array.isArray(r.value?.data) ? r.value.data : []))
  const catalogById = new Map(catalog.map((m) => [m.model_id ?? m.id, m]))
  const rows = []
  for (const instance of list) {
    if (!instance?.port || instance.status !== 'running') continue
    // Reach the instance's own config two ways, because which one works varies
    // by model and firmware: the instance port directly, or the model's virtual
    // host on the management port (which requires the device token). A port that
    // refuses the connection while the vhost answers is not a missing model.
    let configuration = null
    configuration = await settle(call(config, '/v1/models', { port: instance.port, auth: false, signal, timeoutMs: 8000 }))
      .then((r) => (r.ok ? r.value : null))
    if (!configuration) {
      // The virtual host on the management port reaches the *service*, which can
      // answer with the hub catalogue ({object,data}) rather than the instance's
      // own config. Only accept a body that carries instance config, otherwise
      // the caller would see a model with no capabilities.
      const viaVhost = await settle(call(config, '/v1/models', { port: 80, host: `servicep${instance.port}.api.tiiny`, signal, timeoutMs: 8000 }))
        .then((r) => (r.ok ? r.value : null))
      if (viaVhost && typeof viaVhost === 'object' && (viaVhost.model_config || viaVhost.capabilities)) configuration = viaVhost
    }
    // A model that is running but whose own endpoint is unreachable from here is
    // still a model. Build the row from the device's record so the caller sees
    // it (and can be told why it failed) instead of "nothing is running".
    const unreachable = !configuration || typeof configuration !== 'object'
    if (unreachable) configuration = {}
    const catalogEntry = catalogById.get(instance.model_id) ?? {}
    const supported = (instance.supported && instance.supported.length ? instance.supported : catalogEntry.supported) ?? []
    const modelConfig = configuration.model_config ?? {}
    // A device can run several variants of one model id (design, clone, preset)
    // under the same catalog entry, so capability comes from the instance's own
    // configuration, mapped onto the modes this tool drives.
    const runtime = Array.isArray(configuration.capabilities) ? configuration.capabilities : []
    const nativeType = String(modelConfig.type ?? '')
    const has = (capability) => runtime.includes(capability)
    let modes = []
    if (!nativeType && runtime.length === 0) {
      // No instance config reachable: use what the device's catalogue says about
      // this model, so an unreachable port degrades to the catalog's labels
      // rather than to "no voice control".
      modes = speechModes({ supported })
    } else if (nativeType === 'voice_design' || has('voice_design')) modes = ['design']
    else if (nativeType === 'voice_clone' || has('voice_clone')) modes = ['clone']
    else if (nativeType === 'custom_voice' || has('custom_voice')) modes = ['custom_voice']
    else if (has('instruct') || modelConfig.support_instruct) modes = ['instruct']
    const isSpeech = (instance.capabilities ?? []).includes('voice')
      || /speech|tts/i.test(instance.type ?? '')
      || instance.output === 'Audio'
      || Boolean(configuration.audio_config)
    if (!isSpeech) continue
    // The runtime's own model id is what `/v1/audio/speech` requires as `model`.
    const runtimeId = modelConfig.id ?? configuration.openai_compatible_models?.[0] ?? instance.model_id
    // One catalog id can back several instances; each needs its own row.
    const id = list.filter((other) => other.model_id === instance.model_id).length > 1
      ? `${instance.model_id} (${modes[0] ?? (nativeType || 'port ' + instance.port)})`
      : instance.model_id
    rows.push({
      id,
      model_id: instance.model_id,
      runtimeId,
      display_name: instance.display_name ?? instance.model_id,
      instance_id: instance.instance_id,
      type: instance.type ?? modelConfig.type ?? 'Text-to-Speech',
      supported,
      modes,
      port: instance.port,
      capabilities: configuration.capabilities ?? [],
      sample_rate: configuration.audio_config?.sample_rate ?? modelConfig.sample_rate ?? null,
      speakers: configuration.supported_speakers ?? [],
      languages: configuration.supported_languages ?? [],
      supports_speed: modelConfig.support_speed === true,
      native_type: modelConfig.type ?? null,
    })
  }
  return rows
}

/** Pick the instance for one request: explicit id, else the lightest model that can do the mode. */
function pickSpeechModel(instances, request) {
  const wanted = voiceRequestModes(request)
  if (request.model) {
    const exact = instances.find((m) => m.id === request.model || m.display_name === request.model)
    if (!exact) {
      throw new Error(`${request.model} is not running on the device (running speech models: ${instances.map((m) => m.id).join(', ') || 'none'}). Load it with tiiny_load, or omit model to auto-select.`)
    }
    if (!exact.modes.some((mode) => wanted.includes(mode))) {
      throw new Error(`${exact.id} cannot do a ${request.kind} voice: it supports ${exact.supported.join(', ') || 'no voice control'}. `
        + 'Voice design needs Qwen/Qwen3-TTS-12Hz-1.7B-VoiceDesign; cloning needs Qwen/Qwen3-TTS-12Hz-1.7B-Base or another Voice Clone model.')
    }
    return exact
  }
  const ranked = instances
    .filter((m) => m.modes.some((mode) => wanted.includes(mode)))
    .sort((a, b) => Math.min(...a.modes.map((mode) => VOICE_MODES[mode].weight)) - Math.min(...b.modes.map((mode) => VOICE_MODES[mode].weight)))
  if (ranked.length === 0) {
    const have = instances.map((m) => `${m.id} (${m.modes.join(', ') || 'no voice control'})`).join('; ')
    throw new Error(`No running speech model can do a ${request.kind} voice.${have ? ` Running: ${have}.` : ''} `
      + `${request.kind === 'design' ? 'Qwen/Qwen3-TTS-12Hz-1.7B-VoiceDesign designs new voices; ' : request.kind === 'clone' ? 'Qwen/Qwen3-TTS-12Hz-1.7B-Base clones voices; ' : ''}load one with tiiny_load to use this mode.`)
  }
  return ranked[0]
}

/** Extract `item_0` from an OpenAI-style `{"data":[{...}]}` if the payload was JSON. */
function openAiItem(body) {
  if (body === null || typeof body !== 'object' || Array.isArray(body)) return null
  if (body.error) throw new Error(typeof body.error === 'string' ? body.error : String(body.error.message ?? JSON.stringify(body.error)))
  return Array.isArray(body.data) ? body.data[0] ?? null : null
}

function sniffAudioMediaType(bytes, hint) {
  const head = Buffer.from(bytes.subarray(0, 16))
  const ascii = head.toString('latin1')
  if (ascii.startsWith('RIFF') && ascii.slice(8, 12) === 'WAVE') return 'audio/wav'
  if (ascii.startsWith('ID3')) return 'audio/mpeg'
  if (ascii.slice(0, 4) === 'OggS') return ascii.includes('Opus') ? 'audio/opus' : 'audio/ogg'
  if (ascii.startsWith('fLaC')) return 'audio/flac'
  if (ascii.startsWith('FORM') && ascii.slice(8, 12) === 'AIFF') return 'audio/aiff'
  if (ascii.slice(4, 8) === 'ftyp') return 'audio/mp4'
  if (bytes.length > 1 && bytes[0] === 0xff && (bytes[1] & 0xe0) === 0xe0) return 'audio/mpeg'
  if (ascii.startsWith('\x1aE\xdf\xa3')) return 'audio/webm'
  if (hint && AUDIO_MEDIA_EXTENSIONS[hint.split(';')[0].trim()]) return hint.split(';')[0].trim()
  // Speech models answer WAV by default; a JSON body was already rejected.
  return 'audio/wav'
}

function audioExtension(mediaType) {
  return AUDIO_MEDIA_EXTENSIONS[mediaType] ?? '.wav'
}

/**
 * One `/v1/audio/speech` call, addressed the way the sender can reach the
 * model. The device publishes each running model on its own port under that
 * port's virtual host, and routes all of them through the management port's
 * `openai.api.tiiny` hub; the hub does not recognise every model id (a
 * single-model preset runtime such as Supertonic only answers on its own
 * port), so callers try the instance port first and fall back to the hub.
 * Returns raw bytes plus the response headers.
 */
async function speechTargets(config, instance) {
  // With no instance this is the hub, which renders a described voice without
  // any model being loaded.
  // Order matters. The hub works for chat and speech (and for voice design: it
  // synthesizes from `instructions` with a loaded design model), while an
  // instance port may refuse connections from the caller's network path. Try
  // the hub first and fall back to the instance, so transport reachability no
  // longer decides whether speech works.
  const targets = [{ label: 'hub', host: 'openai.api.tiiny' }]
  if (instance?.port) targets.push({ label: `port ${instance.port}`, port: instance.port, host: `servicep${instance.port}.api.tiiny` })
  return targets
}

async function speechCall(config, instance, body, { signal } = {}) {
  const failures = []
  for (const target of await speechTargets(config, instance)) {
    let response
    try {
      response = await call(config, '/v1/audio/speech', {
        method: 'POST',
        ...(target.port ? { port: target.port } : {}),
        host: target.host,
        // The hub needs the catalogue model id; an instance needs its runtime id.
        body: (() => {
          const model = target.port ? (instance.runtimeId ?? instance.model_id) : (instance?.model_id ?? body.model ?? null)
          return model ? { ...body, model } : { ...body }
        })(),
        raw: true,
        signal,
        timeoutMs: SPEECH_CALL_TIMEOUT_MS,
      })
    } catch (error) {
      const message = String(error?.message ?? error)
      failures.push(`${target.label}: ${message.slice(0, 200)}`)
      // Only a routing/shape rejection is worth another address; a real
      // synthesis failure must surface.
      const routing = /\((404|405|502|503)\)|not found|not loaded|not supported by this host/i.test(message)
      const transport = /ECONNREFUSED|ETIMEDOUT|EHOSTUNREACH|ECONNRESET|timed out|Cannot reach/i.test(message)
      if (routing || transport) continue
      throw error
    }
    if (!Buffer.isBuffer(response)) {
      const item = openAiItem(response)
      const b64 = item?.b64_json ?? item?.audio ?? item?.audio_data
      if (!b64) {
        const error = response?.error ?? response?.message
        const detail = typeof error === 'string' ? error : JSON.stringify(response).slice(0, 300)
        failures.push(`${target.label}: no audio (${detail.slice(0, 200)})`)
        // The address answered; only a routing complaint is worth the hub. A
        // model that failed to synthesize fails the request outright.
        if (!/not found|not loaded|not supported by this host|model field is required/i.test(detail)) {
          throw new Error(`The device could not synthesize speech: ${detail.slice(0, 300)}`)
        }
        continue
      }
      const bytes = Buffer.from(String(b64), 'base64')
      return { bytes, mediaType: sniffAudioMediaType(bytes, null), headers: {} }
    }
    const headers = response.headers ?? {}
    return { bytes: response, mediaType: sniffAudioMediaType(response, headers['x-audio-format'] ?? headers['content-type']), headers }
  }
  throw new Error(`The device did not synthesize speech. ${failures.join(' | ')}`)
}

/**
 * Reject a request that cannot succeed before a background job is created:
 * an unknown preset name, a saved voice without a stored description, or a
 * clone request on firmware that cannot speak a reference clip.
 */
async function validateSpeechRequest(config, request, libraryDir) {
  if (request.kind === 'preset' || request.kind === 'instruct') {
    if (!request.preset || !String(request.preset).trim()) throw new Error('preset is required for a preset voice.')
    const instances = await speechInstances(config).catch(() => [])
    const known = instances.flatMap((m) => m.speakers)
    const saved = savedNames(libraryDir)
    // A model can be preset-capable while its speaker list is unknown (its
    // instance endpoint may be unreachable). Refusing then blocks a working
    // call, so the capability decides and the device validates the name.
    const presetCapable = instances.some((m) => m.modes.includes('preset') || m.modes.includes('custom_voice') || m.modes.includes('instruct'))
    if (!request.model) {
      if (known.length > 0 && !known.includes(request.preset)) {
        throw new Error(`"${request.preset}" is not a preset voice on a running speech model (${known.slice(0, 12).join(', ')}${known.length > 12 ? ', …' : ''}). `
          + `Saved voices: ${saved.join(', ') || 'none'} (pass them as voice=<name>).`)
      }
      if (known.length === 0 && !presetCapable) {
        // Nothing that can speak a preset is running, so the name cannot be
        // checked. Say what a preset is, which model provides them, and that
        // saved voices and design are alternatives.
        const installed = (await settle(api(config, '/api/v1/models/').catch(() => ({ data: [] }))))
          .value?.data?.filter((m) => (m.capabilities ?? []).includes('voice') && (m.supported ?? []).some((x) => /custom voice/i.test(x)))
          .map((m) => m.model_id) ?? []
        throw new Error(`No preset-capable speech model is running, so "${request.preset}" cannot be checked. `
          + `Presets come from a Custom Voice model${installed.length ? ` (installed: ${installed.join(', ')}; load one with tiiny_load)` : ''}; `
          + 'for example F1-F5 and M1-M5 on Supertonic. '
          + `Saved voices you can use instead: ${saved.join(', ') || 'none'} (pass them as voice=<slug>), `
          + 'or describe a new voice with describe="…".')
      }
    }
    return
  }
  if (request.kind === 'design') {
    if (!request.description) throw new Error('A voice needs a description (describe=...) to be designed.')
    if (request.savedVoice && !request.description) {
      throw new Error(`The saved voice "${request.savedVoice.slug}" has no stored description, so it cannot be re-rendered. Describe the voice and save it again.`)
    }
    return
  }
  if (request.kind === 'clone') {
    throw new Error('This device cannot clone a voice from a reference clip: no installable speech model exposes reference-audio cloning '
      + '(a clip in `voice` is rejected as an unsupported speaker). Use a described voice (describe=...) or a preset instead.')
  }
}

/** Read a reference audio file and normalise it for the speech model with ffmpeg. */
async function prepareReference(dir, sourcePath, signal) {
  let source
  try {
    source = readFileSync(sourcePath)
  } catch (error) {
    throw new Error(`Cannot read reference audio "${sourcePath}": ${error?.message ?? error}`)
  }
  if (source.length === 0) throw new Error(`Reference audio "${sourcePath}" is empty.`)
  const out = join(dir, 'reference.wav')
  // 24 kHz mono 16-bit PCM: what zero-shot clone models are trained on, and
  // small enough to keep in the saved voice folder.
  await runMedia('ffmpeg', ['-y', '-i', sourcePath, '-ac', '1', '-ar', '24000', '-c:a', 'pcm_s16le', out], { signal, timeoutMs: 120000 })
  const seconds = await mediaDuration(out)
  if (!(seconds >= 0.5)) throw new Error(`Reference audio "${sourcePath}" is too short to clone (${seconds.toFixed(2)}s).`)
  return { path: out, seconds }
}

/**
 * The voice library directory for one caller. Plugins see the config they were
 * loaded with, so the root comes from the host instance (registered config ->
 * TIINY_VOICES_DIR); speech calls pass the session workspace so a conversation
 * keeps its voices with its own work.
 */
function voiceDirFor(root) {
  const resolved = root ?? VOICES_DIR
  return resolved ?? join(process.cwd(), 'tiiny-voices')
}

/** Every voice in one library (or all libraries, when no root is named). */
function readVoiceLibrary(root) {
  const dirs = root === undefined && !VOICES_DIR ? [...voiceRoots()] : [voiceDirFor(root)]
  const voices = []
  for (const dir of dirs) {
    let entries = []
    try {
      entries = readdirSync(dir, { withFileTypes: true }).filter((entry) => entry.isDirectory() && entry.name !== 'renders').map((entry) => entry.name)
    } catch {
      continue
    }
    for (const slug of entries) {
      try {
        const meta = JSON.parse(readFileSync(join(dir, slug, 'voice.json'), 'utf8'))
        const reference = join(dir, slug, 'reference.wav')
        if (!existsSync(reference)) continue
        voices.push({ slug, reference, ...meta, dir })
      } catch { /* an unreadable entry is skipped, never fatal */ }
    }
  }
  return voices.sort((a, b) => a.slug.localeCompare(b.slug))
}

/** Known library roots: the configured one, the old user-wide location, and cwd. */
function voiceRoots() {
  return new Set([voiceDirFor()])
}

function findVoice(name, root) {
  const slug = normalizeVoiceName(name)
  if (!VOICE_SLUG.test(slug)) return null
  return readVoiceLibrary(root).find((voice) => voice.slug === slug) ?? null
}

function savedNames(root) {
  return readVoiceLibrary(root).map((voice) => voice.slug)
}

function formatVoiceLibrary(voices) {
  if (voices.length === 0) return 'No saved voices yet. tiiny_speech_design name="..." describes a voice and saves it for reuse by name.'
  const lines = [`Saved voices (${voices.length}):`]
  for (const voice of voices) {
    lines.push(`- ${voice.slug}${voice.description ? ` — ${voice.description}` : ''}${voice.createdAt ? ` (${String(voice.createdAt).slice(0, 10)})` : ''}`)
  }
  return lines.join('\n')
}

/**
 * Resolve how one call should produce a voice:
 *   { kind: 'design', model?, description }    a new voice from a description
 *   { kind: 'clone', model?, reference, name } an existing audio clip
 *   { kind: 'preset'|'instruct', model?, preset, instruction }
 * A saved voice named in `voice` resolves to its stored reference clip, so it
 * is reproduced exactly instead of redescribed.
 */
function resolveVoiceRequest(args, root = null) {
  let describe = String(args.describe ?? '').trim() || null
  let preset = String(args.preset ?? '').trim() || null
  const instruction = String(args.instructions ?? '').trim() || null
  const named = args.voice ? String(args.voice).trim() : null
  let reference = args.reference_path ? String(args.reference_path).trim() : null
  let name = args.name ? normalizeVoiceName(args.name) : null
  let savedVoice = null
  if (named && !describe && !preset && !reference) {
    const saved = findVoice(named, root ?? undefined)
    if (saved) {
      savedVoice = saved
      describe = saved.description ?? null
      name = name ?? saved.slug
    } else if (VOICE_SLUG.test(normalizeVoiceName(named))) {
      const available = savedNames(root).join(', ') || 'none'
      throw new Error(`No saved voice named "${named}". Saved voices: ${available}. `
        + 'To use a voice the model ships instead, pass it as preset=<name> (list them with tiiny_speech_voices).')
    } else {
      preset = named
    }
  }
  if (describe && reference) throw new Error('describe and reference_path describe two different voices; pass one.')
  if (name && !VOICE_SLUG.test(name)) throw new Error('name must be lowercase letters, digits, dashes, or underscores.')
  if (reference) return { kind: 'clone', model: args.model ?? null, reference, name: name ?? null, description: describe }
  if (describe) return { kind: 'design', model: args.model ?? null, description: describe, name: name ?? null, savedVoice }
  if (preset && instruction) return { kind: 'instruct', model: args.model ?? null, preset, instruction }
  if (preset) return { kind: 'preset', model: args.model ?? null, preset }
  return null
}

/**
 * Which speech-mode names satisfy a request. "custom_voice" is what the
 * device's own runtime reports for preset-speaker synthesis; "preset" and
 * "instruct" describe how the tool uses it.
 */
function voiceRequestModes(request) {
  if (request.kind === 'clone') return ['clone']
  if (request.kind === 'design') return ['design']
  return ['custom_voice', 'preset', 'instruct']
}

/**
 * Synthesize one request on a running instance. Design mode sends the
 * description as `instructions` with no speaker; clone mode sends the
 * reference clip as base64 in `voice`; preset/instruct send the speaker name
 * plus, for instruct, the style instruction.
 */
async function synthesize(config, instance, request, { dir, signal, onProgress }) {
  const notes = []
  const body = { input: request.text, response_format: request.format }
  if (request.speed !== undefined && instance.supports_speed) body.speed = request.speed
  else if (request.speed !== undefined) notes.push(`${instance.id} reports no speed control, and the device applies none (a speed value is accepted but ignored), so the speech is at the model's natural pace.`)
  if (request.kind === 'clone') {
    // A request carrying a reference clip cannot be synthesized from that clip
    // on this runtime: the speech API's only speaker input is `voice`, and a
    // clip or base64 string in it is rejected ("Unsupported speaker: ...",
    // "custom_voice is not supported"). The clip is kept as the recorded
    // reference for the voice, but the request is refused instead of quietly
    // speaking it in some other voice.
    const reference = await prepareReference(dir, request.reference, signal)
    const subject = request.referencePath ? 'the saved voice' : `the reference clip (${reference.seconds.toFixed(1)}s)`
    throw new Error(`This device cannot clone a voice from ${subject}: no installable speech model exposes reference-audio cloning `
      + '(every Voice Clone model answers "custom_voice is not supported by this model", and a clip in `voice` is rejected as an unsupported speaker). '
      + (request.description ? 'It was designed from the description so it can be reused later. ' : '')
      + `To speak now, use a described voice (tiiny_speech_design describe=...) or a preset voice (tiiny_speech preset=...).`)
  } else if (request.kind === 'design') {
    body.instructions = request.description
  } else {
    if (instance.speakers.length && request.preset && !instance.speakers.includes(request.preset)) {
      const names = savedNames(request.libraryDir)
      throw new Error(`"${request.preset}" is not a voice on ${instance.id}. Known presets: ${instance.speakers.join(', ')}${names.length ? `. Saved voices: ${names.join(', ')} (pass them as voice=<name>)` : ''}.`)
    }
    body.voice = request.preset
    if (request.kind === 'instruct') body.instructions = request.instruction
  }
  onProgress?.({ line: `speaking with ${instance.display_name} (${request.kind}, ${instance.port})` })
  let result
  try {
    result = await speechCall(config, instance, body, { signal })
  } catch (error) {
    // The device owns the speaker list; when it rejects a name, say how to find
    // the valid ones rather than leaving the raw 400 alone.
    if (/Unsupported speaker/i.test(String(error?.message ?? error))) {
      const known = instance.speakers?.length ? ` Known presets: ${instance.speakers.join(', ')}.` : ''
      const detail = String(error.message).replace(/^[^:]*:\s*/, '')
      throw new Error(`${detail}${known} List what this model accepts with tiiny_speech_voices, or describe a new voice with describe="…".`)
    }
    throw error
  }
  if (/audio\/pcm|audio\/l16/.test(result.mediaType)) {
    notes.push('The device returned headerless PCM; convert it before players accept it.')
  }
  return { ...result, instance, model: instance.id, notes }
}

/** Save a rendered WAV as a reusable voice under <voices>/<slug>. */
async function saveVoice(dir, { name, describe, model, format, bytes }, libraryDir) {
  const root = voiceDirFor(libraryDir)
  const previous = readVoiceLibrary(root).find((voice) => voice.slug === name) ?? null
  const folder = join(root, name)
  // The library may sit outside the workspace; create the whole chain, or the
  // first save fails with ENOENT on a fresh machine.
  mkdirSync(folder, { recursive: true })
  const source = join(dir, 'designed.wav')
  writeFileSync(source, bytes)
  const prepared = await prepareReference(dir, source, undefined)
  const target = join(folder, 'reference.wav')
  await runMedia('ffmpeg', ['-y', '-i', prepared.path, '-ac', '1', '-ar', '24000', '-c:a', 'pcm_s16le', target], { timeoutMs: 120000 })
  const meta = { slug: name, description: describe, model, format, seconds: Number(prepared.seconds.toFixed(2)), createdAt: new Date().toISOString() }
  writeFileSync(join(folder, 'voice.json'), `${JSON.stringify(meta, null, 2)}\n`)
  return { meta, target, previous, folder }
}

/** Whether the device can speak a described voice (a voice-design model is running or installed). */
async function voiceDesignAvailable(config) {
  const instances = await speechInstances(config)
  if (instances.some((meta) => meta.modes.includes('design'))) return true
  const installed = await api(config, '/api/v1/models/').catch(() => ({ data: [] }))
  return (installed?.data ?? []).some((meta) => speechModes(meta).includes('design'))
}

// The Tiiny is a shared device: other agents and the user's own model picks use
// the same NPU. Speech therefore prefers a TTS model that is already running and
// only starts one when the device has none, so a voice request never evicts
// another agent's image or chat model just to warm up its own.

/** Running speech models, else a loaded-but-not-ready speech model, else null. */
async function readySpeechState(config, signal) {
  const instances = await speechInstances(config, signal)
  if (instances.length > 0) {
    return { running: instances, pending: null, voiceDesignReady: instances.some((m) => m.modes.includes('design')) }
  }
  const running = await api(config, '/api/v1/models/running', { signal }).catch(() => ({}))
  const pending = (running?.pending ?? []).find((id) => /speech|tts/i.test(id)) ?? running?.pending?.[0] ?? null
  return { running: [], pending: pending ?? null, voiceDesignReady: false }
}

/**
 * Render a described voice. A running voice-design instance is used when there
 * is one; a design never falls back to a preset model.
 * hub ignores any extra `voice` field, so it is only sent to a real design
 * instance, never used to fall back onto a preset voice.
 */
async function renderDescribedVoice(config, request, { signal, onProgress, instance }) {
  if (!instance) {
    throw new Error('A described voice needs a running voice-design model (Qwen/Qwen3-TTS-12Hz-1.7B-VoiceDesign); '
      + 'none is responding right now. The device hub cannot render a design without one. Try again once it is loaded and answering.')
  }
  onProgress?.({ line: `designing the voice with ${instance.display_name}` })
  const result = await speechCall(config, instance, { input: request.text, instructions: request.description, response_format: request.format }, { signal })
  return { ...result, notes: [], instance }
}

/** Is anything at all loaded on the device (so warming up a TTS model would evict it)? */
async function deviceIsBusy(config) {
  const npu = await api(config, '/api/v1/models/npu/status').catch(() => null)
  return (npu?.models ?? []).length > 0
}

/**
 * Make sure at least one speech model is running without disturbing models that
 * already occupy the NPU. A downloaded speech model is loaded only on an idle
 * device; on a busy device the request fails with an explanation instead of
 * evicting someone else's model. `force: true` (the shared-device override)
 * loads regardless and reports what had to go.
 */
async function prepareSpeechDevice(config, request, { signal, onProgress, force = false, exec = null }) {
  const state = await readySpeechState(config, signal)
  if (state.running.length > 0) {
    const picked = pickSpeechModel(state.running, request)
    return { instance: picked, evicted: [], notes: [] }
  }
  if (!force && (await deviceIsBusy(config))) {
    throw new Error('No speech model is running, and the Tiiny is busy with other models (it is a shared device), so ' +
      'loading a speech model would evict whatever another agent or the user has loaded. '
      + 'Load a speech model yourself when it is convenient (tiiny_load "Supertone/supertonic-3" for presets, or ' +
      '"Qwen/Qwen3-TTS-12Hz-1.7B-VoiceDesign" for described voices), or pass force: true to load one and evict the current models.')
  }
  if (state.pending) {
    throw new Error(`${state.pending} is already being loaded on the Tiiny; retry once the device reports it running.`)
  }
  const wanted = voiceRequestModes(request)
  const catalogue = request.model
    ? [{ id: request.model, model_id: request.model, modes: ['design', 'clone', 'custom_voice'] }]
    : await downloadedSpeechModels(config, wanted)
  const failures = []
  for (const meta of catalogue) {
    onProgress?.({ line: `loading ${meta.display_name ?? meta.id} on an idle device` })
    const loaded = await ensureModelLoaded(config, meta.model_id, [], { exec, intent: 'speech' })
    if (loaded.state !== 'ready') {
      failures.push(`${meta.model_id}: ${loaded.error ?? 'could not be loaded'}`)
      continue
    }
    const after = await speechInstances(config, signal)
    const instance = after.find((row) => row.model_id === meta.model_id) ?? after[0]
    if (!instance) {
      failures.push(`${meta.model_id}: loaded but the speech endpoint does not list it`)
      continue
    }
    const evicted = loaded.evicted ?? []
    return { instance, evicted, notes: evicted.length ? [`The device unloaded ${evicted.join(', ')} to make room for ${meta.model_id}.`] : [] }
  }
  throw new Error(`No speech model could be started. ${failures.join(' | ') || 'None is downloaded on the device.'}`)
}

/** Downloaded speech models that can do one of the wanted modes, best-ranked first. */
async function downloadedSpeechModels(config, wanted) {
  const installed = (await api(config, '/api/v1/models/'))?.data ?? []
  const speech = installed.filter((m) => (m.capabilities ?? []).includes('voice'))
  const capable = speech.filter((m) => speechModes(m).some((mode) => {
    if (mode === 'design') return wanted.includes('design')
    if (mode === 'clone') return wanted.includes('clone')
    return wanted.includes('custom_voice') || wanted.includes('preset')
  }))
  const listed = await settle(api(config, '/api/v1/models/online_models'))
  const online = listed.ok && Array.isArray(listed.value) ? listed.value : []
  if (capable.length > 0) {
    return capable.sort((a, b) => Math.min(...speechModes(a).map((m) => VOICE_MODES[m].weight ?? 9)) - Math.min(...speechModes(b).map((m) => VOICE_MODES[m].weight ?? 9)))
  }
  const suggestion = online.find((m) => (m.capabilities ?? []).includes('voice') && speechModes(m).some((mode) => wanted.includes(mode)))
  const fallback = wanted.includes('design') ? 'Qwen/Qwen3-TTS-12Hz-1.7B-VoiceDesign' : wanted.includes('preset') || wanted.includes('custom_voice') ? 'Supertone/supertonic-3' : 'Qwen/Qwen3-TTS-12Hz-1.7B-VoiceDesign'
  const pick = suggestion?.fullname ?? suggestion?.name ?? fallback
  throw new Error(`No downloaded speech model does this kind of voice. Install ${pick} from Settings → Tiiny, or \`tiiny download ${pick}\`, then retry.`)
}

// --- Speech tool surface: args, results, notes ------------------------------

const SPEECH_ARGS = {
  model: { type: 'string', description: 'Running speech model id (see tiiny_models view=running). Omit to auto-select one that can do the requested voice; a downloaded one is loaded, and its load can evict other models.' },
  format: { type: 'string', enum: ['wav', 'mp3', 'flac', 'ogg'], description: 'Audio file format (default wav).' },
  speed: { type: 'number', description: 'Playback speed multiplier (0.5-2.0). Supertonic honors it; the Qwen3 TTS runtimes accept it but ignore it, and the result notes say so.' },
  save_path: { type: 'string', description: 'Where to save the audio. Omit for tiiny-voices/ under the session working directory.' },
  background: { type: 'boolean', description: 'Default true: start a harness background job and return its id at once, then collect it with tiiny_jobs <id> or the completion notice. A first call that must load a speech model can take minutes, so keep the default unless the model is already running. Pass false only for an already-running model: then this call waits and returns the file in the result.' },
  force: { type: 'boolean', description: 'The Tiiny is shared: a speech model is only loaded when the NPU is otherwise idle (a running one is used as-is), so another agent\'s models are not evicted. Set force: true to load a speech model anyway and evict the current models (they are reported).' },
}

function speechResultSchema() {
  return {
    type: 'object',
    additionalProperties: false,
    required: ['status', 'notes'],
    properties: {
      status: { type: 'string', description: '"running" for a background job, otherwise "completed".' },
      jobId: { type: 'string', description: 'Background job id, when the run is asynchronous.' },
      path: { type: 'string', description: 'Absolute path of the saved audio file.' },
      model: { type: 'string', description: 'Device speech model that spoke.' },
      mode: { type: 'string', description: 'design, clone, preset, or instruct.' },
      voice: { type: 'string', description: 'Saved voice name, when the voice is reused by name.' },
      seconds: { type: 'number', description: 'Audio duration in seconds.' },
      mediaType: { type: 'string' },
      bytes: { type: 'integer' },
      text: { type: 'string', description: 'The text that was spoken.' },
      notes: { type: 'array', items: { type: 'string' } },
    },
  }
}

function renderSpeechResult(value) {
  if (value.status === 'running') {
    return [{
      type: 'text',
      text: [
        `<job>${value.jobId}</job>`,
        '<status>running</status>',
        '<content>The speech is being synthesized in the background. The job announces the saved path when it completes; progress appears in the Waiting on Tiiny card and the Jobs list.</content>',
        ...(value.notes ?? []).map((note) => `<note>${note}</note>`),
      ].join('\n'),
    }]
  }
  const lines = [
    `<path>${value.path}</path>`,
    '<type>audio</type>',
    `<model>${value.model}</model>`,
    `<voice-mode>${value.mode}</voice-mode>`,
    ...(value.voice ? [`<voice>${value.voice}</voice>`] : []),
    `<content>${value.mediaType} audio, ${Number(value.seconds ?? 0).toFixed(1)}s, ${value.bytes} bytes</content>`,
  ]
  for (const note of value.notes ?? []) lines.push(`<note>${note}</note>`)
  return [{ type: 'text', text: lines.join('\n') }]
}

function validateSpeechArgs(args) {
  const format = args.format === undefined ? 'wav' : String(args.format).toLowerCase()
  if (!['wav', 'mp3', 'flac', 'ogg'].includes(format)) throw new Error('format must be wav, mp3, flac, or ogg.')
  let speed
  if (args.speed !== undefined) {
    speed = Number(args.speed)
    if (!Number.isFinite(speed) || speed < 0.5 || speed > 2) throw new Error('speed must be a number between 0.5 and 2.0.')
  }
  return { format, speed }
}

/** Save the audio under tiiny-voices/ (or save_path) and report its duration. */
async function finishSpeech(child, exec, result, { text, mode, savePath, hostDir = null }) {
  const stamp = new Date().toISOString().replace(/[:.]/g, '-')
  let target
  if (hostDir) {
    // Callers without an agent session (Settings → Tiiny voice studio) get a
    // host-owned folder; it is not in the workspace, so the client reads it
    // through the plugin's own /files route.
    target = join(hostDir, `tiiny-voice-${stamp}${audioExtension(result.mediaType)}`)
  } else {
    // A conversation resolves its own session working directory; a headless
    // run has none and writes under the directory the engine was given.
    const cwd = await child.workingDirectory.ensure(exec.agent ?? null, exec.signal)
    target = savePath
      ? resolve(cwd, String(savePath))
      : join(cwd, 'tiiny-voices', `tiiny-voice-${stamp}${audioExtension(result.mediaType)}`)
  }
  mkdirSync(dirname(target), { recursive: true })
  const notes = [...(result.notes ?? [])]
  writeFileSync(target, result.bytes)
  let seconds = 0
  try {
    seconds = await mediaDuration(target)
  } catch { /* ffprobe is best effort; the file is already saved */ }
  let savedName
  if (seconds > 0) {
    try {
      const measured = await runMedia('ffprobe', ['-v', 'error', '-select_streams', 'a:0', '-show_entries', 'stream=sample_rate,channels', '-of', 'default=nw=1:nk=1', target])
      const [rate, channels] = measured.trim().split('\n').map((line) => Number(line.split('=').pop()))
      if (Number.isFinite(rate) && rate > 0) notes.push(`Output: ${rate} Hz, ${channels || 1} channel${(channels || 1) === 1 ? '' : 's'}.`)
    } catch { /* format details are a nicety */ }
  }
  if (!(seconds > 0)) notes.push('The duration could not be measured on the host (ffprobe is missing or the format is unusual).')
  return {
    status: 'completed',
    path: target,
    model: result.model,
    mode,
    // The voice that was applied: a saved one just written or a reused saved
    // voice named on the request (recorded as savedVoice by the resolver).
    ...((savedName = result.voice?.slug ?? result.savedVoice?.slug ?? null) ? { voice: savedName } : {}),
    seconds: Number(seconds.toFixed(2)),
    mediaType: result.mediaType,
    bytes: result.bytes.length,
    text,
    notes,
  }
}

/** Short, natural text used to render a new voice once before it speaks the user's text. */
function nameSampleText(text) {
  const firstSentence = String(text).split(/(?<=[.!?])\s+/)[0] ?? ''
  const sample = firstSentence.length >= 40 ? firstSentence : `${text} This voice was designed on the Tiiny Pocket.`
  return sample.length > 320 ? `${sample.slice(0, 317)}...` : sample
}

/**
 * Speak the text and save it: inline when background is false, otherwise as a
 * Tiiny background job whose completion notice carries the saved path.
 */
async function runSpeechTool(child, exec, config, { request, args, kind, label, hostDir = null }) {
  if (!request) {
    throw new Error('Choose a voice: reference_path (clone a clip), voice=<name> (saved voice), preset (built-in voice), instructions (style on a preset), or use tiiny_speech_design (describe a new voice).')
  }
  const { format, speed } = validateSpeechArgs({
    format: args.format ?? (config.speech && config.speech.format) ?? 'wav',
    speed: args.speed ?? (config.speech && config.speech.speed),
  })
  const force = args.force === true
  // Saved voices live with the caller's workspace; a headless caller uses the
  // configured store or the working directory (see voiceDirFor).
  const libraryDir = request.libraryDir ?? await conversationVoiceLibrary(child, exec, config)
  // Everything that can be checked without touching the device is checked
  // here, so a typo fails the tool call instead of becoming a failed job.
  await validateSpeechRequest(config, request, libraryDir)

  const speakOnce = async ({ signal, onProgress }) => {
    const dir = mediaTemp()
    try {
      const base = { ...request, text: request.text, format, speed, libraryDir }
      // Shared device: a running speech model is used as-is; a model is loaded
      // only on an otherwise idle device (see prepareSpeechDevice).
      let ready = null
      if (base.kind !== 'clone' && !force) {
        ready = await readySpeechState(config, signal)
        if (ready.running.length === 0) ready = await prepareSpeechDevice(config, base, { signal, onProgress, exec })
      }
      // Pick the running instance for this request. A described voice needs a
      // design instance and a preset needs a preset-capable one; nothing is
      // ever borrowed from the wrong kind of model.
      let instance = null
      if (base.kind !== 'clone') {
        const candidates = ready?.running?.length ? ready.running : await speechInstances(config, signal)
        instance = pickSpeechModel(candidates, base)
      }

      let result
      if (base.kind === 'design') {
        if (base.savedVoice) onProgress?.({ line: `re-playing the saved voice "${base.savedVoice.slug}"` })
        const raw = await renderDescribedVoice(config, base, { signal, onProgress, instance })
        result = { ...raw, model: instance.id }
        const keepName = base.name && !base.savedVoice ? base.name : null
        if (keepName) {
          const kept = await saveVoice(dir, { name: keepName, describe: base.description, model: result.model, format: result.mediaType, bytes: result.bytes }, libraryDir)
          result.notes.push(kept.previous
            ? `Replaced the saved voice "${keepName}" (it was: ${kept.previous.description ?? 'no description'}).`
            : `Saved the voice as "${keepName}" in ${kept.folder}; reuse it later with voice: "${keepName}".`)
          result.voice = kept.meta
        } else if (base.savedVoice) {
          result.voice = base.savedVoice
          result.notes.unshift(`"${base.savedVoice.slug}" is a saved voice: re-rendered from its stored description, so it matches the saved voice.`)
        } else {
          result.notes.push('Not saved as a named voice: pass name to keep this voice for later reuse.')
        }
      } else {
        // A clone request carries a reference clip this firmware cannot speak;
        // synthesize refuses it with the explanation.
        result = await synthesize(config, instance, base, { dir, signal, onProgress })
      }
      // Loading a speech model may evict the conversation's own chat model.
      const restored = await restoreChatModel(config, exec)
      if (restored) result.notes.push(restored)
      return await finishSpeech(child, exec, result, { text: base.text, mode: base.kind, savePath: args.save_path, hostDir })
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  }
  if (args.background === false || hostDir) return await speakOnce({ signal: exec.signal ?? undefined, onProgress: null })
  const jobId = startTiinyJob(child, exec, {
    kind,
    label,
    sessionId: exec.agent?.id,
    work: async (context) => {
      const finished = await speakOnce(context)
      // The job result is what tiiny_jobs and job_output show after completion.
      return `Audio saved [${finished.mode}${finished.voice ? `, voice ${finished.voice}` : ''}]: ${finished.path}`
    },
  })
  return { status: 'running', jobId, notes: ['Saved under tiiny-voices/ unless save_path was given.'] }
}


// ---------------------------------------------------------------------------
// Vector & motion studio: host-side deterministic media tools
// ---------------------------------------------------------------------------

async function runMedia(bin, args, { timeoutMs = 120000, signal, maxBuffer = 32 * 1024 * 1024, input } = {}) {
  try {
    // `execFile` has no stdin option; a child with an inherited pipe receives
    // the bytes and is closed when they are written.
    // execFile has no stdin option, so a child that needs bytes gets a manual
    // pipe; when the caller has no abort signal, spawn would reject the option.
    const child = input === undefined ? null : spawn(bin, args, { stdio: ['pipe', 'pipe', 'pipe'], ...(signal ? { signal } : {}) })
    const { stdout } = child
      ? await new Promise((resolve, reject) => {
        let out = ''
        let err = ''
        child.stdout.on('data', (chunk) => { out += chunk })
        child.stderr.on('data', (chunk) => { if (err.length < 8192) err += chunk })
        child.on('error', reject)
        child.on('close', (code) => (code === 0 ? resolve({ stdout: out }) : reject(Object.assign(new Error(`exit ${code}`), { stderr: err }))))
        child.stdin.on('error', () => { /* the child may close stdin early */ })
        child.stdin.end(input)
      })
      : await execFileAsync(bin, args, { timeout: timeoutMs, signal, maxBuffer })
    return stdout
  } catch (error) {
    const detail = `${error?.stderr ?? ''}`.trim() || error?.message || String(error)
    throw new Error(`${bin} failed: ${detail.slice(0, 300)}`)
  }
}

function mediaTemp() {
  return mkdtempSync(join(tmpdir(), 'tiiny-media-'))
}

async function rasterizeSvg(svgPath, pngPath, width, signal) {
  await runMedia('rsvg-convert', ['-w', String(width), '-o', pngPath, svgPath], { signal })
}

async function pngSize(path) {
  const out = await runMedia('magick', ['identify', '-format', '%w %h', path])
  const [width, height] = out.trim().split(/\s+/).map(Number)
  return { width, height }
}

async function mediaDuration(path) {
  const out = await runMedia('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=nw=1:nk=1', path])
  return parseFloat(out.trim()) || 0
}

/** Append raster previews to the conversation as logged image messages. */
async function deferMediaPreview(child, exec, items, caption) {
  const attachments = child.get('attachments')
  if (!attachments || typeof exec.deferContext !== 'function' || items.length === 0) return
  const blocks = []
  for (const item of items) {
    try {
      const ref = await attachments.saveImage({ data: item.data, mediaType: item.mediaType, name: item.name ?? 'preview.png' })
      blocks.push({
        type: 'image',
        attachment: {
          attachmentId: ref.attachmentId,
          mediaType: ref.mediaType,
          bytes: ref.bytes,
          width: ref.width,
          height: ref.height,
          ...(ref.name === undefined ? {} : { name: ref.name }),
        },
      })
    } catch { /* preview is best effort */ }
  }
  if (blocks.length === 0) return
  exec.deferContext({
    id: randomUUID(),
    role: 'user',
    content: [{ type: 'text', text: caption }, ...blocks],
    source: { kind: 'user' },
  })
}

function escapeXml(value) {
  return String(value).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
}

/**
 * Find the end of a start tag, respecting quoted attribute values.
 *
 * A plain `[^>]*` scan (the previous implementation) stops at the first `>` even
 * when it sits inside an attribute value such as `data-x="a > b"`, which
 * truncated the tag and emitted malformed SVG. Returns the index just past the
 * closing `>`, or -1.
 */
function startTagEnd(svg, from) {
  let quote = null
  for (let i = from; i < svg.length; i++) {
    const ch = svg[i]
    if (quote) {
      if (ch === quote) quote = null
    } else if (ch === '"' || ch === "'") {
      quote = ch
    } else if (ch === '>') {
      return i + 1
    }
  }
  return -1
}

/** True when a tag sits inside a non-rendering container such as <defs>. */
function insideDefsBefore(svg, index) {
  const head = svg.slice(0, index)
  const open = (head.match(/<defs\b/gi) ?? []).length
  const close = (head.match(/<\/defs\s*>/gi) ?? []).length
  return open > close
}

const SVG_ATTR_RE = /([a-zA-Z_:][-a-zA-Z0-9_:.]*)\s*=\s*("([^"]*)"|'([^']*)')/g

function parseSvgAttrs(source) {
  const attrs = {}
  let attr
  SVG_ATTR_RE.lastIndex = 0
  while ((attr = SVG_ATTR_RE.exec(source)) !== null) attrs[attr[1]] = attr[3] ?? attr[4] ?? ''
  return attrs
}

/**
 * Locate one element by id and parse its attributes.
 *
 * Scans start tags in document order with quote- and comment-awareness and
 * prefers an element outside <defs>, so a same-id template inside <defs> no
 * longer shadows the drawable element further down the document.
 */
function findSvgElement(svg, id) {
  const target = String(id)
  const startRe = /<!--[\s\S]*?-->|<([a-zA-Z][a-zA-Z0-9:_-]*)/g
  let fallback = null
  let match
  while ((match = startRe.exec(svg)) !== null) {
    if (match[1] === undefined) continue
    const end = startTagEnd(svg, match.index)
    if (end === -1) break
    const raw = svg.slice(match.index, end)
    const attrs = parseSvgAttrs(raw.slice(match[1].length + 1))
    if (attrs.id !== target) {
      startRe.lastIndex = end
      continue
    }
    const element = {
      tag: match[1],
      attrs,
      raw,
      index: match.index,
      selfClosing: /\/\s*>$/.test(raw),
      inDefs: insideDefsBefore(svg, match.index),
    }
    if (!element.inDefs) return element
    fallback ??= element
    startRe.lastIndex = end
  }
  return fallback
}

/** Every id that appears in the document, for actionable "no such id" errors. */
function svgElementIds(svg) {
  const ids = new Set()
  const startRe = /<!--[\s\S]*?-->|<([a-zA-Z][a-zA-Z0-9:_-]*)/g
  let match
  while ((match = startRe.exec(svg)) !== null) {
    if (match[1] === undefined) continue
    const end = startTagEnd(svg, match.index)
    if (end === -1) break
    const attrs = parseSvgAttrs(svg.slice(match.index, end).slice(match[1].length + 1))
    if (attrs.id) ids.add(attrs.id)
    startRe.lastIndex = end
  }
  return [...ids]
}

function svgViewBox(svg) {
  const match = /viewBox=["']([^"']+)["']/.exec(svg)
  if (!match) return null
  const parts = match[1].trim().split(/[\s,]+/).map(Number)
  return parts.length === 4 && parts.every(Number.isFinite) ? parts : null
}

/**
 * The SVG's own geometry as authoring dimensions: explicit width/height when
 * they are unitless or px, otherwise the viewBox extent. Returns null when the
 * document declares neither.
 */
function svgIntrinsicSize(svg) {
  const head = svg.slice(0, svg.indexOf('>') + 1)
  const dim = (name) => {
    const match = new RegExp(`\\b${name}\\s*=\\s*["']\\s*([\\d.]+)\\s*(px)?\\s*["']`, 'i').exec(head)
    return match ? Number(match[1]) : NaN
  }
  const width = dim('width')
  const height = dim('height')
  if (Number.isFinite(width) && Number.isFinite(height) && width > 0 && height > 0) {
    return { width: Math.round(width), height: Math.round(height) }
  }
  const box = svgViewBox(svg)
  return box === null ? null : { width: Math.round(box[2]), height: Math.round(box[3]) }
}

/** Approximate element center so rotate/scale pivot sensibly. */
function svgElementCenter(element, viewBox) {
  const num = (name) => parseFloat(element.attrs[name] ?? 'NaN')
  const tag = element.tag
  if (tag === 'circle' || tag === 'ellipse') return [num('cx') || 0, num('cy') || 0]
  if (tag === 'rect') return [(num('x') || 0) + (num('width') || 0) / 2, (num('y') || 0) + (num('height') || 0) / 2]
  if (tag === 'line') return [((num('x1') || 0) + (num('x2') || 0)) / 2, ((num('y1') || 0) + (num('y2') || 0)) / 2]
  const coords = (element.attrs.d ?? element.attrs.points ?? '').match(/-?\d*\.?\d+(?:e[-+]?\d+)?/gi) ?? []
  const nums = coords.map(Number)
  if (nums.length >= 4) {
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity
    for (let i = 0; i + 1 < nums.length; i += 2) {
      minX = Math.min(minX, nums[i]); maxX = Math.max(maxX, nums[i])
      minY = Math.min(minY, nums[i + 1]); maxY = Math.max(maxY, nums[i + 1])
    }
    return [(minX + maxX) / 2, (minY + maxY) / 2]
  }
  return viewBox ? [viewBox[0] + viewBox[2] / 2, viewBox[1] + viewBox[3] / 2] : [0, 0]
}

/**
 * Replace one element's opening tag with patched attributes.
 *
 * Replaces by document offset so an identical tag earlier in the file can never
 * be rewritten by mistake. Unknown ids are the caller's business: `strict` turns
 * them into an error, because silently returning the input produced an
 * animation that looked successful but never moved anything.
 */
function patchSvgElement(svg, id, patch, { strict = false } = {}) {
  const element = findSvgElement(svg, id)
  if (!element) {
    if (!strict) return svg
    const known = svgElementIds(svg)
    const list = known.length > 0 ? known.slice(0, 12).map((name) => `"${name}"`).join(', ') : 'none'
    throw new Error(`No element with id "${id}" in the SVG. Element ids present: ${list}.`)
  }
  const attrs = { ...element.attrs, ...patch }
  const serialized = Object.entries(attrs).map(([name, value]) => ` ${name}="${escapeXml(value)}"`).join('')
  const opening = `<${element.tag}${serialized}${element.selfClosing ? '/>' : '>'}`
  return svg.slice(0, element.index) + opening + svg.slice(element.index + element.raw.length)
}

const EASINGS = {
  linear: (u) => u,
  'ease-in-out': (u) => u * u * (3 - 2 * u),
  'ease-in': (u) => u * u,
  'ease-out': (u) => u * (2 - u),
}

/** Sample one keyframe track at normalized time t. */
function sampleTrack(keys, t, easing) {
  const ease = EASINGS[easing] ?? EASINGS.linear
  const sorted = [...keys].sort((a, b) => (a.t ?? 0) - (b.t ?? 0))
  const out = { x: 0, y: 0, scale: 1, rotate: 0, opacity: 1 }
  if (sorted.length === 0) return out
  const first = sorted[0]
  const last = sorted[sorted.length - 1]
  const pick = (key) => ({
    x: Number(key.x ?? 0), y: Number(key.y ?? 0), scale: Number(key.scale ?? 1),
    rotate: Number(key.rotate ?? 0), opacity: Number(key.opacity ?? 1),
  })
  if (t <= (first.t ?? 0)) return pick(first)
  if (t >= (last.t ?? 1)) return pick(last)
  for (let i = 0; i + 1 < sorted.length; i++) {
    const a = sorted[i], b = sorted[i + 1]
    const ta = a.t ?? 0, tb = b.t ?? 1
    if (t >= ta && t <= tb) {
      const u = tb === ta ? 1 : ease((t - ta) / (tb - ta))
      const pa = pick(a), pb = pick(b)
      for (const name of Object.keys(out)) out[name] = pa[name] + (pb[name] - pa[name]) * u
      return out
    }
  }
  return pick(last)
}

function frameTransform(state, center) {
  const [cx, cy] = center
  return `translate(${state.x} ${state.y}) rotate(${state.rotate} ${cx} ${cy}) translate(${cx * (1 - state.scale)} ${cy * (1 - state.scale)}) scale(${state.scale})`
}

/**
 * Render an animation spec two ways: a standards-based SMIL SVG, and a raster
 * frame sequence (rsvg cannot render SMIL) assembled by ffmpeg into GIF/MP4.
 */
async function renderAnimation(svg, spec, { width, dir, signal }) {
  const duration = Number(spec.duration ?? 3)
  const fps = Math.max(1, Math.min(60, Number(spec.fps ?? 24)))
  const loop = spec.loop !== false
  const tracks = Array.isArray(spec.tracks) ? spec.tracks : []
  const draws = Array.isArray(spec.draw) ? spec.draw : []
  const viewBox = svgViewBox(svg)
  const centers = new Map()
  const centerOf = (id) => {
    if (!centers.has(id)) {
      const element = findSvgElement(svg, id)
      centers.set(id, element ? svgElementCenter(element, viewBox) : [0, 0])
    }
    return centers.get(id)
  }

  // Every referenced id must exist, or the caller gets a static image that
  // looks like a successful animation. Check once, up front, and name the ids.
  const missing = [...new Set([...tracks.map((t) => t.id), ...draws.map((d) => d.id)].filter(Boolean))]
    .filter((id) => findSvgElement(svg, id) === null)
  if (missing.length > 0) {
    const known = svgElementIds(svg)
    const list = known.length > 0 ? known.slice(0, 12).map((name) => `"${name}"`).join(', ') : 'none'
    throw new Error(
      `No element in the SVG has ${missing.length === 1 ? 'id' : 'ids'} ${missing.map((id) => `"${id}"`).join(', ')}. `
      + `Add an id to the target element, or use one of: ${list}.`,
    )
  }

  /**
   * Insert `children` at the end of an element's existing content.
   *
   * Replaces by document offset and targets the element's own closing tag, so a
   * sibling that repeats the opening markup (or an earlier `<g>` whose content
   * happens to match) can never absorb the animation instead.
   */
  const insertInto = (source, element, children) => {
    const markup = children.join('')
    const tagRe = new RegExp(`<(/?)${element.tag}\\b`, 'gi')
    if (element.selfClosing) {
      const opened = element.raw.slice(0, -2).replace(/\s+$/, '') + '>'
      return source.slice(0, element.index) + opened + markup + `</${element.tag}>` + source.slice(element.index + element.raw.length)
    }
    // Walk this element's own opening tag, counting nested open/close tags of
    // the same name, until the matching closing tag is found.
    tagRe.lastIndex = element.index
    let match = tagRe.exec(source)
    let depth = 0
    while ((match = tagRe.exec(source)) !== null) {
      if (match[1] === '/') {
        if (depth === 0) {
          return source.slice(0, match.index) + markup + source.slice(match.index)
        }
        depth--
        continue
      }
      const end = startTagEnd(source, match.index)
      if (end === -1) return source
      if (!/\/\s*>$/.test(source.slice(match.index, end))) depth++
      tagRe.lastIndex = end
    }
    return source
  }

  // --- SMIL SVG ---
  let animated = svg
  const repeat = loop ? 'indefinite' : '1'
  const fill = loop ? 'remove' : 'freeze'
  const spline = (keys) => keys.length > 1
    ? ` calcMode="spline" keySplines="${keys.slice(1).map(() => '0.42 0 0.58 1').join(';')}"`
    : ''
  for (const track of tracks) {
    const keys = [...(track.keys ?? [])].sort((a, b) => (a.t ?? 0) - (b.t ?? 0))
    if (keys.length === 0) continue
    const keyTimes = keys.map((k) => Number(k.t ?? 0)).join(';')
    const easing = track.easing ?? 'ease-in-out'
    const spl = easing === 'linear' ? '' : spline(keys)
    const [cx, cy] = centerOf(track.id)
    const children = []
    const values = (fn) => keys.map(fn).join(';')
    if (keys.some((k) => k.x !== undefined || k.y !== undefined)) {
      children.push(`<animateTransform attributeName="transform" type="translate" additive="sum" values="${values((k) => `${Number(k.x ?? 0)} ${Number(k.y ?? 0)}`)}" keyTimes="${keyTimes}" dur="${duration}s" repeatCount="${repeat}" fill="${fill}"${spl}/>`)
    }
    if (keys.some((k) => k.rotate !== undefined)) {
      children.push(`<animateTransform attributeName="transform" type="rotate" additive="sum" values="${values((k) => `${Number(k.rotate ?? 0)} ${cx} ${cy}`)}" keyTimes="${keyTimes}" dur="${duration}s" repeatCount="${repeat}" fill="${fill}"${spl}/>`)
    }
    if (keys.some((k) => k.scale !== undefined)) {
      children.push(`<animateTransform attributeName="transform" type="translate" additive="sum" values="${values((k) => `${cx * (1 - Number(k.scale ?? 1))} ${cy * (1 - Number(k.scale ?? 1))}`)}" keyTimes="${keyTimes}" dur="${duration}s" repeatCount="${repeat}" fill="${fill}"${spl}/>`)
      children.push(`<animateTransform attributeName="transform" type="scale" additive="sum" values="${values((k) => `${Number(k.scale ?? 1)}`)}" keyTimes="${keyTimes}" dur="${duration}s" repeatCount="${repeat}" fill="${fill}"${spl}/>`)
    }
    if (keys.some((k) => k.opacity !== undefined)) {
      children.push(`<animate attributeName="opacity" values="${values((k) => Number(k.opacity ?? 1))}" keyTimes="${keyTimes}" dur="${duration}s" repeatCount="${repeat}" fill="${fill}"${spl}/>`)
    }
    if (children.length === 0) continue
    const element = findSvgElement(animated, track.id)
    if (!element) throw new Error(`Element "${track.id}" disappeared while building the animation.`)
    animated = insertInto(animated, element, children)
  }
  for (const draw of draws) {
    const from = Number(draw.from ?? 0), to = Number(draw.to ?? 1)
    animated = patchSvgElement(animated, draw.id, { pathLength: '1', 'stroke-dasharray': '1', 'stroke-dashoffset': '1' }, { strict: true })
    const element = findSvgElement(animated, draw.id)
    if (!element) throw new Error(`Element "${draw.id}" disappeared while building the draw-on animation.`)
    const anim = `<animate attributeName="stroke-dashoffset" values="1;1;0;0" keyTimes="0;${from};${to};1" dur="${duration}s" repeatCount="${repeat}" fill="${fill}"/>`
    animated = insertInto(animated, element, [anim])
  }

  // --- raster frames ---
  const frameCount = Math.max(2, Math.round(duration * fps))
  const framesDir = join(dir, 'frames')
  mkdirSync(framesDir, { recursive: true })
  for (let i = 0; i < frameCount; i++) {
    const t = i / (frameCount - 1)
    let frame = svg
    for (const track of tracks) {
      const state = sampleTrack(track.keys ?? [], t, track.easing ?? 'ease-in-out')
      frame = patchSvgElement(frame, track.id, {
        transform: frameTransform(state, centerOf(track.id)),
        opacity: String(state.opacity),
      })
    }
    for (const draw of draws) {
      const from = Number(draw.from ?? 0), to = Number(draw.to ?? 1)
      const p = to === from ? 1 : Math.max(0, Math.min(1, (t - from) / (to - from)))
      frame = patchSvgElement(frame, draw.id, { pathLength: '1', 'stroke-dasharray': '1', 'stroke-dashoffset': String(1 - p) })
    }
    const frameSvg = join(framesDir, `frame-${String(i).padStart(4, '0')}.svg`)
    writeFileSync(frameSvg, frame)
    await rasterizeSvg(frameSvg, join(framesDir, `frame-${String(i).padStart(4, '0')}.png`), width, signal)
  }
  return { animated, framesDir, frameCount, fps, duration, loop }
}

/** ffmpeg assembly of a raster frame sequence into GIF (palette) or MP4. */
async function framesToVideo(framesDir, frameCount, fps, outPath, format, loop, signal) {
  const pattern = join(framesDir, 'frame-%04d.png')
  if (format === 'gif') {
    await runMedia('ffmpeg', [
      '-y', '-framerate', String(fps), '-i', pattern,
      '-vf', 'split[a][b];[a]palettegen=stats_mode=diff[p];[b][p]paletteuse=dither=bayer:bayer_scale=3',
      '-loop', loop ? '0' : '-1', outPath,
    ], { signal, timeoutMs: 180000 })
  } else {
    await runMedia('ffmpeg', [
      '-y', '-framerate', String(fps), '-i', pattern,
      '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', outPath,
    ], { signal, timeoutMs: 180000 })
  }
}

/**
 * Shared xfade timeline builder: each item holds `hold` seconds fully visible;
 * consecutive items crossfade for `tween` seconds. Returns ffmpeg input args,
 * the filter graph, and the total duration.
 */
function xfadeTimeline(items, tween, transition, width, height, fps) {
  const args = []
  const filters = []
  const n = items.length
  const effective = items.map((item, i) => item.hold + (n === 1 ? 0 : i === 0 || i === n - 1 ? tween : 2 * tween))
  items.forEach((item, i) => {
    args.push(...item.inputArgs(effective[i]))
    // A `pre` filter may be a factory: Ken Burns needs the effective clip
    // length to know how many frames to synthesize.
    const pre = typeof item.pre === 'function' ? item.pre(effective[i]) : item.pre
    filters.push(`[${i}:v]${pre ? `${pre},` : ''}scale=${width}:${height}:force_original_aspect_ratio=decrease,pad=${width}:${height}:(ow-iw)/2:(oh-ih)/2,setsar=1,fps=${fps},format=yuv420p[v${i}]`)
  })
  if (n === 1) return { args, filter: filters.join(';'), total: items[0].hold, last: '[v0]' }
  let offset = 0
  let prev = '[v0]'
  for (let i = 1; i < n; i++) {
    offset += items[i - 1].hold
    const out = i === n - 1 ? '[vout]' : `[x${i}]`
    filters.push(`${prev}[v${i}]xfade=transition=${transition}:duration=${tween}:offset=${offset}${out}`)
    prev = out
    offset += tween
  }
  const total = items.reduce((sum, item) => sum + item.hold, 0) + (n - 1) * tween
  return { args, filter: filters.join(';'), total, last: '[vout]' }
}

// ---------------------------------------------------------------------------
// Background jobs: long device work that does not block the conversation
// ---------------------------------------------------------------------------

/** Live Tiiny jobs, mirrored for the in-conversation "waiting on" card. */
const tiinyJobs = new Map()

function formatEta(ms) {
  if (!Number.isFinite(ms) || ms <= 0) return null
  const seconds = Math.max(1, Math.round(ms / 1000))
  if (seconds < 60) return `${seconds}s`
  const minutes = Math.floor(seconds / 60)
  const rest = seconds % 60
  if (minutes < 60) return rest === 0 ? `${minutes}m` : `${minutes}m ${rest}s`
  const hours = Math.floor(minutes / 60)
  return `${hours}h ${minutes % 60}m`
}

/**
 * Register long work as a background job when the platform provides a job
 * registry; otherwise run it detached with the same tracked progress. Returns
 * the tracked job id immediately.
 */
/**
 * Register long device work as a background job.
 *
 * With a job registry mounted (every conversation) the job is registered there,
 * so it appears in the session Jobs list with stop and completion handling.
 * Registration needs an owner session only when there is a live agent; a
 * registry that does not serve this caller (a headless harness with no job
 * controller) is a reason to run detached, never to drop the work.
 *
 * The id the tool returns is the registry's id, so callers can use job_output,
 * job_kill, tiiny_jobs and the Jobs UI on the same job. The in-plugin mirror is
 * kept only for the Waiting-on-Tiiny strip and jobs registered before this
 * change; finished entries are dropped once their file is gone and the grace
 * period has passed.
 */
function startTiinyJob(ctx, exec, { kind, label, sessionId, work }) {
  const localId = `tiiny-${randomUUID().replace(/-/g, '').slice(0, 12)}`
  const controller = new AbortController()
  const entry = {
    id: localId,
    kind,
    label,
    sessionId: sessionId ?? null,
    status: 'running',
    progress: 'starting',
    percent: null,
    eta: null,
    startedAt: Date.now(),
    finishedAt: null,
    result: null,
    error: null,
    cancel: () => controller.abort(),
  }
  tiinyJobs.set(localId, entry)
  const onProgress = (update) => {
    entry.progress = update.line
    entry.percent = update.percent ?? null
    entry.eta = update.eta ?? null
    entry.progressAt = Date.now()
    if (typeof update.onJob === 'function') update.onJob(update.line)
    try { update.publish?.(update.line) } catch { /* projection is best effort */ }
  }

  const settle = (outcome) => {
    entry.status = outcome.status
    entry.finishedAt = Date.now()
    if (outcome.status === 'completed') { entry.result = outcome.result ?? null; entry.resultPath = /saved: (\S+)/.exec(entry.result ?? '')?.[1] ?? null }
    else entry.error = outcome.detail ?? outcome.error ?? 'failed'
    // Keep the finished entry in the strip briefly; drop it for good once the
    // saved file is gone or the grace period has passed.
    // A finished job leaves the strip once its file has been delivered (or no
    // longer exists) and a short grace period has passed, so a burst of speech
    // does not fill the card with stale rows.
    const finishSweep = () => {
      const age = Date.now() - entry.finishedAt
      const gracePassed = age > 30000
      const fileGone = !entry.resultPath || !existsSync(entry.resultPath)
      // Drop it once delivered or its file is gone, and unconditionally after
      // five minutes: a saved video keeps its file, and that used to pin the row
      // in the strip for the whole session.
      if ((gracePassed && (entry.delivered || fileGone)) || age > 300000) {
        tiinyJobs.delete(entry.id)
        if (entry.previousId) tiinyJobs.delete(entry.previousId)
      } else {
        setTimeout(finishSweep, 15000)
      }
    }
    setTimeout(finishSweep, 30000)
  }

  const runWork = async (job = null) => {
    const publish = job ? (line) => job.updateProgress(line) : null
    try {
      const result = await work({ signal: controller.signal, onProgress: (u) => onProgress({ ...u, publish }) })
      job?.append(`done: ${result ?? ''}\n`, { channel: 'stdout' })
      const outcome = { status: 'completed', result: typeof result === 'string' ? result : undefined }
      settle(outcome)
      return outcome
    } catch (error) {
      const aborted = controller.signal.aborted
      const detail = aborted ? 'cancelled' : String(error?.message ?? error)
      job?.append(`${detail}\n`, { channel: 'stderr' })
      const outcome = { status: aborted ? 'killed' : 'failed', detail }
      settle(outcome)
      return outcome
    }
  }

  const jobs = ctx.get('jobs')
  // The registry id, captured when the (synchronous) run hook receives it.
  let currentId = null
  if (jobs) {
    const owner = exec.agent ? (exec.agent.id ?? exec.agent.session?.id ?? exec.agent.sessionId) : undefined
    // `jobs.start` runs the run hook synchronously, so the registry id is known
    // before it returns; the mirror picks it up inside the hook immediately and
    // the provisional id keeps resolving for anything that read it earlier.
    try {
      jobs.start({
        kind: 'tiiny',
        label,
        ...(owner === undefined ? {} : { owner }),
        run(job) {
          entry.previousId ??= localId
          entry.id = job.id
          currentId = job.id
          tiinyJobs.set(job.id, entry)
          return {
            cancel: (reason) => { controller.abort(); entry.cancelReason = reason ?? null },
            done: runWork(job),
          }
        },
      })
    } catch (error) {
      // A registry that cannot serve this caller means a detached run, not a
      // failure: the work is still tracked and reported. A stale mirror key
      // from a half-registered job is dropped below.
      if (entry.id !== localId) tiinyJobs.delete(entry.id)
      entry.id = localId
      currentId = null
      entry.previousId = undefined
      tiinyJobs.set(localId, entry)
      entry.progress = `running without the job registry (${String(error?.message ?? error).slice(0, 120)})`
    }
  }

  if (currentId === null) {
    void runWork()
    return localId
  }
  // A registered job runs through its registry hook; return the registry's id
  // so job_output, job_kill, the Jobs list and tiiny_jobs all name one job.
  return currentId
}

/** Mark a job's finished card as delivered so the strip can drop it. */
function markTiinyDelivered(id) {
  const entry = findTiinyJob(id)
  if (entry) entry.delivered = true
}

/** Find a tracked entry by registry id or by the provisional id it started with. */
function findTiinyJob(id) {
  const wanted = String(id ?? '').trim()
  const entry = tiinyJobs.get(wanted)
  if (entry) return entry
  if (!wanted) return null
  for (const candidate of tiinyJobs.values()) if (candidate.id === wanted || candidate.previousId === wanted) return candidate
  return null
}

function formatTiinyJob(entry) {
  const lines = [
    `Job ${entry.id} [${entry.kind}] — ${entry.status}`,
    `  ${entry.label}`,
    // Device progress lines already end with their own ETA; only append one when
    // the progress text carries none, so the two can never print twice.
    `  progress: ${entry.progress || 'starting'}${entry.eta && !/ETA\s/i.test(entry.progress ?? '') ? ` · ETA ${formatEta(entry.eta)}` : ''}`,
    `  elapsed: ${Math.round(((entry.finishedAt ?? Date.now()) - entry.startedAt) / 1000)}s`,
  ]
  if (entry.result) lines.push(`  result: ${entry.result}`)
  if (entry.error) lines.push(`  error: ${entry.error}`)
  if (entry.status === 'running') lines.push(`  (it will announce completion; check again with tiiny_jobs job_id="${entry.id}")`)
  return lines.join('\n')
}

function publicTiinyJob(entry) {
  return {
    id: entry.id,
    kind: entry.kind,
    label: entry.label,
    status: entry.status,
    progress: entry.progress,
    percent: entry.percent,
    etaMs: entry.eta ?? null,
    eta: entry.eta ? formatEta(entry.eta) : null,
    startedAt: entry.startedAt,
    finishedAt: entry.finishedAt,
    result: entry.result,
    error: entry.error,
  }
}

// ---------------------------------------------------------------------------
// Model-facing tools
// ---------------------------------------------------------------------------

// ---------------------------------------------------------------------------
// Capability map: what each model can actually be called as
// ---------------------------------------------------------------------------
//
// The hub routes by capability (`/v1/<capability>/...`) and answers
// "No model serving <capability> is loaded" when nothing serves it. Crucially it
// only *adapts* a subset of the capabilities a model can claim: an SVG model can
// be running and still have no reachable endpoint. Knowing which is which is what
// stops an agent calling chat on an image-to-SVG model.
const MODEL_SURFACES = {
  chat: { label: 'chat', endpoint: '/v1/chat/completions', call: 'messages: [{role, content}]', why: 'OpenAI chat completions' },
  images: { label: 'image generation', endpoint: '/v1/images/generations', call: 'prompt, size?', why: 'text to image' },
  edits: { label: 'image editing', endpoint: '/v1/images/edits', call: 'multipart: image + prompt', why: 'image to image' },
  speech: { label: 'speech', endpoint: '/v1/audio/speech', call: 'input + (voice preset | instructions)', why: 'text to speech' },
  transcriptions: { label: 'transcription', endpoint: '/v1/audio/transcriptions', call: 'multipart: file', why: 'speech to text' },
  native_asr: { label: 'native ASR', endpoint: '/v1/asr/recognize', call: 'see docs: hotwords, streaming over WS', why: 'Tiiny native recognition' },
  embeddings: { label: 'embeddings', endpoint: '/v1/embeddings', call: 'input (string or array), dimensions?', why: 'text to vectors' },
  rerank: { label: 'reranking', endpoint: '/v1/rerank', call: 'query + documents', why: 'reorder candidates' },
  videos: { label: 'video', endpoint: '/v1/videos', call: 'prompt, model canvas (LTX 768x512/1344x768, Wan 1280x704/704x1280), 5 s only', why: 'text or image to video' },
  threed: { label: '3D', endpoint: '/v1/3d/tasks', call: 'multipart: stage + image; per-model params and refs', why: 'image to mesh, staged' },
  ocr: { label: 'OCR', endpoint: '/v1/ocr', call: 'input: url or base64; /v1/ocr/layout for layout', why: 'text in images' },
  // Not OpenAI-shaped, but reachable — these were documented at dev.tiiny.ai
  // under "Tiiny SDK" and are what this plugin originally failed to find.
  music: { label: 'music', endpoint: '/v1/music/generate/wav', call: '{model, config: {caption, lyrics}} → audio bytes; sessions at /music/sessions/<id>', why: 'song from caption and lyrics' },
  svg: { label: 'image to SVG', endpoint: '/v1/svg/vectorize', call: 'multipart: image → SVG (one at a time; 409 when busy)', why: 'vectorize a bitmap' },
  systemone: { label: 'classification', endpoint: '/v1/systemone', call: '{model, state, questions: {choice|noul|score}}', why: 'Jev decision model' },
}
// Capabilities with no endpoint at all on this firmware.
const UNADAPTED_CAPABILITIES = {}

/** Which hub surface, if any, can call this model. */
function surfaceFor(meta, hub) {
  const capability = (meta.capabilities ?? [])[0] ?? null
  if (capability && UNADAPTED_CAPABILITIES[capability]) return { surface: null, capability, reason: UNADAPTED_CAPABILITIES[capability] }
  // Capabilities served on their own native path win: `svg`, `music` and
  // `systemone` are reachable, just not through an OpenAI-shaped route.
  if (capability && MODEL_SURFACES[capability]) return { surface: MODEL_SURFACES[capability], capability }
  if (hub && hub.supports_chat === true) return { surface: MODEL_SURFACES.chat, capability: capability ?? 'chat' }
  const byType = {
    'Text-to-Image': MODEL_SURFACES.images,
    'Text-to-Video': MODEL_SURFACES.videos,
    'Text-to-Speech': MODEL_SURFACES.speech,
    ASR: MODEL_SURFACES.transcriptions,
    'Text Embedding': MODEL_SURFACES.embeddings,
    'Text Reranking': MODEL_SURFACES.rerank,
    'Image-to-3D': MODEL_SURFACES.threed,
    'Image-Text-to-Text': MODEL_SURFACES.chat,
  }
  const surface = byType[meta.type] ?? null
  return surface ? { surface, capability } : { surface: null, capability, reason: `no hub adapter for "${meta.type}"` }
}

// Errors that mean "the device cannot answer right now" — a configuration gap,
// an unreachable host, or an upstream 5xx — rather than a fault in this server.
const DEVICE_UNAVAILABLE = /no tiiny device address|cannot reach tiiny|failed \(5\d\d\)|ECONNREFUSED|ETIMEDOUT|EHOSTUNREACH|socket hang up/i

function params(properties = {}, required = []) {
  return { type: 'object', additionalProperties: false, properties, required }
}

/**
 * A tool whose result is text by default. `execute` returns a string, or
 * `{ text, data }` when the result also has fields a model can branch on — the
 * text is what a person reads, the data is what the output schema describes.
 */
function textTool({ name: toolName, description, parameters, execute, timeoutMs, output }) {
  return {
    name: toolName,
    description,
    parameters,
    // A tool that may wait on the device declares its own deadline; dropping it
    // here silently hands the call to the harness default instead.
    ...(timeoutMs === undefined ? {} : { timeoutMs }),
    output: output ?? {
      schema: { type: 'string' },
      render: (_args, value) => [{ type: 'text', text: value }],
    },
    async execute(args, exec) {
      const value = await execute(args ?? {}, exec)
      // A tool that returns { text, ...fields } without declaring an object schema
      // must still answer its declared type: the harness rejects anything else with
      // "returned invalid output: value must be a string", which reads as a harness
      // fault rather than a missing schema here.
      if (!output && value && typeof value === 'object' && typeof value.text === 'string') return value.text
      return value
    },
  }
}

/** Output declaration for tiiny_jobs: pollable status instead of parsed prose. */
function jobsOutput() {
  const jobShape = {
    type: 'object',
    additionalProperties: false,
    required: ['id', 'status'],
    properties: {
      id: { type: 'string', description: 'The job id; the same id job_output and job_kill accept.' },
      kind: { oneOf: [{ type: 'string' }, { type: 'null' }], description: 'image, speech, 3d, download, prune…' },
      label: { oneOf: [{ type: 'string' }, { type: 'null' }] },
      status: { type: 'string', description: 'running, completed, failed, or killed.' },
      progress: { oneOf: [{ type: 'string' }, { type: 'null' }], description: 'The producer\'s latest progress line.' },
      percent: { oneOf: [{ type: 'number' }, { type: 'null' }] },
      result: { oneOf: [{ type: 'string' }, { type: 'null' }], description: 'On completion, typically "Audio saved …" or "Image saved …" with the path.' },
      error: { oneOf: [{ type: 'string' }, { type: 'null' }] },
      elapsedSec: { oneOf: [{ type: 'integer' }, { type: 'null' }] },
    },
  }
  return {
    schema: {
      type: 'object',
      additionalProperties: false,
      required: ['text', 'jobs'],
      properties: {
        text: { type: 'string', description: 'The same information as readable text.' },
        jobId: { oneOf: [{ type: 'string' }, { type: 'null' }], description: 'The requested id, when job_id was given.' },
        job: { ...jobShape, description: 'The requested job, when job_id was given and found.' },
        jobs: { type: 'array', items: jobShape, description: 'Every Tiiny job in this conversation.' },
      },
    },
    render: (_args, value) => [{ type: 'text', text: value?.text ?? '' }],
  }
}

/** Output declaration for a tool whose result is text plus a few fields. */
function textWithFields(properties) {
  return {
    schema: { type: 'object', additionalProperties: false, required: ['text'], properties: { text: { type: 'string' }, ...properties } },
    render: (_args, value) => [{ type: 'text', text: value?.text ?? '' }],
  }
}

/** Output declaration for tiiny_status: the fields a caller can branch on. */
function statusOutput() {
  return {
    schema: {
      type: 'object',
      additionalProperties: false,
      required: ['address', 'text'],
      properties: {
        address: { type: 'string', description: 'Device address this status came from.' },
        text: { type: 'string', description: 'The same status as readable text.' },
        npuUsed: { oneOf: [{ type: 'integer' }, { type: 'null' }], description: 'NPU units in use (0-100 scale on this device).' },
        npuFree: { oneOf: [{ type: 'integer' }, { type: 'null' }], description: 'Free NPU units; load a model when this is too small.' },
        npuTotal: { oneOf: [{ type: 'integer' }, { type: 'null' }] },
        loaded: {
          type: 'array',
          description: 'Models currently held in NPU memory.',
          items: {
            type: 'object', additionalProperties: false, required: ['model'],
            properties: { model: { type: 'string' }, npuPercent: { oneOf: [{ type: 'integer' }, { type: 'null' }] }, status: { oneOf: [{ type: 'string' }, { type: 'null' }] } },
          },
        },
        running: {
          type: 'array',
          description: 'Models with a serving instance, and the port it listens on.',
          items: {
            type: 'object', additionalProperties: false, required: ['model'],
            properties: { model: { type: 'string' }, port: { oneOf: [{ type: 'integer' }, { type: 'null' }] } },
          },
        },
        pending: { type: 'array', items: { type: 'string' }, description: 'Models the device is loading now.' },
        cpuPercent: { oneOf: [{ type: 'number' }, { type: 'null' }] },
        memoryPercent: { oneOf: [{ type: 'number' }, { type: 'null' }] },
      },
    },
    render: (_args, value) => [{ type: 'text', text: value?.text ?? '' }],
  }
}

function formatStatus(address, npu, running, hardware) {
  const lines = [`Tiiny status — ${address}`]
  if (npu) {
    lines.push(`NPU: ${npu.npu_used}/${npu.npu_total} used (${npu.npu_available} free)`)
    if (!npu.models?.length) lines.push('Loaded models: none')
    else {
      lines.push('Loaded models:')
      for (const model of npu.models) lines.push(`- ${model.model_id} — ${model.npu_usage}% NPU, ${model.status}`)
    }
  }
  if (running?.pending?.length) lines.push(`Pending: ${running.pending.join(', ')}`)
  if (hardware) {
    const cpu = hardware.cpu?.total_percent
    const mem = hardware.memory?.usage_percent
    const device = hardware.devices?.[0]
    if (typeof cpu === 'number') lines.push(`CPU: ${cpu.toFixed(1)}%`)
    if (typeof mem === 'number') lines.push(`RAM: ${mem.toFixed(1)}%`)
    if (device && typeof device.util_percent === 'number') {
      lines.push(`GPU/NPU device: ${device.util_percent.toFixed(1)}% util, ${Math.round(device.mem_used_mb)}/${Math.round(device.mem_total_mb)} MiB`)
    }
  }
  return lines.join('\n')
}

function formatInstalled(models) {
  const list = models?.data ?? []
  if (!list.length) return 'No installed models.'
  const lines = [`Installed models (${list.length}):`]
  for (const model of list) {
    const bits = [model.type, model.params, typeof model.size === 'number' ? `${(model.size / 1024 ** 3).toFixed(1)} GiB` : null].filter(Boolean)
    lines.push(`- ${model.id ?? model.model_id} (${bits.join(', ')})`)
  }
  return lines.join('\n')
}

function formatStore(models, limit = 40) {
  const all = Array.isArray(models) ? models : []
  if (!all.length) return 'No models in the store.'
  const list = all.slice(0, limit)
  const lines = [`Store models (${all.length} total, showing ${list.length}):`]
  for (const model of list) lines.push(`- ${model.fullname ?? model.name} (${model.type ?? 'unknown'})`)
  if (all.length > list.length) lines.push(`… ${all.length - list.length} more.`)
  return lines.join('\n')
}

function formatRunning(running) {
  const list = running?.instances?.running ?? []
  if (!list.length) return 'No models are running.'
  const lines = [`Running models (${list.length}):`]
  for (const instance of list) lines.push(`- ${instance.model_id} — ${instance.status}, port ${instance.port ?? '?'}`)
  return lines.join('\n')
}

/** Test-only introspection of the job mirror, ETA formatter, and image pre-passes. */
export const __testing = { formatEta, tiinyJobs, startTiinyJob, normalizeFor3D, isolateLocally, imageStats, prepare3DInput, deviceContext, cleanupAudit, imageModelSummary, PLUGIN_VERSION }

/** Speech tool registration, exported so a test can run it against a real job registry. */
export const __jobTesting = { registerSpeechTools, startTiinyJob, tiinyJobs }

/** Speech engine internals for tests: pure helpers plus the real device calls. */
export const __inboxTesting = { notifyBackgroundImage }

export const __videoTesting = { runTextToVideo, VIDEO_PREFERENCE, rankVideoModels }

export const __assetTesting = { recordAsset, listAssets, findAsset, decideAsset, materialiseAsset, adoptAssets, artifactStem, assetRoot, ASSET_DIR }

export const __threeDTesting = { hub3DStage, stageTolerant, artifactRef, pickArtifact, allowedList }

export const __capabilityTesting = { surfaceFor, MODEL_SURFACES, UNADAPTED_CAPABILITIES }

export const __leaseTesting = {
  conflictVerdict,
  claimModels, releaseModels, liveLeases, foreignLeases, describeHolders, readLeaseRecords,
  deviceConflict, LEASE_TTL_MS, LEASES_DIR,
}

export const __speechTesting = {
  speechInstances, pickSpeechModel, resolveVoiceRequest, synthesize, saveVoice,
  readVoiceLibrary, findVoice, prepareReference, validateSpeechArgs, speechModes, nameSampleText,
  voiceRequestModes, sniffAudioMediaType, normalizeVoiceName, runSpeechTool, speechCall, speechTargets,
  readySpeechState, prepareSpeechDevice, deviceIsBusy, renderDescribedVoice,
}

/**
 * The voice library a conversation reads and writes: its own workspace's
 * `tiiny-voices/`, or the configured store when a plugin instance names one.
 */
async function conversationVoiceLibrary(child, exec, config) {
  if (config.voicesDir) return config.voicesDir
  if (exec?.agent && child.workingDirectory) {
    try {
      return join(await child.workingDirectory.ensure(exec.agent, exec.signal), 'tiiny-voices')
    } catch { /* fall back to the default store */ }
  }
  return null
}

/**
 * Speech tools, runnable from the conversation or, headless, from the harness
 * itself through `tiiny_speech_run` and the job system.
 *
 * The Tiiny is a shared device: speech prefers a speech model that is already
 * running, and loads one only when the device is otherwise idle, without touching
 * the NPU, and only loads a model on an otherwise idle device. See
 * prepareSpeechDevice for the one place a load (and so an eviction) can happen.
 */
function registerSpeechTools(child, config) {
  registerGuarded(child.tools, config, {
    name: 'tiiny_speech',
    timeoutMs: 300000,
    description: 'Speak text on the Tiiny. One tool for every kind of voice; choose it by which argument you give:\n'
      + '- describe="…" — a NEW voice from words (gender, age, timbre, pace, accent, emotion). Add name="<slug>" to save it and reuse it later; omit name for a one-off audition.\n'
      + '- voice="<slug>" — replay a saved voice exactly as it was saved.\n'
      + '- preset="F1" — a voice the running model ships (list them with tiiny_speech_voices). Add instructions="…" for style on top.\n'
      + 'Describing with a name that already exists replaces that saved voice. '
      + 'The Tiiny is shared: a running speech model is used as-is, and one is loaded only when the NPU is otherwise idle — pass force: true to load anyway and evict the current models (they are reported). '
      + 'Returns a job id by default (collect it with tiiny_jobs <id>); pass background: false to wait when the model is already running.',
    parameters: params({
      text: { type: 'string', description: 'What to speak. For an audition, one or two short sentences are enough.' },
      describe: { type: 'string', description: 'Design a new voice from this description: gender, age, timbre, pitch, pace, accent/region, emotion, energy, delivery. Example: "A warm mature woman in her sixties, low smoky alto, slow and deliberate, reassuring like a late-night radio host."' },
      name: { type: 'string', description: 'With describe: save the designed voice under this slug (lowercase letters, digits, dashes, underscores) so later calls can use voice="<slug>". Without describe, re-renders the named saved voice.' },
      voice: { type: 'string', description: 'Saved voice slug to replay, e.g. "narrator-alto".' },
      preset: { type: 'string', description: 'Preset/speaker name the running model ships, e.g. F1-F5 or M1-M5 on Supertonic (see tiiny_speech_voices).' },
      instructions: { type: 'string', description: 'Style instruction applied on top of a preset voice (emotion, pace, delivery), when the model supports it.' },
      ...SPEECH_ARGS,
    }, ['text']),
    output: { schema: speechResultSchema(), render: (_args, value) => renderSpeechResult(value), presentationMeta: (_args, value) => (value && value.path ? { path: value.path } : {}) },
    async execute(args, exec) {
      const text = String(args.text ?? '').trim()
      if (!text) throw new Error('text is required.')
      const request = resolveVoiceRequest(args, await conversationVoiceLibrary(child, exec, config))
      if (!request) {
        throw new Error('Choose a voice: describe="…" for a new one, voice="<slug>" for a saved one, or preset="F1" for a shipped one. '
          + 'List what exists with tiiny_speech_voices.')
      }
      const label = request.savedVoice ? `Voice ${request.savedVoice.slug}: ${text.slice(0, 50)}`
        : request.description && !request.reference ? `Design ${request.name ?? '(one-off)'}: ${text.slice(0, 50)}`
        : `Speech ${request.preset ?? ''}: ${text.slice(0, 50)}`
      return await runSpeechTool(child, exec, config, { request: { ...request, text }, args, kind: 'speech', label })
    },
  })

  registerGuarded(child.tools, config, textTool({
    name: 'tiiny_speech_voices',
    description: 'List what this Tiiny can speak with: the running speech models and their voice-control modes (design, clone, custom_voice), each model\'s preset/speaker names and languages, and the saved voice library. '
      + 'Use it before choosing a preset or to see which saved voices exist.',
    parameters: params({ model: { type: 'string', description: 'Optional running speech model id to detail.' } }),
    async execute(args) {
      const models = await speechInstances(config)
      const voices = readVoiceLibrary(config.voicesDir ?? undefined)
      const lines = []
      if (models.length === 0) {
        lines.push('No speech model is running on the device. Load one with tiiny_load (Qwen/Qwen3-TTS-12Hz-1.7B-VoiceDesign for described voices, Supertone/supertonic-3 for presets).')
      } else {
        lines.push(`Running speech models (${models.length}):`)
        for (const meta of models) {
          const bits = [meta.id, `modes: ${meta.modes.join(', ') || 'none'}`, meta.supported.length ? `catalog: ${meta.supported.join(', ')}` : null, `port ${meta.port}`].filter(Boolean)
          lines.push(`- ${bits.join(' | ')}`)
          const extras = []
          if (meta.speakers.length) extras.push(`presets: ${meta.speakers.slice(0, 24).join(', ')}`)
          if (meta.languages.length) extras.push(`languages: ${meta.languages.join(', ')}`)
          if (meta.sample_rate) extras.push(`${meta.sample_rate} Hz`)
          if (extras.length) lines.push(`    ${extras.join(' · ')}`)
        }
      }
      lines.push(formatVoiceLibrary(voices))
      return lines.join('\n')
    },
  }))
}



// ---------------------------------------------------------------------------
// Model management: download, import, delete, and firmware upgrade
// ---------------------------------------------------------------------------
//
// These are destructive or long operations that change the device for every
// session, so they are Settings-only by design (no agent tool), and each one
// runs through the harness job registry so it has a stop control and a notice.
//
// Downloads and imports are driven by the Tiiny CLI: its table output is the
// progress feed (the device's newer job API is not served on this firmware).
// Deletes go through the CLI too, because it refuses a downloaded-but-loaded
// model instead of tearing an in-use instance out from under another agent.
// Firmware upgrade runs only the CLI's own commands, never a hand-built request.

const DOWNLOAD_POLL_MS = 2000

function parseTable(text) {
  const rows = []
  let header = null
  for (const line of text.split('\n')) {
    const trimmed = line.trim()
    if (!trimmed.startsWith('|')) continue
    const cells = trimmed.split('|').slice(1, -1).map((c) => c.trim())
    if (cells.every((c) => /^[-+]+$/.test(c) || c === '')) continue
    if (header === null) { header = cells; continue }
    const row = {}
    header.forEach((h, i) => { row[h] = cells[i] })
    rows.push(row)
  }
  return { header, rows }
}

/** Current download/import tasks as the CLI reports them. */
async function deviceDownloadTasks() {
  let text
  try {
    text = await runTiiny(['downloads', 'ls'], 20000)
  } catch (error) {
    return { ok: false, error: String(error?.message ?? error), tasks: [] }
  }
  const { rows } = parseTable(text)
  const tasks = rows.map((row) => {
    const progress = Number.parseFloat(row.Progress ?? '0')
    const size = Number(row.TotalSize)
    return {
      name: row.ResourceName ?? '',
      type: row.ResourceType ?? '',
      totalBytes: Number.isFinite(size) ? size : null,
      percent: Number.isFinite(progress) ? progress : 0,
    }
  })
  return { ok: true, tasks }
}

/** Upgrade state from the device (current vs available firmware). */
async function firmwareState(config) {
  const installed = existsSync(TIINY_BIN)
  let cliVersion = null
  if (installed) {
    // `tiiny` has no --version flag; the binary name carries the release.
    const name = execFileSync('readlink', ['-f', TIINY_BIN], { encoding: 'utf8' }).trim()
    cliVersion = (String(name).match(/v?(\d+\.\d+\.\d+)/) ?? [null])[1] ?? null
  }
  const status = await settle(vhost(config, 'hardware-upgrade.api.tiiny', '/api/upgrade/status'))
  const data = status.ok ? status.value?.data ?? null : null
  return {
    cli: { installed, version: cliVersion },
    device: data ? {
      current: data.current_version ?? null,
      available: data.available_version ?? null,
      updateAvailable: Boolean(data.update_available),
      phase: data.upgrade_process?.status ?? null,
      step: data.upgrade_process?.current_step ?? null,
      osVersion: data.upgrade_process?.os_version ?? null,
      target: data.upgrade_process?.target_version ?? null,
    } : null,
    reachable: status.ok,
  }
}

/** Is the named model holding the NPU (so a delete would be refused or harmful)? */
async function modelInUse(config, model) {
  const state = await deviceModelState(config)
  return state.runningIds.includes(model) || state.pendingIds.includes(model)
}


/** Poll the CLI's download table while a download/import runs, for job progress. */
function pollDownload(kind, subject, onProgress, isStopped = () => false) {
  let stop = false
  const tick = async () => {
    if (stop || isStopped()) return
    const tasks = await deviceDownloadTasks()
    const mine = tasks.ok ? tasks.tasks.find((t) => subject.includes(t.name) || t.name.includes(subject.split('/').pop())) : null
    if (mine) onProgress(`${kind === 'import' ? 'importing' : 'downloading'} ${mine.name}: ${mine.percent}% of ${mine.totalBytes ? `${(mine.totalBytes / 1024 ** 3).toFixed(1)} GiB` : 'unknown size'}`)
    else if (tasks.ok) onProgress(`${kind} in progress (the device has not reported the task yet)`)
    setTimeout(tick, DOWNLOAD_POLL_MS)
  }
  void tick()
  return () => { stop = true }
}
/**
 * Image models with the resolution each one recommends in its own description.
 * The device documents these per model (Qwen-Image: 2048x2048 recommended,
 * Z-Image: 512x512 native), so the default size is a device fact, not a guess.
 */
async function imageModelSummary(config) {
  const installed = (await api(config, '/api/v1/models/').catch(() => ({ data: [] })))?.data ?? []
  return installed
    .filter((m) => m.type === 'Text-to-Image')
    .map((m) => {
      const desc = String(m.desc ?? '')
      const recommended = /(\d{3,4}x\d{3,4}) is the recommended resolution/i.exec(desc)?.[1]
        ?? /(\d{3,4}x\d{3,4}) is the fastest, native resolution/i.exec(desc)?.[1]
        ?? null
      const verified = (desc.match(/verified to work well[^.]*/i)?.[0] ?? '').match(/\d{3,4}x\d{3,4}/g) ?? []
      return {
        model: m.model_id,
        name: m.display_name ?? m.name ?? m.model_id,
        recommended,
        verified: [...new Set(verified)].slice(0, 12),
        canEdit: (m.supported ?? []).includes('Image Editing'),
      }
    })
}

/**
 * Read-only storage audit. Reports what a prune would touch: models useless on
 * this firmware, superseded duplicates, and what has not run in a long time —
 * never auto-deleting, and never proposing a model that holds the NPU.
 */
async function cleanupAudit(config) {
  const [storage, installed, state, running] = await Promise.all([
    settle(api(config, '/api/v1/models/storage')),
    api(config, '/api/v1/models/').catch(() => ({ data: [] })),
    deviceModelState(config).catch(() => ({ runningIds: [], pendingIds: [], instances: [], npu: null })),
    settle(api(config, '/api/v1/models/running')),
  ])
  const instances = new Map((running.ok ? running.value?.instances?.running ?? [] : []).map((i) => [i.model_id, i]))
  const npuById = new Map(((state.npu?.models) ?? []).map((m) => [m.model_id, m]))
  const byId = new Map((installed?.data ?? []).map((m) => [m.model_id, m]))
  const overhead = new Map()
  const weights = new Map()
  if (storage.ok && Array.isArray(storage.value?.data?.models)) {
    for (const entry of storage.value.data.models) {
      const artifacts = entry.artifact_sizes ?? {}
      overhead.set(entry.model_id, entry.docker_total_size ?? entry.docker_size ?? 0)
      weights.set(entry.model_id, (artifacts.model_output ?? 0) + (artifacts.hf_model ?? 0))
    }
  }
  const rows = []
  for (const [model, meta] of byId) {
    const size = meta.size ?? weights.get(model) ?? 0
    const inUse = state.runningIds.includes(model) || state.pendingIds.includes(model)
    const reasons = []
    // Voice-clone models are listed with audio input but this firmware cannot
    // speak a reference clip (documented in the README), so they are dead weight.
    // Only flag what is verifiably dead: a voice-clone runtime's only use here
    // is a reference clip, which this firmware rejects (README, tested 2026-12).
    const cloneOnly = (meta.supported ?? []).some((x) => /voice clone/i.test(x))
      && !(meta.supported ?? []).some((x) => /voice design|custom voice|multi-speaker/i.test(x))
    if (cloneOnly && meta.type === 'Text-to-Speech') reasons.push('voice cloning is unsupported by this firmware')
    const instance = instances.get(model) ?? null
    const npuEntry = npuById.get(model) ?? null
    // One state per row: serving, held in memory without serving, or on disk.
    const servingState = instance ? 'running' : npuEntry ? 'loaded' : 'installed'
    rows.push({
      model,
      name: meta.display_name ?? meta.name ?? model.split('/').pop(),
      type: meta.type,
      sizeBytes: size,
      downloaded: meta.downloaded_time ?? null,
      inUse,
      servingState,
      npuPercent: npuEntry?.npu_usage ?? instance?.npu_usage ?? null,
      port: instance?.port ?? null,
      lastUsed: instance?.last_inference_time ?? instance?.use_time ?? meta.downloaded_time ?? null,
      params: meta.params ?? null,
      input: meta.input ?? null,
      reasons,
    })
  }
  // No "superseded" guess: two models that share a name family are not
  // necessarily interchangeable (Qwen3-ASR and Qwen3-Embedding share a stem),
  // and a wrong guess here puts a working model on a delete list.
  for (const row of rows) {
    row.reason = row.reasons.length ? row.reasons.join('; ') : null
  }
  const suggested = rows.filter((r) => !r.inUse && r.reasons.length > 0)
  return {
    dryRun: true,
    disk: storage.ok ? storage.value?.data?.total_size_human ?? null : null,
    overheadBytes: [...overhead.values()].reduce((a, b) => a + b, 0),
    models: rows.sort((a, b) => b.sizeBytes - a.sizeBytes),
    suggested,
    prunableBytes: suggested.reduce((sum, r) => sum + r.sizeBytes, 0),
    suggestedIds: suggested.map((r) => r.model),
    note: 'Nothing is deleted without an explicit confirmed list. Loaded models are never suggested.',
  }
}

/** Queue a Settings operation on the job registry. Returns a job id. */
function startSettingsJob(ctx, { kind, label, work }) {
  const controller = new AbortController()
  const localId = `tiiny-${randomUUID().replace(/-/g, '').slice(0, 12)}`
  const entry = { id: localId, kind, label, sessionId: null, status: 'running', progress: 'starting', percent: null, eta: null, startedAt: Date.now(), finishedAt: null, result: null, error: null, cancel: () => controller.abort() }
  tiinyJobs.set(localId, entry)
  const settleEntry = (outcome) => {
    entry.status = outcome.status
    entry.finishedAt = Date.now()
    if (outcome.status === 'completed') { entry.result = outcome.result ?? null; entry.resultPath = /(?:saved: |--> )([^\s]+)/i.exec(entry.result ?? '')?.[1] ?? null } else { entry.error = outcome.detail ?? 'failed' }
    const sweep = () => {
      const gracePassed = Date.now() - entry.finishedAt > 30000
      const gone = !entry.resultPath || !existsSync(entry.resultPath)
      if ((gracePassed && (entry.delivered || gone)) || Date.now() - entry.finishedAt > 300000) { tiinyJobs.delete(entry.id) } else setTimeout(sweep, 15000)
    }
    setTimeout(sweep, 30000)
  }
  const runWork = async (job = null) => {
    try {
      const result = await work({ signal: controller.signal, onProgress: (line) => { entry.progress = line; job?.updateProgress(line) } })
      job?.append(`${result ?? 'done'}\n`, { channel: 'stdout' })
      const outcome = { status: 'completed', result: typeof result === 'string' ? result : undefined }
      settleEntry(outcome)
      return outcome
    } catch (error) {
      const aborted = controller.signal.aborted
      const detail = aborted ? 'cancelled' : String(error?.message ?? error)
      job?.append(`${detail}\n`, { channel: 'stderr' })
      const outcome = { status: aborted ? 'killed' : 'failed', detail }
      settleEntry(outcome)
      return outcome
    }
  }
  const jobs = ctx.get('jobs')
  if (jobs) {
    try {
      let currentId = null
      jobs.start({
        kind: 'tiiny',
        label,
        run(job) {
          // The hook runs synchronously: capture the registry id here and
          // report it, so job_output/job_kill and the strip name one job.
          currentId = job.id
          entry.previousId ??= localId
          entry.id = job.id
          tiinyJobs.set(job.id, entry)
          return { cancel: () => controller.abort(), done: runWork(job) }
        },
      })
      return currentId ?? localId
    } catch (error) {
      entry.progress = `running without the job registry (${String(error?.message ?? error).slice(0, 120)})`
    }
  }
  void runWork()
  return entry.id
}

// ---------------------------------------------------------------------------
// Sculta-Pipe CAD: local parametric 3D modeling on the plugin's own WASM engine.
// No device, no GPU, no network. Scripts and parts persist per conversation.
// ---------------------------------------------------------------------------

/** Export formats Sculta writes, chosen by file extension. */
const CAD_EXPORT_FORMATS = new Set(['glb', 'step', '3mf', 'stl', 'obj', 'svg', 'png'])

/** "part.STP" and "part.step" are the same format. */
function cadFormatFor(target) {
  const dot = target.lastIndexOf('.')
  if (dot < 0) return undefined
  const extension = target.slice(dot + 1).toLowerCase()
  return extension === 'stp' ? 'step' : extension
}

/** Write one export path from a live session; returns a one-line receipt. */
function writeCadExport(session, target, { part, size, view, scene }) {
  const format = cadFormatFor(target)
  if (format === undefined || !CAD_EXPORT_FORMATS.has(format)) {
    throw new Error(`Unsupported export "${target}"; use one of ${[...CAD_EXPORT_FORMATS].join(', ')}.`)
  }
  const absolute = resolve(target)
  let bytes
  if (scene && format === 'png') bytes = session.exportScenePngBytes(size, view)
  else if (scene && format === 'svg') bytes = Buffer.from(session.exportSceneSvg(), 'utf8')
  else if (scene) bytes = session.exportSceneBytes(format)
  else if (format === 'png') bytes = session.exportViewPngBytes({ part, size, view, scene: false })
  else bytes = session.exportBytes(format, { part })
  const buffer = Buffer.isBuffer(bytes) ? bytes : Buffer.from(bytes)
  mkdirSync(dirname(absolute), { recursive: true })
  writeFileSync(absolute, buffer)
  return `${absolute} (${buffer.length} bytes)`
}

export function apply(ctx, config = {}) {
  registerGuarded(ctx.tools, config, textTool({
    name: 'tiiny_assets',
    description: 'Curate what this workspace has generated: list the asset store, inspect one, approve or reject it with a reason, copy one into the workspace, or prune rejected ones. '
      + 'Every produced file is recorded under `.tiiny-assets/` with its model, prompt and parameters, content-addressed so identical bytes are stored once. '
      + 'Rejecting keeps the reason — that is what tells the next run what to change — and the workspace copy stays untouched unless you prune.',
    parameters: params({
      action: { type: 'string', enum: ['list', 'show', 'approve', 'reject', 'import', 'prune', 'adopt'], description: 'What to do. Default: list. adopt indexes media this workspace already contains from before the store existed.' },
      dry_run: { type: 'boolean', description: 'For adopt: report what would be indexed without writing. Default true.' },
      id: { type: 'string', description: 'Asset id, id prefix, or file name, for show/approve/reject/import.' },
      reason: { type: 'string', description: 'Why it is being rejected, in the user\'s words. Stored with the asset.' },
      path: { type: 'string', description: 'Destination inside the workspace for action=import.' },
      kind: { type: 'string', description: 'Filter by kind (image, 3d, video, music, svg) for action=list.' },
      status: { type: 'string', enum: ['approved', 'rejected', 'pending'], description: 'Filter by status for action=list.' },
      older_than_days: { type: 'number', description: 'For prune: only remove rejected assets older than this. Default 7.' },
    }),
    output: textWithFields({
      path: { type: 'string', description: 'The workspace file this action produced or referred to.' },
      assets: { type: 'integer', description: 'How many assets the listing covered.' },
    }),
    async execute(args, exec) {
      if (!exec.agent) throw new Error('The Tiiny asset store requires an agent session.')
      const cwd = await ctx.workingDirectory.ensure(exec.agent, exec.signal)
      const action = String(args.action ?? 'list')
      const describe = (record) => {
        const age = Math.round((Date.now() - Date.parse(record.createdAt)) / 3600000)
        const when = age < 48 ? `${age}h ago` : `${Math.round(age / 24)}d ago`
        return `${record.id.slice(0, 8)}  ${String(record.kind).padEnd(6)} ${record.status.padEnd(8)} ${when.padStart(7)}  ${record.name}`
          + `${record.reason ? `\n            rejected: ${record.reason}` : ''}`
      }
      if (action === 'list') {
        const records = listAssets(cwd, { kind: args.kind ?? null, status: args.status ?? null })
        if (records.length === 0) return { text: 'No assets recorded in this workspace yet.' }
        const counts = records.reduce((acc, r) => ({ ...acc, [r.status]: (acc[r.status] ?? 0) + 1 }), {})
        const total = records.reduce((sum, r) => sum + (r.bytes ?? 0), 0)
        return {
          text: [`${records.length} asset(s), ${(total / 2 ** 20).toFixed(1)} MiB on disk — ${Object.entries(counts).map(([k, v]) => `${v} ${k}`).join(', ')}`, '', ...records.slice(0, 50).map(describe)].join('\n'),
          assets: records.length,
        }
      }
      if (action === 'adopt') {
        const result = adoptAssets(cwd, { dryRun: args.dry_run !== false, limit: 500, kind: args.kind ?? null })
        if (result.dryRun) {
          return {
            text: [
              `${result.candidates} file(s) in this workspace are not in the asset store (${(result.bytes / 2 ** 20).toFixed(1)} MiB).`,
              result.sample.length ? 'First few:\n' + result.sample.map((p) => '  ' + p).join('\n') : '',
              '',
              'Call again with dry_run=false to index them. Adoption records where each file lives without copying it, so it costs no extra disk.',
            ].filter(Boolean).join('\n'),
          }
        }
        return {
          text: `Adopted ${result.adopted} file(s) (${(result.bytes / 2 ** 20).toFixed(1)} MiB), ${result.duplicates} already known. `
            + 'They are listed with kind and path; provenance says the prompt is unknown, which is the truth for files made before the store existed.',
        }
      }
      if (action === 'prune') {
        const days = Number(args.older_than_days ?? 7)
        const cutoff = Date.now() - days * 86400000
        const doomed = listAssets(cwd, { status: 'rejected' }).filter((r) => Date.parse(r.createdAt) < cutoff)
        let freed = 0
        for (const record of doomed) {
          const root = assetRoot(cwd)
          const blob = join(root, 'blobs', `${record.id}${extname(record.name)}`)
          if (existsSync(blob)) { freed += record.bytes ?? 0; rmSync(blob, { force: true }) }
          rmSync(join(root, `${record.id}.json`), { force: true })
        }
        return { text: `Pruned ${doomed.length} rejected asset(s) older than ${days} day(s), freeing ${(freed / 2 ** 20).toFixed(1)} MiB.` }
      }
      const record = findAsset(cwd, args.id)
      if (!record) throw new Error(`No asset matching "${args.id ?? ''}". Use action=list to see ids.`)
      if (action === 'show') {
        return {
          text: [
            `asset ${record.id.slice(0, 8)}  ${record.name}`,
            `kind ${record.kind}  model ${record.model ?? '—'}  ${(record.bytes / 1024).toFixed(0)} KiB`,
            `path ${record.workspacePath}`,
            `status ${record.status}${record.decidedBy ? ` (by ${record.decidedBy})` : ''}${record.reason ? ` — ${record.reason}` : ''}`,
            `prompt ${record.prompt ?? '—'}`,
            record.params ? `params ${JSON.stringify(record.params)}` : null,
            `first seen ${record.createdAt}  used ${record.uses?.length ?? 1} time(s)`,
          ].filter(Boolean).join('\n'),
          path: resolve(cwd, record.workspacePath),
        }
      }
      if (action === 'approve' || action === 'reject') {
        if (action === 'reject' && !String(args.reason ?? '').trim()) {
          throw new Error('A rejection needs a reason: it is what tells the next generation what to change.')
        }
        const next = decideAsset(cwd, record.id, { status: action === 'approve' ? 'approved' : 'rejected', reason: args.reason ?? null, by: 'tool' })
        return { text: `${record.name}: ${next.status}${next.reason ? ` — ${next.reason}` : ''}`, path: resolve(cwd, record.workspacePath) }
      }
      if (action === 'import') {
        if (!args.path) throw new Error('action=import needs a path inside the workspace.')
        if (record.status === 'rejected') throw new Error(`${record.name} was rejected${record.reason ? ` (${record.reason})` : ''}; approve it before importing.`)
        const target = record.linked
          ? (() => {
            const source = resolve(cwd, record.workspacePath)
            if (!existsSync(source)) throw new Error(`${record.name} has moved or been deleted; nothing to copy.`)
            const absolute = resolve(cwd, String(args.path))
            mkdirSync(dirname(absolute), { recursive: true })
            copyFileSync(source, absolute)
            return absolute
          })()
          : materialiseAsset(cwd, record, String(args.path))
        return { text: `Copied ${record.name} to ${relative(cwd, target)}`, path: target }
      }
      throw new Error(`Unknown action "${action}".`)
    },
  }))

  registerGuarded(ctx.tools, config, textTool({
    name: 'tiiny_capabilities',
    description: 'Which models on the Tiiny can actually be called, and as what. '
      + 'For every installed model: its capability, the hub endpoint that serves it, the fields that endpoint needs, or why it has none. '
      + 'Ask this before calling a model whose type you are not sure about — an SVG or music model can be installed and running and still have no reachable endpoint.',
    parameters: params({ view: { type: 'string', enum: ['installed', 'running'], description: 'Only show models that are currently loaded. Default installed.' } }),
    output: textWithFields({
      models: {
        type: 'array',
        description: 'One row per model: what it is, whether it is loaded, and the endpoint that can call it (null when none can).',
        items: {
          type: 'object', additionalProperties: false,
          properties: {
            model: { type: 'string' }, type: { type: 'string' }, capability: { type: 'string' }, loaded: { type: 'boolean' },
            endpoint: { type: 'string' }, call: { type: 'string' }, reason: { type: 'string' }, sizeGiB: { type: 'number' },
          },
        },
      },
    }),
    async execute(args) {
      const wanted = args.view === 'running' ? 'running' : 'installed'
      const [installed, running, hubModels] = await Promise.all([
        api(config, '/api/v1/models/'),
        api(config, '/api/v1/models/running').catch(() => ({})),
        call(config, '/v1/models', { host: 'openai.api.tiiny', timeoutMs: 8000 }).catch(() => null),
      ])
      const runningIds = (running?.instances?.running ?? []).map((m) => m.model_id)
      const hubById = new Map((hubModels?.data ?? []).map((m) => [m.id, m]))
      const rows = []
      for (const meta of installed?.data ?? []) {
        const loaded = runningIds.includes(meta.model_id)
        if (wanted === 'running' && !loaded) continue
        const mapped = surfaceFor(meta, hubById.get(meta.model_id) ?? null)
        rows.push({
          model: meta.model_id,
          type: meta.type,
          capability: mapped.capability,
          loaded,
          endpoint: mapped.surface?.endpoint ?? null,
          call: mapped.surface?.call ?? null,
          reason: mapped.reason ?? null,
          sizeGiB: Number((meta.size / 2 ** 30).toFixed(1)),
        })
      }
      const callable = rows.filter((r) => r.endpoint)
      const notCallable = rows.filter((r) => !r.endpoint)
      const lines = [`${rows.length} model(s), ${wanted}:`, '']
      if (callable.length > 0) {
        lines.push('Callable through the hub:')
        for (const r of callable) {
          lines.push(`- ${r.model}${r.loaded ? ' (running)' : ''}`)
          lines.push(`    ${r.endpoint}  ·  ${r.call}`)
        }
      }
      if (notCallable.length > 0) {
        lines.push('')
        lines.push('No hub endpoint — do not build a call around these:')
        for (const r of notCallable) lines.push(`- ${r.model} — ${r.reason}`)
      }
      return { text: lines.join('\n'), models: rows }
    },
  }))

  // Speech-to-text and embeddings: real device capabilities with no tool until now.
  registerGuarded(ctx.tools, config, textTool({
    name: 'tiiny_transcribe',
    description: 'Transcribe an audio file with the Tiiny (Qwen3-ASR and similar): speech to text, on the device. '
      + 'Pass a path to a WAV/MP3/FLAC/M4A file; the ASR model is loaded if needed. '
      + 'Measured at about 16x realtime on firmware 0.1.64, so a minute of audio takes seconds.',
    parameters: params({
      audio_path: { type: 'string', description: 'Audio file to transcribe, relative to the working directory.' },
      model: { type: 'string', description: 'ASR model id. Omit to use whatever ASR model is running, else the first installed.' },
      language: { type: 'string', description: 'Optional ISO language hint, when the model takes one.' },
      save_path: { type: 'string', description: 'Where to write the transcript as text. Omit to return it only.' },
    }, ['audio_path']),
    timeoutMs: 600000,
    output: {
      schema: {
        type: 'object', additionalProperties: false, required: ['text'],
        properties: {
          text: { type: 'string' }, model: { type: 'string' }, path: { type: 'string' },
          audioSeconds: { type: 'number' }, notes: { type: 'array', items: { type: 'string' } },
        },
      },
      render: (_args, value) => [{ type: 'text', text: value.text ? `${value.text}${value.path ? `\n\n(saved to ${value.path})` : ''}` : '(no speech detected)' }],
      presentationMeta: (_args, value) => (value.path ? { path: value.path } : {}),
    },
    async execute(args, exec) {
      if (!exec.agent) throw new Error('The Tiiny transcription tool requires an agent session.')
      const cwd = await ctx.workingDirectory.ensure(exec.agent, exec.signal)
      const path = resolve(cwd, String(args.audio_path ?? ''))
      if (!existsSync(path)) throw new Error(`No audio file at ${path}.`)
      const installed = (await api(config, '/api/v1/models/'))?.data ?? []
      const asr = installed.filter((m) => m.type === 'ASR' || (m.capabilities ?? []).includes('asr'))
      if (asr.length === 0) throw new Error('No ASR model is installed. Add one from Settings → Tiiny.')
      const state = await deviceModelState(config)
      const wanted = args.model ? asr.find((m) => m.model_id === args.model) : (asr.find((m) => state.runningIds.includes(m.model_id)) ?? asr[0])
      if (!wanted) throw new Error(`${args.model} is not an installed ASR model. Installed: ${asr.map((m) => m.model_id).join(', ')}.`)
      const loaded = await ensureModelLoaded(config, wanted.model_id, [], { exec, intent: 'transcription' })
      if (loaded.state !== 'ready') throw new Error(`Could not load ${wanted.model_id}: ${loaded.error ?? 'unknown error'}`)
      const data = readFileSync(path)
      const form = multipartForm({ model: wanted.model_id, response_format: 'json', ...(args.language ? { language: String(args.language) } : {}) }, [
        { field: 'file', name: basename(path), mediaType: sniffAudioMediaType(data, path), data },
      ])
      const response = await call(config, '/v1/audio/transcriptions', {
        method: 'POST', host: 'openai.api.tiiny', body: form.body,
        headers: { 'Content-Type': form.contentType }, signal: exec.signal, timeoutMs: 300000,
      })
      const text = String(response?.text ?? response?.data?.text ?? '').trim()
      const notes = []
      if (args.save_path) {
        const target = resolve(cwd, String(args.save_path))
        mkdirSync(dirname(target), { recursive: true })
        writeFileSync(target, `${text}\n`)
        notes.push(`Transcript written to ${target}.`)
      }
      const savedPath = args.save_path ? resolve(cwd, String(args.save_path)) : undefined
      return { text, model: wanted.model_id, ...(savedPath ? { path: savedPath } : {}), notes }
    },
  }))

  registerGuarded(ctx.tools, config, textTool({
    name: 'tiiny_embed',
    description: 'Embed text with the Tiiny (Qwen3-Embedding and similar): vectors on the device, for search, clustering or dedupe. '
      + 'Returns the dimensions and a file path rather than raw floats; pass compare=true to also get cosine similarity between the texts. '
      + 'Measured at about 20 texts/second for 1024-dimension vectors on firmware 0.1.64.',
    parameters: params({
      texts: { type: 'array', items: { type: 'string' }, description: 'Texts to embed (one vector each).' },
      model: { type: 'string', description: 'Embedding model id. Omit to use whatever embedding model is running, else the first installed.' },
      dimensions: { type: 'integer', description: 'Output vector dimensions, when the model supports truncating (Qwen3-Embedding defaults to 1024).' },
      compare: { type: 'boolean', description: 'Also return a cosine similarity matrix between the texts.' },
      save_path: { type: 'string', description: 'Where to write the vectors as JSON. Omit for tiiny-embeddings/<timestamp>.json.' },
    }, ['texts']),
    timeoutMs: 600000,
    output: {
      schema: {
        type: 'object', additionalProperties: false, required: ['count', 'dimensions'],
        properties: {
          count: { type: 'integer' }, dimensions: { type: 'integer' }, model: { type: 'string' },
          path: { type: 'string' }, similarities: { type: 'array', items: { type: 'array', items: { type: 'number' } } },
          notes: { type: 'array', items: { type: 'string' } },
        },
      },
      render: (_args, value) => {
        const lines = [`Embedded ${value.count} text(s) into ${value.dimensions}-d vectors with ${value.model.split('/').pop()}.`, `Vectors: ${value.path}`]
        if (value.similarities) {
          lines.push('', 'Cosine similarity:')
          for (const row of value.similarities) lines.push(row.map((x) => x.toFixed(3)).join('  '))
        }
        return [{ type: 'text', text: lines.join('\n') }]
      },
      presentationMeta: (_args, value) => (value.path ? { path: value.path } : {}),
    },
    async execute(args, exec) {
      const texts = (Array.isArray(args.texts) ? args.texts : []).map((t) => String(t ?? ''))
      if (texts.length === 0) throw new Error('texts must be a non-empty array of strings.')
      if (texts.length > 256) throw new Error('Too many texts: 256 per call at most.')
      if (!exec.agent) throw new Error('The Tiiny embedding tool requires an agent session.')
      const cwd = await ctx.workingDirectory.ensure(exec.agent, exec.signal)
      const installed = (await api(config, '/api/v1/models/'))?.data ?? []
      const embedders = installed.filter((m) => m.type === 'Text Embedding')
      if (embedders.length === 0) throw new Error('No embedding model is installed. Add one from Settings → Tiiny.')
      const state = await deviceModelState(config)
      const wanted = args.model ? embedders.find((m) => m.model_id === args.model) : (embedders.find((m) => state.runningIds.includes(m.model_id)) ?? embedders[0])
      if (!wanted) throw new Error(`${args.model} is not an installed embedding model. Installed: ${embedders.map((m) => m.model_id).join(', ')}.`)
      const loaded = await ensureModelLoaded(config, wanted.model_id, [], { exec, intent: 'embeddings' })
      if (loaded.state !== 'ready') throw new Error(`Could not load ${wanted.model_id}: ${loaded.error ?? 'unknown error'}`)
      const response = await call(config, '/v1/embeddings', {
        method: 'POST', host: 'openai.api.tiiny',
        body: { model: wanted.model_id, input: texts, ...(args.dimensions ? { dimensions: Number(args.dimensions) } : {}) },
        signal: exec.signal, timeoutMs: 300000,
      })
      const vectors = (response?.data ?? []).map((row) => row.embedding)
      if (vectors.length !== texts.length) throw new Error(`The device returned ${vectors.length} vectors for ${texts.length} texts.`)
      const dimensions = vectors[0]?.length ?? 0
      const target = args.save_path
        ? resolve(cwd, String(args.save_path))
        : join(cwd, 'tiiny-embeddings', `embeddings-${new Date().toISOString().replace(/[:.]/g, '-')}.json`)
      mkdirSync(dirname(target), { recursive: true })
      writeFileSync(target, JSON.stringify({ model: wanted.model_id, dimensions, texts, vectors }, null, 2))
      let similarities
      if (args.compare) {
        const dot = (a, b) => a.reduce((sum, value, i) => sum + value * b[i], 0)
        const norm = (a) => Math.sqrt(dot(a, a)) || 1
        similarities = vectors.map((a) => vectors.map((b) => Number((dot(a, b) / (norm(a) * norm(b))).toFixed(4))))
      }
      return { count: vectors.length, dimensions, model: wanted.model_id, path: target, ...(similarities ? { similarities } : {}), notes: [] }
    },
  }))

  // Two capabilities the hub serves under native (non-OpenAI) paths, documented
  // at dev.tiiny.ai: image→SVG vectorization and Jev state classification.
  registerGuarded(ctx.tools, config, textTool({
    name: 'tiiny_vectorize',
    description: 'Redraw an image as an editable SVG on the Tiiny (baidu/Unlimited-SVG): logos, diagrams, CAD drawings, photos. '
      + 'Returns the SVG file; the layers come back named (background, circle, path), so the result is editable rather than a traced mess. '
      + 'One image at a time: a second call while one runs gets 409, which this tool waits out.',
    parameters: params({
      image_path: { type: 'string', description: 'Image to vectorize, relative to the working directory.' },
      save_path: { type: 'string', description: 'Where to write the .svg. Omit for tiiny-vector/<timestamp>.svg.' },
      model: { type: 'string', description: 'SVG model id. Omit to use whatever SVG model is running, else the first installed.' },
      force: { type: 'boolean', description: 'Override the shared-device guard.' },
    }, ['image_path']),
    timeoutMs: 900000,
    output: {
      schema: {
        type: 'object', additionalProperties: false, required: ['path'],
        properties: { path: { type: 'string' }, model: { type: 'string' }, bytes: { type: 'integer' }, seconds: { type: 'number' }, notes: { type: 'array', items: { type: 'string' } } },
      },
      render: (_args, value) => [{ type: 'text', text: `SVG saved: ${value.path} (${value.bytes} bytes in ${value.seconds}s with ${String(value.model).split('/').pop()})` }],
      presentationMeta: (_args, value) => (value.path ? { path: value.path } : {}),
    },
    async execute(args, exec) {
      if (!exec.agent) throw new Error('The Tiiny vectorize tool requires an agent session.')
      const cwd = await ctx.workingDirectory.ensure(exec.agent, exec.signal)
      const source = resolve(cwd, String(args.image_path ?? ''))
      if (!existsSync(source)) throw new Error(`No image at ${source}.`)
      const installed = (await api(config, '/api/v1/models/'))?.data ?? []
      const models = installed.filter((m) => (m.capabilities ?? []).includes('svg'))
      if (models.length === 0) throw new Error('No SVG model is installed. Add baidu/Unlimited-SVG from Settings → Tiiny.')
      const state = await deviceModelState(config)
      const wanted = args.model ? models.find((m) => m.model_id === args.model) : (models.find((m) => state.runningIds.includes(m.model_id)) ?? models[0])
      if (!wanted) throw new Error(`${args.model} is not an installed SVG model.`)
      const loaded = await ensureModelLoaded(config, wanted.model_id, [], { exec, intent: 'vectorize', force: args.force === true })
      if (loaded.state !== 'ready') throw new Error(`Could not load ${wanted.model_id}: ${loaded.error ?? 'unknown error'}`)
      const target = args.save_path
        ? resolve(cwd, String(args.save_path))
        : join(cwd, 'tiiny-vector', `vector-${new Date().toISOString().replace(/[:.]/g, '-')}.svg`)
      const data = readFileSync(source)
      const form = multipartForm({}, [{ field: 'image', name: basename(source), mediaType: sniffImageMediaType(data) ?? 'image/png', data }])
      const started = Date.now()
      let response
      for (let attempt = 0; attempt < 20; attempt++) {
        try {
          response = await call(config, '/v1/svg/vectorize', {
            method: 'POST', host: 'openai.api.tiiny', body: form.body,
            headers: { 'Content-Type': form.contentType }, raw: true, signal: exec.signal, timeoutMs: 600000,
          })
          break
        } catch (error) {
          // 409 means the single-conversion slot is busy; wait for health, then retry.
          if (!/failed \(409\)/.test(String(error?.message ?? error)) || attempt === 19) throw error
          await sleep(3000)
        }
      }
      const bytes = Buffer.isBuffer(response) ? response : Buffer.from(response?.data ?? '')
      if (bytes.length === 0 || !/^<\?xml|^<svg/i.test(bytes.subarray(0, 200).toString('utf8').trim())) {
        throw new Error('The device returned something that is not an SVG.')
      }
      mkdirSync(dirname(target), { recursive: true })
      writeFileSync(target, bytes)
      recordAsset(cwd, { path: target, kind: 'svg', model: wanted.model_id, prompt: basename(source), mediaType: 'image/svg+xml' })
      const seconds = Number(((Date.now() - started) / 1000).toFixed(1))
      return { path: target, model: wanted.model_id, bytes: bytes.length, seconds, notes: [] }
    },
  }))

  registerGuarded(ctx.tools, config, textTool({
    name: 'tiiny_classify',
    description: 'Ask a decision model (Jev / "systemone") to answer questions about a piece of text or an image, with probabilities. '
      + 'This is not a chat model: you send one state plus named questions, and get an answer and confidence per question. '
      + 'Question types: "choice" (pick one criterion), "noul" (yes/no probability), "score" (ranked criteria). '
      + 'Cheap and fast: a small model rates routing, intent, anger, urgency and similar.',
    parameters: params({
      state: { type: 'string', description: 'The thing to evaluate: a message, a description of an image, a transcript.' },
      questions: {
        type: 'object',
        description: 'Named questions. Each is {type: "choice"|"noul"|"score", instructions, criteria?}. criteria is an object of {label: null} for choice, or an array of labels for score.',
        additionalProperties: true,
      },
      model: { type: 'string', description: 'Decision model id. Omit to use whatever classification model is running, else the first installed.' },
      force: { type: 'boolean', description: 'Override the shared-device guard.' },
    }, ['state', 'questions']),
    timeoutMs: 600000,
    output: {
      schema: {
        type: 'object', additionalProperties: false, required: ['answers'],
        properties: { model: { type: 'string' }, answers: { type: 'object', additionalProperties: true }, usage: { type: 'object', additionalProperties: true }, notes: { type: 'array', items: { type: 'string' } } },
      },
      render: (_args, value) => {
        const lines = [`Answers from ${String(value.model).split('/').pop()}:`]
        for (const [name, answer] of Object.entries(value.answers ?? {})) {
          if (answer.choice !== undefined) {
            const best = Object.entries(answer.probabilities ?? {}).sort((a, b) => b[1] - a[1])[0]
            lines.push(`- ${name}: ${answer.choice} (${(best ? best[1] * 100 : 0).toFixed(1)}% confidence)`)
          } else if (answer.noul !== undefined) {
            lines.push(`- ${name}: ${(answer.noul * 100).toFixed(1)}%`)
          } else lines.push(`- ${name}: ${JSON.stringify(answer).slice(0, 120)}`)
        }
        return [{ type: 'text', text: lines.join('\n') }]
      },
    },
    async execute(args, exec) {
      const state = String(args.state ?? '').trim()
      if (!state) throw new Error('state is required.')
      const questions = args.questions
      if (!questions || typeof questions !== 'object' || Object.keys(questions).length === 0) throw new Error('questions must be a non-empty object.')
      const installed = (await api(config, '/api/v1/models/'))?.data ?? []
      const models = installed.filter((m) => m.type === 'Text Classification' || (m.capabilities ?? []).includes('systemone'))
      if (models.length === 0) throw new Error('No text-classification model is installed. Add vllm-sr/d3-lite or similar from Settings → Tiiny.')
      const running = await deviceModelState(config)
      const wanted = args.model ? models.find((m) => m.model_id === args.model) : (models.find((m) => running.runningIds.includes(m.model_id)) ?? models[0])
      if (!wanted) throw new Error(`${args.model} is not an installed classification model.`)
      const loaded = await ensureModelLoaded(config, wanted.model_id, [], { exec, intent: 'classification', force: args.force === true })
      if (loaded.state !== 'ready') throw new Error(`Could not load ${wanted.model_id}: ${loaded.error ?? 'unknown error'}`)
      const response = await call(config, '/v1/systemone', {
        method: 'POST', host: 'openai.api.tiiny', body: { model: wanted.model_id, state, questions }, signal: exec.signal, timeoutMs: 300000,
      })
      return { model: wanted.model_id, answers: response?.answers ?? {}, usage: response?.usage ?? {}, notes: [] }
    },
  }))

  registerGuarded(ctx.tools, config, textTool({
    name: 'tiiny_activity',
    description: 'Show what the Tiiny is doing right now and who is doing it: running models with their in-flight request counts, models loading, '
      + 'in-flight video jobs, and the leases other agent sessions hold on the device. '
      + 'Ask this before starting a long render or loading a model: the device is shared, and a load that does not fit will displace another session mid-work.',
    parameters: params(),
    output: textWithFields({
      npuFree: { type: 'number', description: 'Free NPU units, when the device reports them.' },
      working: { type: 'array', description: 'Models computing right now.', items: { type: 'object', additionalProperties: true } },
      loaded: { type: 'array', description: 'Models in NPU memory, with port and in-flight requests.', items: { type: 'object', additionalProperties: true } },
      pending: { type: 'array', items: { type: 'string' } },
      jobs: { type: 'array', description: 'Video or 3D jobs in flight.', items: { type: 'object', additionalProperties: true } },
      holders: { type: 'array', description: 'Leases other sessions hold.', items: { type: 'object', additionalProperties: true } },
    }),
    async execute(args, exec) {
      const session = exec?.agent?.id ?? null
      const [npu, running, videos] = await Promise.all([
        settle(api(config, '/api/v1/models/npu/status')),
        settle(api(config, '/api/v1/models/running')),
        settle(call(config, '/v1/videos', { host: 'openai.api.tiiny', timeoutMs: 8000 })),
      ])
      const instances = running.ok ? running.value?.instances?.running ?? [] : []
      const pending = running.ok ? running.value?.pending ?? [] : []
      const jobs = videos.ok ? (videos.value?.data ?? []).filter((v) => !['completed', 'failed'].includes(String(v.status))) : []
      const leases = liveLeases()
      const mine = leases.filter((l) => l.session === session)
      const others = leases.filter((l) => l.session !== session)
      const free = npu.ok ? npu.value?.npu_available ?? null : null
      const computing = instances.filter((m) => Number(m.active_request_count ?? 0) > 0)

      const lines = []
      lines.push(computing.length > 0
        ? `The Tiiny is WORKING: ${computing.map((m) => `${m.model_id.split('/').pop()} (${m.active_request_count} request(s))`).join(', ')}.`
        : instances.length > 0 ? 'The Tiiny is idle: models are loaded, nothing is computing.' : 'No models are loaded; the device is idle.')
      if (free !== null) lines.push(`NPU free: ${free}%`)
      if (instances.length > 0) {
        lines.push('')
        lines.push('Loaded:')
        for (const m of instances) lines.push(`- ${m.model_id} · port ${m.port ?? '?'} · ${m.active_request_count ?? 0} request(s) in flight`)
      }
      if (pending.length > 0) lines.push(`Loading: ${pending.join(', ')}`)
      if (jobs.length > 0) {
        lines.push('')
        lines.push('Jobs in flight:')
        for (const j of jobs) lines.push(`- ${j.id} ${j.model ?? ''} ${j.status} ${j.progress ?? 0}%`)
      }
      lines.push('')
      if (mine.length > 0) lines.push(`Your session holds: ${describeHolders(mine).join(' | ')}`)
      if (others.length > 0) {
        lines.push('Other sessions hold:')
        for (const line of describeHolders(others)) lines.push(`- ${line}`)
      } else {
        lines.push('No other session holds a lease.')
      }
      lines.push('')
      lines.push(computing.length > 0 || others.length > 0
        ? 'Loading a model that does not fit will now be refused unless you pass force: true.'
        : 'The device is yours: a load that fits will not displace anyone.')
      const text = lines.join('\n')
      return {
        text,
        npuFree: free,
        working: computing.map((m) => ({ model: m.model_id, requests: m.active_request_count })),
        loaded: instances.map((m) => ({ model: m.model_id, port: m.port ?? null, requests: m.active_request_count ?? 0 })),
        pending,
        jobs: jobs.map((j) => ({ id: j.id, model: j.model ?? null, status: j.status, progress: j.progress ?? 0 })),
        holders: others,
      }
    },
  }))

  registerGuarded(ctx.tools, config, textTool({
    name: 'tiiny_status',
    description: 'Show the Tiiny Pocket device status: NPU utilization, loaded models, CPU/RAM, and hardware device health. '
      + 'Also returns those numbers as fields, so a caller can branch on free NPU without parsing the text.',
    parameters: params(),
    output: statusOutput(),
    async execute() {
      const { address } = resolveConnection(config)
      const [npu, running, hardware] = await Promise.all([
        api(config, '/api/v1/models/npu/status'),
        api(config, '/api/v1/models/running'),
        api(config, '/api/v1/npu/status').catch(() => null),
      ])
      return {
        address,
        text: formatStatus(address, npu, running, hardware),
        npuUsed: npu?.npu_used ?? null,
        npuFree: npu?.npu_available ?? null,
        npuTotal: npu?.npu_total ?? null,
        loaded: (npu?.models ?? []).map((m) => ({ model: m.model_id, npuPercent: m.npu_usage ?? null, status: m.status ?? null })),
        running: (running?.instances?.running ?? []).map((i) => ({ model: i.model_id, port: i.port ?? null })),
        pending: running?.pending ?? [],
        cpuPercent: hardware?.cpu?.total_percent ?? null,
        memoryPercent: hardware?.memory?.usage_percent ?? null,
      }
    },
  }))

  registerGuarded(ctx.tools, config, textTool({
    name: 'tiiny_models',
    description: 'List models. view=installed (default) shows what is downloaded with size and declared NPU share, '
      + 'store shows the online catalogue, running shows what is in memory with its port and in-flight requests. '
      + 'Cheap and read-only. To learn which endpoint a model can be called on, use tiiny_capabilities.',
    parameters: params({
      view: { type: 'string', enum: ['installed', 'store', 'running'], description: 'Which model list to return. Defaults to installed.' },
      limit: { type: 'number', description: 'Maximum store entries to print. Defaults to 40.' },
    }),
    async execute(args) {
      const view = args.view ?? 'installed'
      if (view === 'store') {
        const limit = Number.isFinite(args.limit) && args.limit > 0 ? Math.floor(args.limit) : 40
        return formatStore(await api(config, '/api/v1/models/online_models'), limit)
      }
      if (view === 'running') return formatRunning(await api(config, '/api/v1/models/running'))
      if (view === 'installed') return formatInstalled(await api(config, '/api/v1/models/'))
      throw new Error(`Unknown view "${view}". Use installed, store, or running.`)
    },
  }))

  registerGuarded(ctx.tools, config, textTool({
    name: 'tiiny_load',
    timeoutMs: 1800000,
    description: 'Load a downloaded model into NPU memory. Measured: 2-4 s for a small model, ~10 s for a 35B one, ~60 s for a 45 GiB one; '
      + 'weights stay in page cache, so reloading is usually faster than the first load. '
      + 'If the model does not fit, the device evicts something to make room; this call refuses when that something is another session\'s work '
      + 'or the model running this conversation, unless force: true. Watch progress with tiiny_status or tiiny_activity.',
    parameters: params({ model: { type: 'string', description: 'Model id, for example Qwen/Qwen3.6-35B-A3B.' } }, ['model']),
    async execute(args) {
      const model = String(args.model ?? '').trim()
      if (!model) throw new Error('model is required.')
      const result = await api(config, `/api/v1/models/${encodeURIComponent(model)}/start`, { method: 'POST' })
      const note = typeof result === 'object' && result?.message ? result.message : JSON.stringify(result)
      return `${note}\nLoading is asynchronous; poll tiiny_status until the model reports running.`
    },
  }))

  registerGuarded(ctx.tools, config, textTool({
    name: 'tiiny_unload',
    timeoutMs: 300000,
    description: 'Unload a model by id, or model="all" to unload everything, freeing its NPU share immediately - this is how you make room. '
      + 'Unloading releases this session\'s lease, so other agents stop being blocked by it. Installed models are only evicted from memory, never deleted.',
    parameters: params({ model: { type: 'string', description: 'Model id to unload, or "all".' } }, ['model']),
    async execute(args, exec) {
      const model = String(args.model ?? '').trim()
      if (!model) throw new Error('model is required (use "all" to unload everything).')
      const session = exec?.agent?.id ?? null
      if (model.toLowerCase() === 'all') {
        const result = await api(config, '/api/v1/models/unload_all', { method: 'POST' })
        const stopped = result?.stopped_models ?? []
        const failed = result?.failed_models ?? []
        if (stopped.length > 0) releaseModels({ session, models: stopped })
        return `Stopped ${stopped.length} model(s)${stopped.length ? `: ${stopped.join(', ')}` : ''}.${failed.length ? ` Failed: ${failed.join(', ')}` : ''}`
      }
      const result = await api(config, `/api/v1/models/${encodeURIComponent(model)}/stop`, { method: 'POST' })
      // Give the device back to the others the moment you stop using it.
      releaseModels({ session, models: [model] })
      return result?.message ?? `Unloaded ${model}.`
    },
  }))

  registerGuarded(ctx.tools, config, textTool({
    name: 'tiiny_wifi',
    timeoutMs: 300000,
    description: 'Inspect or toggle the device Wi-Fi: action=status (read-only), on, off, disconnect. '
      + 'Caution: turning Wi-Fi off or disconnecting drops every connection to the device, including this one, until it is reachable again. '
      + 'Joining a new network needs `tiiny wifi connect` in a terminal, because it prompts for a password.',
    parameters: params({
      action: { type: 'string', enum: ['status', 'on', 'off', 'disconnect'], description: 'Wi-Fi action to perform.' },
    }, ['action']),
    async execute(args) {
      const action = args.action ?? 'status'
      if (action === 'status') return await runTiiny(['wifi', 'status'])
      if (action === 'on' || action === 'off') return await runTiiny(['wifi', action, '-y'])
      if (action === 'disconnect') return await runTiiny(['wifi', 'disconnect', '-y'])
      throw new Error(`Unsupported action "${action}". Use status, on, off, or disconnect.`)
    },
  }))

  registerGuarded(ctx.tools, config, textTool({
    name: 'tiiny_jobs',
    description: 'List this conversation\'s Tiiny background jobs with live progress, ETA, status and saved paths. '
      + 'Pass job_id for one job; the id a speech or image tool returned is the harness job id, so job_output/job_kill accept it too. '
      + 'Use this instead of guessing ids: a job started before a harness restart no longer exists.',
    output: jobsOutput(),
    parameters: params({
      job_id: { type: 'string', description: 'Optional job id to inspect.' },
    }),
    async execute(args, exec) {
      const session = exec.agent?.id
      const all = [...tiinyJobs.values()].filter((entry) => !entry.sessionId || entry.sessionId === session)
      const wanted = args.job_id === undefined ? null : String(args.job_id).trim()
      const shape = (entry) => ({
        id: entry.id,
        kind: entry.kind,
        label: entry.label,
        status: entry.status,
        progress: entry.progress ?? null,
        percent: entry.percent ?? null,
        result: entry.result ?? null,
        error: entry.error ?? null,
        elapsedSec: Math.round(((entry.finishedAt ?? Date.now()) - entry.startedAt) / 1000),
      })
      if (wanted !== null) {
        const job = findTiinyJob(wanted) ?? all.find((entry) => entry.id === wanted)
        if (!job) {
          const current = all.length === 0 ? 'There are no Tiiny jobs in this conversation right now.' : `Current jobs: ${all.map((entry) => entry.id).join(', ')}.`
          throw new Error(`No Tiiny job "${wanted}". ${current} A job started before a harness restart is gone; start it again.`)
        }
        return { text: formatTiinyJob(job), jobId: job.id, job: shape(job), jobs: [shape(job)] }
      }
      return {
        text: all.length === 0 ? 'No Tiiny jobs in this conversation. Long runs start one automatically.' : all.map(formatTiinyJob).join('\n\n'),
        jobId: wanted,
        job: null,
        jobs: all.map(shape),
      }
    },
  }))

  // -------------------------------------------------------------------------
  // Sculta CAD: local parametric modeling, available with no device attached.
  // -------------------------------------------------------------------------
  const cadSessions = new Map()
  const CAD_SESSION_LIMIT = 4
  let cadEnginePromise = null

  async function cadEngine() {
    if (cadEnginePromise === null) {
      cadEnginePromise = import('sculta-3d')
        .then((module) => module.loadSculta())
        .catch((error) => {
          // An optional peer may be absent, and a failed load must not poison
          // every later call with the same rejection.
          cadEnginePromise = null
          if (error?.code === 'ERR_MODULE_NOT_FOUND') {
            throw new Error('Sculta is not installed, so the CAD tools cannot model anything yet. '
              + 'Install it once where this plugin runs: `npm install sculta-3d` (an optional peer dependency).')
          }
          throw error
        })
    }
    return await cadEnginePromise
  }

  /** One session per conversation, so scripts, parts and `tx` snapshots persist. */
  async function cadSessionFor(exec) {
    const key = exec?.agent?.id ?? 'default'
    const held = cadSessions.get(key)
    if (held !== undefined) {
      // Refresh insertion order: the least recently used session is evicted first.
      cadSessions.delete(key)
      cadSessions.set(key, held)
      return held
    }
    const session = (await cadEngine()).createSession()
    cadSessions.set(key, session)
    for (const [otherKey, otherSession] of cadSessions) {
      if (cadSessions.size <= CAD_SESSION_LIMIT) break
      cadSessions.delete(otherKey)
      try { otherSession.free() } catch { /* a session freed twice is not fatal */ }
    }
    return session
  }

  registerGuarded(ctx.tools, config, textTool({
    name: 'tiiny_cad',
    timeoutMs: 600000,
    description: 'Model a 3D part locally with Sculta-Pipe; no device and no GPU involved. '
      + 'code is a Sculta-Pipe script such as "part = box(4, 2, 0.4) | cut(cyl(0.5, 1))"; the scene persists between calls in this conversation. '
      + 'out[] writes .glb/.step/.3mf/.stl/.obj/.svg/.png files. '
      + 'action=checkpoint|undo|rollback|reset manages snapshots instead of evaluating code.',
    parameters: params({
      code: { type: 'string', description: 'Sculta-Pipe script. Required for action=eval.' },
      action: { type: 'string', enum: ['eval', 'checkpoint', 'undo', 'rollback', 'reset'], description: 'Defaults to eval.' },
      tag: { type: 'string', description: 'Checkpoint label, for action=checkpoint.' },
      out: { type: 'array', items: { type: 'string' }, description: 'Files to export; the extension picks the format.' },
      part: { type: 'string', description: 'Part to export; defaults to the last one assigned.' },
      scene: { type: 'boolean', description: 'Export every named part together (glb, png or svg).' },
      size: { type: 'integer', description: 'PNG render size in pixels.' },
      view: { type: 'string', enum: ['quad', 'front', 'back', 'right', 'left', 'top', 'iso'], description: 'PNG camera view; defaults to quad.' },
      unit: { type: 'string', enum: ['m', 'cm', 'mm', 'um', 'in', 'ft'], description: 'Model unit; defaults to metres.' },
      strict: { type: 'boolean', description: 'Roll back when the manifold checks fail. Defaults to true.' },
    }),
    output: {
      schema: {
        type: 'object', additionalProperties: false, required: ['text'],
        properties: { text: { type: 'string' }, files: { type: 'array', items: { type: 'string' } } },
      },
      render: (_args, value) => [{ type: 'text', text: value.text }],
      // A CAD export is a .glb, a .png or an .svg depending on what was asked for;
      // point the preview at the most viewable one so the pane can open it.
      presentationMeta: (_args, value) => {
        const files = Array.isArray(value && value.files) ? value.files : []
        const preferred = files.find((f) => /\.glb$/i.test(f)) ?? files.find((f) => /\.png$/i.test(f)) ?? files.find((f) => /\.svg$/i.test(f))
        return preferred ? { path: preferred } : {}
      },
    },
    async execute(args, exec) {
      const session = await cadSessionFor(exec)
      const action = args.action ?? 'eval'
      if (action !== 'eval') {
        if (!['checkpoint', 'undo', 'rollback', 'reset'].includes(action)) {
          throw new Error(`Unsupported action "${action}". Use eval, checkpoint, undo, rollback, or reset.`)
        }
        return session.tx(action, args.tag === undefined ? undefined : String(args.tag))
      }
      const code = String(args.code ?? '').trim()
      if (!code) throw new Error('code is required for action=eval.')
      const options = { strict: args.strict ?? true }
      if (args.unit !== undefined) options.unit = String(args.unit)
      const observation = session.eval(code, options)
      if (!observation.ok) throw new Error(observation.text || 'Sculta rejected the script.')
      const lines = [observation.text]
      const part = args.part === undefined ? undefined : String(args.part)
      const size = Number.isInteger(args.size) && args.size > 0 ? args.size : undefined
      const view = args.view === undefined ? undefined : String(args.view)
      const scene = args.scene === true
      const files = []
      for (const target of Array.isArray(args.out) ? args.out : []) {
        const written = writeCadExport(session, String(target), { part, size, view, scene })
        lines.push(`exported ${written}`)
        files.push(String(written))
      }
      return { text: lines.join('\n'), files }
    },
  }))

  registerGuarded(ctx.tools, config, textTool({
    name: 'tiiny_cad_inspect',
    timeoutMs: 300000,
    description: 'Inspect the local Sculta CAD scene: geometric facts for one part (planes, bores, symmetry, wall thickness), '
      + 'the craftsmanship lint with its assembly contact graph, the scene invariants, or a Sculta-Pipe language reference. '
      + 'With no arguments it reports the whole scene.',
    parameters: params({
      part: { type: 'string', description: "Report one part's compiled geometric features." },
      lint: { type: 'boolean', description: 'Run the geometric lint and contact graph.' },
      topic: { type: 'string', enum: ['deform', 'curves', 'uv', 'remesh', 'scene'], description: 'Return that language section.' },
      spec: { type: 'boolean', description: 'Return the compact Sculta-Pipe language reference.' },
    }),
    async execute(args, exec) {
      if (args.spec === true) return (await cadEngine()).spec()
      if (args.topic !== undefined) return (await cadEngine()).specTopic(String(args.topic))
      const session = await cadSessionFor(exec)
      // Both reports carry a curated `text`; the raw JSON is the fallback.
      if (args.lint === true) {
        const report = session.lint()
        return typeof report?.text === 'string' ? report.text : JSON.stringify(report)
      }
      if (args.part !== undefined) {
        const result = session.features(String(args.part))
        return typeof result?.text === 'string' ? result.text : JSON.stringify(result)
      }
      return session.inspect().text
    },
  }))

  // -------------------------------------------------------------------------
  // Headless speech: the harness can speak without a conversation.
  // -------------------------------------------------------------------------
  // -------------------------------------------------------------------------
  // Image tools: need the attachment store and the session working directory.
  // -------------------------------------------------------------------------
  ctx.inject(['attachments', 'workingDirectory'], (child) => {
    registerGuarded(child.tools, config, {
      name: 'tiiny_image_generate',
      timeoutMs: 900000,
      description: 'Generate an image on the Tiiny Pocket NPU (for example with Z-Image-Turbo or Qwen-Image). '
        + 'Returns a job id, then the saved path and (on image-capable routes) the image itself; collect the result with tiiny_jobs <id>. '
        + 'Omit model to auto-select a loaded image model; a needed model is loaded automatically, which may unload other models on the device. '
        + 'Runs in the background by default and posts the finished image to the conversation. '
        + 'Use tiiny_image_edit to modify an existing image instead.',
      parameters: params({
        prompt: { type: 'string', description: 'What to draw; be specific about subject, style, and composition.' },
        model: { type: 'string', description: 'Device image model id (see tiiny_models). Omit to auto-select.' },
        size: { type: 'string', description: 'Output size as WIDTHxHEIGHT, e.g. 1024x1024. Omit for the model default.' },
        save_path: { type: 'string', description: 'Where to save the image, absolute or relative to the session working directory. Omit for tiiny-images/ under the working directory.' },
        background: { type: 'boolean', description: 'Default true: start a harness background job and return its id at once; the finished image is posted to the conversation and the completion notice carries the path. Generating takes minutes when the image model is not loaded, so keep the default unless you know it is running. Pass false only for an already-loaded model to wait in this call.' },
              force: { type: 'boolean', description: 'Take the device even if another session is using it. The guard refuses a load that would displace a render or model another session holds; this overrides that.' },
      }, ['prompt']),
      output: {
        schema: imageResultSchema(),
        render: (_args, value) => renderImageResult(value),
        presentationMeta: (_args, value) => (value && value.path ? { path: value.path } : {}),
      },
      async execute(args, exec) {
        const prompt = String(args.prompt ?? '').trim()
        if (!prompt) throw new Error('prompt is required.')
        const size = args.size === undefined ? undefined : String(args.size).trim()
        if (size !== undefined && !/^\d{2,5}x\d{2,5}$/.test(size)) throw new Error('size must look like 1024x1024.')
        const model = args.model ? String(args.model).trim() : null
        // Effective size: explicit argument, else the configured per-model
        // default, else the model's own recommended resolution. Auto mode picks
        // the default of whichever model ends up generating.
        const defaultFor = (selected) => (config.imageDefaults && config.imageDefaults[selected]) || null
        const makeBody = (selected) => {
          const effective = size ?? defaultFor(selected)
          return { model: selected, prompt, n: 1, ...(effective === null || effective === undefined ? {} : { size: effective }) }
        }
        // Offline the agent's own model is on this NPU: a background job would suspend
        // it while the next reply is being generated. Do the swap inside this call.
        const inlineForChat = (await conversationOnDevice(config, exec)) !== null
        if (args.background !== false && !inlineForChat) {
          const jobId = startTiinyJob(child, exec, {
            kind: 'image',
            label: `Image: ${prompt.slice(0, 70)}`,
            sessionId: exec.agent?.id,
            work: async ({ signal, onProgress }) => {
              const result = await runImageOperation(config, { edit: false, model, signal, exec, makeBody, onProgress, force: args.force === true })
              const finished = await finishImage(child, exec, result, { prompt, savePath: args.save_path, label: 'generate', background: true })
              markTiinyDelivered(jobId)
              return `Image saved: ${finished.path}`
            },
          })
          return { status: 'running', jobId, notes: [] }
        }
        const result = await runImageOperation(config, { edit: false, model, signal: exec.signal, exec, makeBody, force: args.force === true })
        return await finishImage(child, exec, result, { prompt, savePath: args.save_path, label: 'generate' })
      },
    })

    registerGuarded(child.tools, config, {
      name: 'tiiny_image_edit',
      timeoutMs: 900000,
      description: 'Modify an existing image on the Tiiny Pocket NPU using an edit-capable image model (for example Qwen-Image-2.1). '
        + 'Give the source image file path and an instruction prompt; returns the saved edited image path and, on image-capable model routes, the image itself. '
        + 'Z-Image-Turbo cannot edit. Omit model to auto-select an edit-capable model; a needed model is loaded automatically. '
        + 'Runs in the background by default and posts the edited image to the conversation.',
      parameters: params({
        image_path: { type: 'string', description: 'Source image file (PNG/JPEG/WebP/GIF), absolute or relative to the session working directory.' },
        prompt: { type: 'string', description: 'How to modify the image, e.g. "make the sky sunset orange".' },
        model: { type: 'string', description: 'Device edit-capable image model id. Omit to auto-select.' },
        save_path: { type: 'string', description: 'Where to save the edited image. Omit for tiiny-images/ under the working directory.' },
        background: { type: 'boolean', description: 'Default true: start a harness background job and return its id at once; the finished image is posted to the conversation and the completion notice carries the path. Generating takes minutes when the image model is not loaded, so keep the default unless you know it is running. Pass false only for an already-loaded model to wait in this call.' },
              force: { type: 'boolean', description: 'Take the device even if another session is using it. The guard refuses a load that would displace a render or model another session holds; this overrides that.' },
      }, ['image_path', 'prompt']),
      output: {
        schema: imageResultSchema(),
        render: (_args, value) => renderImageResult(value),
        presentationMeta: (_args, value) => (value && value.path ? { path: value.path } : {}),
      },
      async execute(args, exec) {
        const prompt = String(args.prompt ?? '').trim()
        if (!prompt) throw new Error('prompt is required.')
        const rawPath = String(args.image_path ?? '').trim()
        if (!rawPath) throw new Error('image_path is required.')
        if (!exec.agent) throw new Error('The Tiiny image tools require an agent session.')
        const cwd = await child.workingDirectory.ensure(exec.agent, exec.signal)
        const sourcePath = resolve(cwd, rawPath)
        let source
        try {
          source = readFileSync(sourcePath)
        } catch (error) {
          throw new Error(`Cannot read image_path "${sourcePath}": ${error?.message ?? error}`)
        }
        if (source.length > 32 * 1024 * 1024) throw new Error('The source image is larger than 32 MiB; downscale it first.')
        const mediaType = sniffImageMediaType(source)
        if (!mediaType) throw new Error('image_path must be a PNG/JPEG/WebP/GIF file.')
        const model = args.model ? String(args.model).trim() : null
        const editFile = { data: source, mediaType, name: basename(sourcePath) }
        const makeBody = (selected) => ({ model: selected, prompt })
        // Offline the agent's own model is on this NPU: a background job would suspend
        // it while the next reply is being generated. Do the swap inside this call.
        const inlineForChat = (await conversationOnDevice(config, exec)) !== null
        if (args.background !== false && !inlineForChat) {
          const jobId = startTiinyJob(child, exec, {
            kind: 'image',
            label: `Edit image: ${prompt.slice(0, 60)}`,
            sessionId: exec.agent?.id,
            work: async ({ signal, onProgress }) => {
              const result = await runImageOperation(config, { edit: true, model, signal, exec, editFile, makeBody, onProgress, force: args.force === true })
              const finished = await finishImage(child, exec, result, { prompt, savePath: args.save_path, label: 'edit', background: true })
              markTiinyDelivered(jobId)
              return `Image saved: ${finished.path}`
            },
          })
          return { status: 'running', jobId, notes: [] }
        }
        const result = await runImageOperation(config, { edit: true, model, signal: exec.signal, exec, editFile, makeBody, force: args.force === true })
        return await finishImage(child, exec, result, { prompt, savePath: args.save_path, label: 'edit' })
      },
    })

    registerGuarded(child.tools, config, {
      name: 'tiiny_image_to_3d',
      timeoutMs: 2700000,
      description: 'Turn an image into a textured 3D mesh (GLB) on the Tiiny Pocket using Hunyuan3D-2.1. '
        + 'Runs the device pipeline shape → texture → export; it loads the model first and takes several minutes, so it returns a job id. Collect it with tiiny_jobs <id>. '
        + 'Saves the painted .glb under tiiny-3d/ in the session working directory (or save_path) and returns its path. '
        + 'The mesh is a file artifact, not an inline image; tell the user where it is and what it contains.',
      parameters: params({
        image_path: { type: 'string', description: 'Source image (PNG/JPEG/WebP/GIF), absolute or relative to the session working directory. A clean single subject on a plain background works best.' },
        save_path: { type: 'string', description: 'Where to save the .glb, absolute or relative to the working directory. Omit for tiiny-3d/ under the working directory.' },
        quality: { type: 'string', enum: ['fast', 'balance', 'quality'], description: 'Inference and asset quality tier. Omit for the device default (balance).' },
        model: { type: 'string', description: 'Image-to-3D model id (Tencent/Hunyuan3d-2.1, microsoft/TRELLIS.2-4B). Omit to use whichever is running, else the first installed.' },
        background: { type: 'boolean', description: 'Default true: start a harness background job and return its id at once. The pipeline loads the model first and runs for several minutes, so this is the only practical mode for a first run; progress and ETA appear in the conversation and the Jobs list, and the completion notice carries the saved path.' },
        preprocess: { type: 'boolean', description: 'Normalize contrast and isolate the subject before the 3D stages (default true). Turn off only when the input is already a clean, isolated cutout.' },
              force: { type: 'boolean', description: 'Take the device even if another session is using it. The guard refuses a load that would displace a render or model another session holds; this overrides that.' },
      }, ['image_path']),
      output: {
        schema: {
          type: 'object',
          additionalProperties: false,
          required: ['status'],
          properties: {
            status: { type: 'string', description: '"running" for a background job, otherwise "completed".' },
            jobId: { type: 'string', description: 'Background job id, when the run is asynchronous.' },
            path: { type: 'string', description: 'Absolute path of the saved GLB mesh (completed runs).' },
            model: { type: 'string' },
            bytes: { type: 'integer' },
            notes: { type: 'array', items: { type: 'string' } },
          },
        },
        render: (_args, value) => [{
          type: 'text',
          text: value.status === 'running'
            ? [
                `<job>${value.jobId}</job>`,
                '<status>running</status>',
                '<content>3D pipeline started in the background (shape → texture → export). The conversation is free; progress and ETA appear in the conversation card and the Jobs list, and its completion is announced automatically. To check on it, call tiiny_jobs with this exact job id (do not call job_output with no id).</content>',
                ...(value.notes ?? []).map((note) => `<note>${note}</note>`),
              ].join('\n')
            : [
                `<path>${value.path}</path>`,
                '<type>3d-model</type>',
                `<model>${value.model}</model>`,
                `<content>model/gltf-binary mesh, ${value.bytes} bytes</content>`,
                ...(value.notes ?? []).map((note) => `<note>${note}</note>`),
              ].join('\n'),
        }],
        presentationMeta: (_args, value) => (value.path ? { path: value.path } : {}),
      },
      async execute(args, exec) {
        const rawPath = String(args.image_path ?? '').trim()
        if (!rawPath) throw new Error('image_path is required.')
        if (!exec.agent) throw new Error('The Tiiny image tools require an agent session.')
        const quality = args.quality === undefined
          ? (config.threeD && config.threeD.quality) || undefined
          : String(args.quality)
        if (quality !== undefined && !['fast', 'balance', 'quality'].includes(quality)) {
          throw new Error('quality must be fast, balance, or quality.')
        }
        const cwd = await child.workingDirectory.ensure(exec.agent, exec.signal)
        const sourcePath = resolve(cwd, rawPath)
        let source
        try {
          source = readFileSync(sourcePath)
        } catch (error) {
          throw new Error(`Cannot read image_path "${sourcePath}": ${error?.message ?? error}`)
        }
        const mediaType = sniffImageMediaType(source)
        if (!mediaType) throw new Error('image_path must be a PNG/JPEG/WebP/GIF file.')
        const stamp = new Date().toISOString().replace(/[:.]/g, '-')
        const target = args.save_path
          ? resolve(cwd, String(args.save_path))
          : join(cwd, 'tiiny-3d', `${artifactStem({ prompt: basename(sourcePath), model: args.model ?? null })}.glb`)

        const run = async ({ signal, onProgress }) => {
          const result = await runImageTo3D(config, {
            image: source,
            mediaType,
            name: basename(sourcePath),
            quality,
            signal,
            onProgress,
            exec,
            force: args.force === true,
            model: args.model ?? null,
            preprocess: args.preprocess !== false && !(config.threeD && config.threeD.preprocess === false),
          })
          mkdirSync(dirname(target), { recursive: true })
          writeFileSync(target, result.bytes)
          recordAsset(cwd, { path: target, kind: '3d', model: result.model, prompt: basename(sourcePath), mediaType: 'model/gltf-binary' })
          await restoreChatModel(config, exec)
          return `3D model saved: ${target} (${result.bytes.length} bytes)`
        }

        if (args.background === false) {
          const result = await runImageTo3D(config, {
            image: source, mediaType, name: basename(sourcePath), quality, signal: exec.signal, exec, force: args.force === true,
            model: args.model ?? null,
            preprocess: args.preprocess !== false && !(config.threeD && config.threeD.preprocess === false),
          })
          mkdirSync(dirname(target), { recursive: true })
          writeFileSync(target, result.bytes)
          recordAsset(cwd, { path: target, kind: '3d', model: result.model, prompt: basename(sourcePath), mediaType: 'model/gltf-binary' })
          await restoreChatModel(config, exec)
          return {
            status: 'completed',
            path: target,
            model: result.model,
            bytes: result.bytes.length,
            notes: [...result.notes, 'Pipeline: shape → texture → export (textured GLB).'],
          }
        }
        const jobId = startTiinyJob(child, exec, {
          kind: '3d',
          label: `3D model from ${basename(sourcePath)}`,
          sessionId: exec.agent?.id,
          work: run,
        })
        return { status: 'running', jobId, notes: ['Saved under tiiny-3d/ unless save_path was given.'] }
      },
    })

    registerGuarded(child.tools, config, {
      name: 'tiiny_text_to_3d',
      timeoutMs: 2700000,
      description: 'Turn a text prompt into a textured 3D mesh (GLB). This device has no text-to-3D model, so the prompt is first rendered '
        + 'by an image model and that image goes through the 3D pipeline; the intermediate image is kept and reported. '
        + 'Takes several minutes and loads two models, so it returns a job id; collect it with tiiny_jobs <id>.',
      parameters: params({
        prompt: { type: 'string', description: 'What the object is; a single well-described subject on a plain background works best, e.g. "a brass desk lamp, product photo, plain white background".' },
        quality: { type: 'string', enum: ['fast', 'balance', 'quality'], description: '3D runtime profile. Omit for the device default.' },
        image_model: { type: 'string', description: 'Image model that renders the prompt. Omit to auto-select.' },
        model: { type: 'string', description: '3D model id (default Tencent/Hunyuan3d-2.1).' },
        save_path: { type: 'string', description: 'Where to save the .glb. Omit for tiiny-3d/. The rendered image is saved beside it.' },
        background: { type: 'boolean', description: 'Default true: return a job id at once. Pass false only to block for several minutes.' },
      }, ['prompt']),
      output: {
        schema: {
          type: 'object', additionalProperties: false, required: ['status', 'notes'],
          properties: {
            status: { type: 'string' }, jobId: { type: 'string' }, path: { type: 'string' }, imagePath: { type: 'string' },
            model: { type: 'string' }, bytes: { type: 'integer' }, notes: { type: 'array', items: { type: 'string' } },
          },
        },
        render: (_args, value) => [{
          type: 'text',
          text: value.status === 'running'
            ? [`<job>${value.jobId}</job>`, '<status>running</status>', '<content>Rendering the prompt and building the mesh in the background; the completion notice carries the saved path.</content>', ...(value.notes ?? []).map((n) => `<note>${n}</note>`)].join('\n')
            : [`<path>${value.path}</path>`, '<type>3d-model</type>', `<model>${value.model}</model>`, `<content>model/gltf-binary, ${value.bytes} bytes; rendered image at ${value.imagePath}</content>`, ...(value.notes ?? []).map((n) => `<note>${n}</note>`)].join('\n'),
        }],
        presentationMeta: (_args, value) => (value.path ? { path: value.path } : {}),
      },
      async execute(args, exec) {
        const prompt = String(args.prompt ?? '').trim()
        if (!prompt) throw new Error('prompt is required.')
        if (!exec.agent) throw new Error('The Tiiny 3D tools require an agent session.')
        const cwd = await child.workingDirectory.ensure(exec.agent, exec.signal)
        const stamp = new Date().toISOString().replace(/[:.]/g, '-')
        const stem = artifactStem({ prompt, model: args.model ?? null, params: { quality: args.quality ?? null } })
        const target = args.save_path ? resolve(cwd, String(args.save_path)) : join(cwd, 'tiiny-3d', `${stem}.glb`)
        const imageTarget = join(dirname(target), `${stem}-source.png`)

        const work = async ({ signal, onProgress }) => {
          const result = await runTextTo3D(config, {
            prompt, quality: args.quality ?? (config.threeD && config.threeD.quality) ?? undefined,
            signal, onProgress, exec, imageModel: args.image_model ?? null,
          })
          mkdirSync(dirname(target), { recursive: true })
          writeFileSync(target, result.bytes)
          recordAsset(cwd, { path: target, kind: '3d', model: result.model, prompt, mediaType: 'model/gltf-binary' })
          writeFileSync(imageTarget, result.image.bytes)
          await restoreChatModel(config, exec)
          return { path: target, imagePath: imageTarget, model: result.model, bytes: result.bytes.length, notes: result.notes }
        }

        if (args.background === false) {
          const done = await work({ signal: exec.signal })
          return { status: 'completed', ...done, notes: [...done.notes, 'Pipeline: prompt → image → shape → texture → export.'] }
        }
        const jobId = startTiinyJob(child, exec, {
          kind: '3d',
          label: `3D from prompt: ${prompt.slice(0, 50)}`,
          sessionId: exec.agent?.id,
          work: async (context) => {
            const done = await work(context)
            return `3D model saved: ${done.path} (${done.bytes} bytes; source image ${done.imagePath})`
          },
        })
        return { status: 'running', jobId, notes: ['Saves under tiiny-3d/ unless save_path was given.'] }
      },
    })

    registerGuarded(child.tools, config, {
      name: 'tiiny_text_to_video',
      timeoutMs: 4 * 60 * 60 * 1000,
      description: 'Generate a short video from a text prompt on the Tiiny, then save the .mp4. '
        + 'Measures on firmware 0.1.62: Lightricks/LTX-2.5-distilled is the recommended model — 5 s at 768x512 in 139 s, or 1344x768 in 480 s, at 46% NPU. '
        + 'Omit model to use it automatically (it is picked ahead of MiniMax-H3-Turbo, which took 3603 s for the same output). '
        + 'For LTX, width and height default to 768x512 when omitted. '
        + 'Prompt style decides quality: a terse prompt can produce an unrelated scene, so describe subject, framing, lighting and camera movement. '
        + 'A start frame conditions the shot but only on the 1344x768 canvas — that size is forced when image_path is given, because 768x512 with a start frame dies on a kernel fault after ~25 minutes. '
        + 'Duration is fixed: the device declares only 5-second canvases (121 frames at 24 fps), so get shorter shots from the edit. '
        + 'The finished file is served at /v1/videos/<id>/content for a limited time, so poll often.',
      parameters: params({
        prompt: { type: 'string', description: 'What happens in the shot, with camera and style cues.' },
        model: { type: 'string', description: 'Video model id. Omit to use Lightricks/LTX-2.5-distilled (recommended, fastest), else the fastest installed model, loading it if needed.' },
        seconds: { type: 'number', description: 'Requested clip length in seconds (Lightricks/LTX-2.5-distilled honours it; MiniMax ignores it and renders about 5 s).' },
        width: { type: 'integer', description: 'Frame width. Lightricks/LTX-2.5-distilled requires it; the tool defaults to 768 when omitted.' },
        height: { type: 'integer', description: 'Frame height. Defaults to 512 with width for LTX.' },
        fps: { type: 'integer', description: 'Output frame rate (LTX accepts 24).' },
        image_path: { type: 'string', description: 'Optional start frame, relative to the working directory, sent as the multipart field the device expects (input_reference). Forces 1344x768, the only canvas that renders conditioning.' },
        save_path: { type: 'string', description: 'Where to save the .mp4. Omit for tiiny-videos/.' },
        background: { type: 'boolean', description: 'Default true: return a job id at once and collect it with tiiny_jobs.' },
              force: { type: 'boolean', description: 'Take the device even if another session is using it. The guard refuses a load that would displace a render or model another session holds; this overrides that.' },
      }, ['prompt']),
      output: {
        schema: {
          type: 'object', additionalProperties: false, required: ['status', 'notes'],
          properties: {
            status: { type: 'string' }, jobId: { type: 'string' }, path: { type: 'string' }, model: { type: 'string' },
            bytes: { type: 'integer' }, notes: { type: 'array', items: { type: 'string' } },
          },
        },
        render: (_args, value) => [{
          type: 'text',
          text: value.status === 'running'
            ? [`<job>${value.jobId}</job>`, '<status>running</status>', '<content>Video job started; the completion notice carries the saved path.</content>', ...(value.notes ?? []).map((n) => `<note>${n}</note>`)].join('\n')
            : [`<path>${value.path}</path>`, '<type>video</type>', `<model>${value.model}</model>`, `<content>${value.bytes} bytes</content>`, ...(value.notes ?? []).map((n) => `<note>${n}</note>`)].join('\n'),
        }],
        presentationMeta: (_args, value) => (value.path ? { path: value.path } : {}),
      },
      async execute(args, exec) {
        const prompt = String(args.prompt ?? '').trim()
        if (!prompt) throw new Error('prompt is required.')
        if (!exec.agent) throw new Error('The Tiiny video tools require an agent session.')
        const cwd = await child.workingDirectory.ensure(exec.agent, exec.signal)
        const stamp = new Date().toISOString().replace(/[:.]/g, '-')
        const target = args.save_path ? resolve(cwd, String(args.save_path)) : join(cwd, 'tiiny-videos', `${artifactStem({ prompt, model: args.model ?? null })}.mp4`)
        let startImage = null
        if (args.image_path) {
          const p = resolve(cwd, String(args.image_path))
          const data = readFileSync(p)
          const mediaType = sniffImageMediaType(data)
          if (!mediaType) throw new Error('image_path must be a PNG/JPEG/WebP/GIF file.')
          startImage = { data, mediaType, name: basename(p) }
        }
        const work = async ({ signal, onProgress }) => {
          const result = await runTextToVideo(config, {
            prompt, model: args.model ?? null, image: startImage, signal, onProgress, exec, force: args.force === true,
            seconds: args.seconds ?? null, width: args.width ?? null, height: args.height ?? null, fps: args.fps ?? null,
          })
          mkdirSync(dirname(target), { recursive: true })
          writeFileSync(target, result.bytes)
          recordAsset(cwd, { path: target, kind: 'video', model: result.model, prompt, mediaType: 'video/mp4' })
          await restoreChatModel(config, exec)
          return { path: target, model: result.model, bytes: result.bytes.length, notes: result.notes }
        }
        if (args.background === false) {
          const done = await work({ signal: exec.signal })
          return { status: 'completed', ...done }
        }
        const jobId = startTiinyJob(child, exec, {
          kind: 'video',
          label: `Video: ${prompt.slice(0, 50)}`,
          sessionId: exec.agent?.id,
          work: async (context) => {
            const done = await work(context)
            return `Video saved: ${done.path} (${done.bytes} bytes)`
          },
        })
        return { status: 'running', jobId, notes: ['Saves under tiiny-videos/ unless save_path was given.'] }
      },
    })

    registerGuarded(child.tools, config, {
      name: 'tiiny_music',
      timeoutMs: 1800000,
      description: 'Generate a song or an instrumental on a running music model (m-a-p/YuE2-3B and similar) from a style caption and optional lyrics. '
        + 'With lyrics it is a song; with only a prompt it is instrumental background music (the device requires generation_type=bgm for that). '
        + 'POSTs /v1/music/generate/<format> with {model, config:{caption, lyrics}} and returns raw audio. '
        + 'Measured: a full song takes about 3.5 minutes and produces minutes of audio (one YuE2 run gave 23.7 MB of WAV); the device keeps it for about an hour.',
      parameters: params({
        prompt: { type: 'string', description: 'Style and mood, e.g. "warm acoustic guitar, gentle rain, contemplative".' },
        lyrics: { type: 'string', description: 'Optional lyrics with section tags, e.g. "[verse] walking through the lights\\n[chorus] we sing along". Omit for an instrumental.' },
        model: { type: 'string', description: 'Music model id. Omit to use a running one, else the first installed.' },
        format: { type: 'string', enum: ['wav', 'mp3'], description: 'Audio format (default wav). mp3 is fetched from the same generation.' },
        save_path: { type: 'string', description: 'Where to save the audio. Omit for tiiny-music/.' },
        background: { type: 'boolean', description: 'Default true: return a job id at once and collect it with tiiny_jobs.' },
              force: { type: 'boolean', description: 'Take the device even if another session is using it. The guard refuses a load that would displace a render or model another session holds; this overrides that.' },
      }, ['prompt']),
      output: {
        schema: {
          type: 'object', additionalProperties: false, required: ['status', 'notes'],
          properties: {
            status: { type: 'string' }, jobId: { type: 'string' }, path: { type: 'string' }, model: { type: 'string' },
            mediaType: { type: 'string' }, bytes: { type: 'integer' }, endpoint: { type: 'string' }, notes: { type: 'array', items: { type: 'string' } },
          },
        },
        render: (_args, value) => [{
          type: 'text',
          text: value.status === 'running'
            ? [`<job>${value.jobId}</job>`, '<status>running</status>', '<content>Music job started; the completion notice carries the saved path.</content>', ...(value.notes ?? []).map((n) => `<note>${n}</note>`)].join('\n')
            : [`<path>${value.path}</path>`, '<type>audio</type>', `<model>${value.model}</model>`, `<content>${value.mediaType}, ${value.bytes} bytes, served by ${value.endpoint}</content>`, ...(value.notes ?? []).map((n) => `<note>${n}</note>`)].join('\n'),
        }],
        presentationMeta: (_args, value) => (value.path ? { path: value.path } : {}),
      },
      async execute(args, exec) {
        const prompt = String(args.prompt ?? '').trim()
        if (!prompt) throw new Error('prompt is required.')
        if (!exec.agent) throw new Error('The Tiiny music tools require an agent session.')
        const cwd = await child.workingDirectory.ensure(exec.agent, exec.signal)
        const stamp = new Date().toISOString().replace(/[:.]/g, '-')
        const work = async ({ signal, onProgress }) => {
          const result = await runMusic(config, { prompt, lyrics: args.lyrics ?? null, model: args.model ?? null, signal, onProgress, format: args.format ?? 'wav', exec, force: args.force === true })
          const target = args.save_path
            ? resolve(cwd, String(args.save_path))
            : join(cwd, 'tiiny-music', `${artifactStem({ prompt, model: args.model ?? null })}${audioExtension(result.mediaType)}`)
          mkdirSync(dirname(target), { recursive: true })
          writeFileSync(target, result.bytes)
          recordAsset(cwd, { path: target, kind: 'music', model: result.model, prompt, mediaType: result.mediaType })
          await restoreChatModel(config, exec)
          return { path: target, model: result.model, mediaType: result.mediaType, bytes: result.bytes.length, endpoint: result.endpoint, notes: result.notes }
        }
        if (args.background === false) {
          const done = await work({ signal: exec.signal })
          return { status: 'completed', ...done }
        }
        const jobId = startTiinyJob(child, exec, {
          kind: 'music',
          label: `Music: ${prompt.slice(0, 50)}`,
          sessionId: exec.agent?.id,
          work: async (context) => {
            const done = await work(context)
            return `Music saved: ${done.path} (${done.bytes} bytes via ${done.endpoint})`
          },
        })
        return { status: 'running', jobId, notes: ['Saves under tiiny-music/ unless save_path was given.'] }
      },
    })

    // -----------------------------------------------------------------------
    // Speech: described and cloned voices on the device's TTS models
    // -----------------------------------------------------------------------

    registerSpeechTools(child, config)

    // -----------------------------------------------------------------------
    // Vector & motion studio
    // -----------------------------------------------------------------------

    const mediaStamp = () => new Date().toISOString().replace(/[:.]/g, '-')

    async function mediaContext(exec) {
      if (!exec.agent) throw new Error('The media tools require an agent session.')
      const cwd = await child.workingDirectory.ensure(exec.agent, exec.signal)
      const mediaDir = join(cwd, 'tiiny-media')
      mkdirSync(mediaDir, { recursive: true })
      return { cwd, mediaDir }
    }

    function mediaSource(args, cwd, dir) {
      if (typeof args.svg === 'string' && args.svg.trim()) {
        const path = join(dir, 'source.svg')
        writeFileSync(path, args.svg)
        return path
      }
      const raw = String(args.svg_path ?? '').trim()
      if (!raw) throw new Error('Provide svg (inline SVG text) or svg_path.')
      const path = resolve(cwd, raw)
      readFileSync(path)
      return path
    }

    function mediaOut(args, cwd, mediaDir, label, extension) {
      return args.save_path ? resolve(cwd, String(args.save_path)) : join(mediaDir, `${label}-${mediaStamp()}${extension}`)
    }

    async function videoPreview(dir, videoPath, format, duration, signal) {
      if (format === 'gif') {
        return [{ data: readFileSync(videoPath), mediaType: 'image/gif', name: 'preview.gif' }]
      }
      const png = join(dir, 'preview.png')
      await runMedia('ffmpeg', ['-y', '-ss', String(Math.max(0, duration / 2)), '-i', videoPath, '-frames:v', '1', png], { signal })
      return [{ data: readFileSync(png), mediaType: 'image/png', name: 'preview.png' }]
    }

    registerGuarded(child.tools, config, {
      name: 'media_trace',
      timeoutMs: 900000,
      description: 'Trace a raster image into a clean SVG vector (color via vtracer, monochrome line art via potrace). '
        + 'Saves the .svg and shows a rasterized preview inline. Good first step for logos, icons, and line art before animating.',
      parameters: params({
        image_path: { type: 'string', description: 'Source raster image, absolute or relative to the working directory.' },
        mode: { type: 'string', enum: ['color', 'mono'], description: 'color = full-color vectorization; mono = thresholded line art. Default color.' },
        filter_speckle: { type: 'integer', description: 'Discard patches smaller than this many pixels (default 4 color / 2 mono).' },
        color_precision: { type: 'integer', description: 'Color mode: significant bits per channel 1-8 (default 6).' },
        threshold: { type: 'integer', description: 'Mono mode: black/white threshold percent (default 60).' },
        save_path: { type: 'string', description: 'Where to save the .svg. Omit for tiiny-media/ under the working directory.' },
      }, ['image_path']),
      output: {
        schema: {
          type: 'object', additionalProperties: false, required: ['path', 'mode', 'bytes'],
          properties: {
            path: { type: 'string' }, mode: { type: 'string' }, bytes: { type: 'integer' },
            width: { type: 'integer', description: "The SVG's own width." },
            height: { type: 'integer', description: "The SVG's own height." },
            preview: { type: 'object', additionalProperties: false, properties: { width: { type: 'integer' }, height: { type: 'integer' } } },
          },
        },
        render: (_args, value) => [{ type: 'text', text: `<path>${value.path}</path>\n<type>svg</type>\n<content>${value.mode} vector trace, ${value.bytes} bytes</content>` }],
        presentationMeta: (_args, value) => (value && value.path ? { path: value.path } : {}),
      },
      async execute(args, exec) {
        const { cwd, mediaDir } = await mediaContext(exec)
        const mode = args.mode ?? 'color'
        if (!['color', 'mono'].includes(mode)) throw new Error('mode must be color or mono.')
        const source = resolve(cwd, String(args.image_path ?? '').trim())
        readFileSync(source)
        const out = mediaOut(args, cwd, mediaDir, 'trace', '.svg')
        mkdirSync(dirname(out), { recursive: true })
        const dir = mediaTemp()
        try {
          if (mode === 'color') {
            await runMedia('vtracer', [
              source, out, '--preset', 'poster', '--hierarchical', 'stacked',
              '-f', String(args.filter_speckle ?? 4), '-p', String(args.color_precision ?? 6),
            ], { signal: exec.signal }).catch((error) => {
              if (/ENOENT/.test(String(error?.message ?? error))) {
                throw new Error('Color tracing needs `vtracer`, which is not installed. '
                  + 'Install it (cargo install vtracer) or retry with mode: "mono", which uses potrace + ImageMagick.')
              }
              throw error
            })
          } else {
            const pbm = join(dir, 'mono.pbm')
            await runMedia('magick', [source, '-colorspace', 'Gray', '-threshold', `${args.threshold ?? 60}%`, pbm], { signal: exec.signal })
            await runMedia('potrace', [pbm, '-s', '-t', String(args.filter_speckle ?? 2), '-o', out], { signal: exec.signal })
          }
          const preview = join(dir, 'preview.png')
          await rasterizeSvg(out, preview, 512, exec.signal)
          await deferMediaPreview(child, exec, [{ data: readFileSync(preview), mediaType: 'image/png', name: 'trace-preview.png' }], `SVG trace (${mode}): ${out}`)
          // Report the vector's own geometry, not the 512px preview raster.
          const size = svgIntrinsicSize(readFileSync(out, 'utf8'))
          return { path: out, mode, bytes: readFileSync(out).length, preview: await pngSize(preview), ...(size === null ? {} : size) }
        } finally {
          rmSync(dir, { recursive: true, force: true })
        }
      },
    })

    registerGuarded(child.tools, config, {
      name: 'media_svg_render',
      timeoutMs: 300000,
      description: 'Rasterize inline SVG text or an .svg file to PNG at a chosen width, on the host (rsvg-convert, ImageMagick fallback). '
        + 'Use it to preview an SVG you authored or generated, or to turn vectors into raster keys for animation and video. Seconds, not minutes.',
      parameters: params({
        svg: { type: 'string', description: 'Inline SVG markup. Alternative to svg_path.' },
        svg_path: { type: 'string', description: 'Path to an .svg file, absolute or relative to the working directory.' },
        width: { type: 'integer', description: 'Output width in pixels (default 1024); height follows aspect ratio.' },
        height: { type: 'integer', description: 'Optional explicit height in pixels.' },
        save_path: { type: 'string', description: 'Where to save the PNG. Omit for tiiny-media/.' },
      }, []),
      output: {
        schema: {
          type: 'object', additionalProperties: false, required: ['path', 'width', 'height', 'bytes'],
          properties: { path: { type: 'string' }, width: { type: 'integer' }, height: { type: 'integer' }, bytes: { type: 'integer' } },
        },
        render: (_args, value) => [{ type: 'text', text: `<path>${value.path}</path>\n<type>image</type>\n<content>image/png image, ${value.width}x${value.height} px, ${value.bytes} bytes</content>` }],
        presentationMeta: (_args, value) => (value && value.path ? { path: value.path } : {}),
      },
      async execute(args, exec) {
        const { cwd, mediaDir } = await mediaContext(exec)
        const dir = mediaTemp()
        try {
          const source = mediaSource(args, cwd, dir)
          const out = mediaOut(args, cwd, mediaDir, 'render', '.png')
          mkdirSync(dirname(out), { recursive: true })
          const width = Math.max(16, Math.min(4096, Number(args.width ?? 1024)))
          await runMedia('rsvg-convert', ['-w', String(width), ...(args.height ? ['-h', String(args.height)] : []), '-o', out, source], { signal: exec.signal })
          const size = await pngSize(out)
          const bytes = readFileSync(out)
          await deferMediaPreview(child, exec, [{ data: bytes, mediaType: 'image/png', name: basename(out) }], `SVG render: ${out}`)
          return { path: out, width: size.width, height: size.height, bytes: bytes.length }
        } finally {
          rmSync(dir, { recursive: true, force: true })
        }
      },
    })

    registerGuarded(child.tools, config, {
      name: 'media_svg_animate',
      timeoutMs: 900000,
      description: 'Animate an SVG: per-element keyframe tracks (translate x/y, rotate degrees, scale, opacity) plus stroke draw-on, '
        + 'with easing and looping. Produces a standards-based animated .svg (SMIL) for the web AND a rendered GIF/MP4 preview shown inline. '
        + 'Elements are addressed by their id attribute; give elements ids when authoring SVG.',
      parameters: params({
        svg: { type: 'string', description: 'Inline SVG markup. Alternative to svg_path.' },
        svg_path: { type: 'string', description: 'Path to an .svg file.' },
        tracks: {
          type: 'array',
          description: 'One track per animated element. Transforms are additive and pivot on the element centre.',
          items: {
            type: 'object',
            additionalProperties: false,
            required: ['id', 'keys'],
            properties: {
              id: { type: 'string', description: 'The id attribute of the element to animate, as authored in the SVG.' },
              easing: { type: 'string', enum: ['linear', 'ease-in', 'ease-out', 'ease-in-out'], description: 'Interpolation between keys (default linear).' },
              keys: {
                type: 'array',
                description: 'Keyframes in any order; they are sorted by t. Give each key the properties that change at that point.',
                items: {
                  type: 'object',
                  additionalProperties: false,
                  required: ['t'],
                  properties: {
                    t: { type: 'number', description: 'Normalized time, 0 at the start and 1 at the end of the animation.' },
                    x: { type: 'number', description: 'Horizontal translate in user units (default 0).' },
                    y: { type: 'number', description: 'Vertical translate in user units (default 0).' },
                    rotate: { type: 'number', description: 'Rotation in degrees about the element centre (default 0).' },
                    scale: { type: 'number', description: 'Scale multiplier about the element centre (default 1).' },
                    opacity: { type: 'number', description: 'Opacity 0-1 (default 1).' },
                  },
                },
              },
            },
          },
        },
        draw: {
          type: 'array',
          description: 'Stroke draw-on: reveal a stroked path over part of the timeline.',
          items: {
            type: 'object',
            additionalProperties: false,
            required: ['id'],
            properties: {
              id: { type: 'string', description: 'The id attribute of the element whose stroke is revealed.' },
              from: { type: 'number', description: 'Normalized time the reveal starts (default 0).' },
              to: { type: 'number', description: 'Normalized time the reveal ends (default 1).' },
            },
          },
        },
        duration: { type: 'number', description: 'Seconds (default 3).' },
        fps: { type: 'integer', description: 'Preview frame rate (default 24).' },
        loop: { type: 'boolean', description: 'Loop the animation (default true).' },
        format: { type: 'string', enum: ['gif', 'mp4'], description: 'Preview format (default gif).' },
        width: { type: 'integer', description: 'Preview width in pixels (default 512).' },
        save_path: { type: 'string', description: 'Where to save the animated .svg; the preview video saves beside it.' },
      }, []),
      output: {
        schema: {
          type: 'object', additionalProperties: false, required: ['svgPath', 'videoPath', 'format', 'duration', 'frames'],
          properties: {
            svgPath: { type: 'string' }, videoPath: { type: 'string' }, format: { type: 'string' },
            duration: { type: 'number' }, frames: { type: 'integer' },
          },
        },
        render: (_args, value) => [{ type: 'text', text: `<path>${value.svgPath}</path>\n<type>animation</type>\n<content>animated SVG + ${value.format} preview, ${value.duration}s, ${value.frames} frames</content>\n<path>${value.videoPath}</path>` }],
        presentationMeta: (_args, value) => ({ path: value.svgPath }),
      },
      async execute(args, exec) {
        const { cwd, mediaDir } = await mediaContext(exec)
        const dir = mediaTemp()
        try {
          const source = mediaSource(args, cwd, dir)
          const svg = readFileSync(source, 'utf8')
          const format = args.format ?? 'gif'
          if (!['gif', 'mp4'].includes(format)) throw new Error('format must be gif or mp4.')
          const width = Math.max(16, Math.min(2048, Number(args.width ?? 512)))
          const rendered = await renderAnimation(svg, args, { width, dir, signal: exec.signal })
          const svgOut = mediaOut(args, cwd, mediaDir, 'animate', '.svg')
          mkdirSync(dirname(svgOut), { recursive: true })
          writeFileSync(svgOut, rendered.animated)
          const videoOut = join(dirname(svgOut), `${basename(svgOut, '.svg')}.${format}`)
          await framesToVideo(rendered.framesDir, rendered.frameCount, rendered.fps, videoOut, format, rendered.loop, exec.signal)
          const preview = await videoPreview(dir, videoOut, format, rendered.duration, exec.signal)
          await deferMediaPreview(child, exec, preview, `SVG animation (${rendered.duration}s): ${svgOut}`)
          return { svgPath: svgOut, videoPath: videoOut, format, duration: rendered.duration, frames: rendered.frameCount }
        } finally {
          rmSync(dir, { recursive: true, force: true })
        }
      },
    })

    registerGuarded(child.tools, config, {
      name: 'media_keyframes',
      timeoutMs: 900000,
      description: 'Assemble a keyframe sequence (images or SVGs, e.g. drawn keys or image-model generations) into an animated GIF/MP4 '
        + 'with per-key hold times and crossfade tweening. Optionally also emits a sprite sheet. Shows a preview inline.',
      parameters: params({
        frames: { type: 'array', description: 'Ordered keyframe file paths (PNG/JPEG/WebP/SVG), absolute or relative to the working directory.', items: { type: 'string' } },
        holds: { type: 'array', description: 'Hold seconds per keyframe (number or array; default 1 each).', items: { type: 'number' } },
        tween: { type: 'number', description: 'Crossfade seconds between keys (default 0.5; 0 = hard cuts).' },
        fps: { type: 'integer', description: 'Output frame rate (default 24).' },
        width: { type: 'integer', description: 'Output width (default 512); height follows the first key.' },
        format: { type: 'string', enum: ['gif', 'mp4'], description: 'Output format (default gif).' },
        loop: { type: 'boolean', description: 'Loop GIF (default true).' },
        sprite: { type: 'boolean', description: 'Also save a horizontal sprite sheet PNG (default false).' },
        save_path: { type: 'string', description: 'Where to save the animation. Omit for tiiny-media/.' },
      }, ['frames']),
      output: {
        schema: {
          type: 'object', additionalProperties: false, required: ['path', 'format', 'duration', 'frames'],
          properties: {
            path: { type: 'string' }, format: { type: 'string' }, duration: { type: 'number' }, frames: { type: 'integer' },
            spritePath: { type: 'string' },
          },
        },
        render: (_args, value) => [{ type: 'text', text: `<path>${value.path}</path>\n<type>animation</type>\n<content>${value.frames} keyframes, ${value.duration}s ${value.format}</content>${value.spritePath ? `\n<path>${value.spritePath}</path>` : ''}` }],
        presentationMeta: (_args, value) => (value && value.path ? { path: value.path } : {}),
      },
      async execute(args, exec) {
        const { cwd, mediaDir } = await mediaContext(exec)
        const paths = Array.isArray(args.frames) ? args.frames.map((p) => resolve(cwd, String(p))) : []
        if (paths.length === 0) throw new Error('frames must be a non-empty array of image paths.')
        const format = args.format ?? 'gif'
        if (!['gif', 'mp4'].includes(format)) throw new Error('format must be gif or mp4.')
        const width = Math.max(16, Math.min(2048, Number(args.width ?? 512)))
        const fps = Math.max(1, Math.min(60, Number(args.fps ?? 24)))
        const tween = Math.max(0, Number(args.tween ?? 0.5))
        const holds = paths.map((_, i) => {
          const value = Array.isArray(args.holds) ? args.holds[i] : args.holds
          return Math.max(0.1, Number(value ?? 1))
        })
        const dir = mediaTemp()
        try {
          const pngs = []
          for (let i = 0; i < paths.length; i++) {
            const png = join(dir, `key-${String(i).padStart(4, '0')}.png`)
            if (/\.svg$/i.test(paths[i])) await rasterizeSvg(paths[i], png, width, exec.signal)
            else await runMedia('magick', [paths[i], '-resize', `${width}x`, png], { signal: exec.signal })
            pngs.push(png)
          }
          const first = await pngSize(pngs[0])
          const items = pngs.map((png, i) => ({
            hold: holds[i],
            inputArgs: (dur) => ['-loop', '1', '-t', String(dur), '-i', png],
          }))
          const timeline = xfadeTimeline(items, tween, 'fade', width, first.height, fps)
          const out = mediaOut(args, cwd, mediaDir, 'keyframes', `.${format}`)
          mkdirSync(dirname(out), { recursive: true })
          let filter = timeline.filter
          let map = timeline.last
          if (format === 'gif') {
            filter += `;${timeline.last}split[a][b];[a]palettegen=stats_mode=diff[p];[b][p]paletteuse=dither=bayer:bayer_scale=3[g]`
            map = '[g]'
          }
          await runMedia('ffmpeg', [
            '-y', ...timeline.args, '-filter_complex', filter, '-map', map,
            ...(format === 'gif' ? ['-loop', args.loop === false ? '-1' : '0'] : ['-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-movflags', '+faststart']),
            out,
          ], { signal: exec.signal, timeoutMs: 300000 })
          let spritePath
          if (args.sprite) {
            spritePath = join(dirname(out), `${basename(out, `.${format}`)}-sheet.png`)
            await runMedia('magick', ['montage', ...pngs, '-tile', `${pngs.length}x1`, '-geometry', '+0+0', '-background', 'none', spritePath], { signal: exec.signal })
          }
          const preview = await videoPreview(dir, out, format, timeline.total, exec.signal)
          await deferMediaPreview(child, exec, preview, `Keyframe animation (${paths.length} keys, ${timeline.total}s): ${out}`)
          return { path: out, format, duration: timeline.total, frames: paths.length, ...(spritePath ? { spritePath } : {}) }
        } finally {
          rmSync(dir, { recursive: true, force: true })
        }
      },
    })

    registerGuarded(child.tools, config, {
      name: 'media_assemble',
      timeoutMs: 1800000,
      description: 'Build a video timeline from clips and stills: per-clip duration, Ken Burns drift on images, crossfades, '
        + 'optional audio track and subtitle burn-in. Returns the MP4 path and duration with an inline preview frame. '
        + 'The glue for storybooks, slideshows, and lyric videos.',
      parameters: params({
        clips: {
          type: 'array',
          description: 'Ordered timeline. Images hold for their duration; videos play from trim_start unless a duration is given.',
          items: {
            type: 'object',
            additionalProperties: false,
            required: ['path'],
            properties: {
              path: { type: 'string', description: 'Image, SVG, or video file, relative to the working directory.' },
              duration: { type: 'number', description: 'Seconds this clip occupies. Images default to 3; videos default to their remaining length after trim_start.' },
              trim_start: { type: 'number', description: 'Seconds into a video to start from (default 0).' },
              ken_burns: { type: 'boolean', description: 'On a still, slowly push in instead of holding static (default false).' },
            },
          },
        },
        audio_path: { type: 'string', description: 'Optional audio track muxed under the video (trimmed to video length).' },
        subtitles_path: { type: 'string', description: 'Optional .srt/.ass subtitles burned into the video.' },
        width: { type: 'integer', description: 'Output width (default 1280).' },
        height: { type: 'integer', description: 'Output height (default 720).' },
        fps: { type: 'integer', description: 'Output frame rate (default 30).' },
        tween: { type: 'number', description: 'Crossfade seconds between clips (default 0.5; 0 = cuts).' },
        save_path: { type: 'string', description: 'Where to save the .mp4. Omit for tiiny-media/.' },
      }, ['clips']),
      output: {
        schema: {
          type: 'object', additionalProperties: false, required: ['path', 'duration', 'clips', 'bytes'],
          properties: { path: { type: 'string' }, duration: { type: 'number' }, clips: { type: 'integer' }, bytes: { type: 'integer' } },
        },
        render: (_args, value) => [{ type: 'text', text: `<path>${value.path}</path>\n<type>video</type>\n<content>mp4, ${value.duration}s, ${value.clips} clips, ${value.bytes} bytes</content>` }],
        presentationMeta: (_args, value) => (value && value.path ? { path: value.path } : {}),
      },
      async execute(args, exec) {
        const { cwd, mediaDir } = await mediaContext(exec)
        const clips = Array.isArray(args.clips) ? args.clips : []
        if (clips.length === 0) throw new Error('clips must be a non-empty array.')
        const width = Math.max(16, Math.min(3840, Number(args.width ?? 1280)))
        const height = Math.max(16, Math.min(2160, Number(args.height ?? 720)))
        const fps = Math.max(1, Math.min(60, Number(args.fps ?? 30)))
        const tween = Math.max(0, Number(args.tween ?? 0.5))
        const dir = mediaTemp()
        try {
          const items = []
          for (const clip of clips) {
            const path = resolve(cwd, String(clip.path ?? ''))
            readFileSync(path)
            const isVideo = /\.(mp4|webm|mov|mkv)$/i.test(path)
            let source = path
            if (/\.svg$/i.test(path)) {
              source = join(dir, `clip-${items.length}.png`)
              await rasterizeSvg(path, source, width, exec.signal)
            }
            if (isVideo) {
              const probed = await mediaDuration(path)
              const trim = Number(clip.trim_start ?? 0)
              const dur = Math.max(0.2, Number(clip.duration ?? Math.max(0.2, probed - trim)))
              items.push({
                hold: dur,
                inputArgs: (d) => ['-ss', String(trim), '-t', String(d), '-i', path],
              })
            } else {
              const dur = Math.max(0.2, Number(clip.duration ?? 3))
              items.push({
                hold: dur,
                // Ken Burns: `zoompan` emits `d` frames per input frame, so feed
                // it ONE still (no -loop) and let it generate the whole hold at
                // the output fps. `z` is driven by `on` (the output frame index)
                // rather than `zoom`: `min(zoom+delta, …)` is an accumulator
                // that never advances when every source frame is identical,
                // which made the pan a silent no-op.
                inputArgs: (d) => (clip.ken_burns
                  ? ['-i', source]
                  : ['-loop', '1', '-t', String(d), '-i', source]),
                pre: clip.ken_burns
                  ? (d) => {
                    // `zoompan` must synthesize one more frame than the hold
                    // needs: the following `fps` filter drops a trailing frame,
                    // so N+1 frames here yield exactly N in the output.
                    const frames = Math.max(2, Math.round(d * fps)) + 1
                    const rate = 0.3 / frames
                    return `zoompan=z='min(1.0+${rate.toFixed(6)}*on,1.3)':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=${frames}:s=${width}x${height}:fps=${fps}`
                  }
                  : undefined,
              })
            }
          }
          const timeline = xfadeTimeline(items, tween, 'fade', width, height, fps)
          let filter = timeline.filter
          let map = timeline.last
          if (args.subtitles_path) {
            const sub = resolve(cwd, String(args.subtitles_path)).replace(/\\/g, '\\\\').replace(/:/g, '\\:').replace(/'/g, "\\'").replace(/,/g, '\\,')
            filter += `;${timeline.last}subtitles='${sub}'[vsub]`
            map = '[vsub]'
          }
          const out = mediaOut(args, cwd, mediaDir, 'assemble', '.mp4')
          mkdirSync(dirname(out), { recursive: true })
          const ffmpegArgs = ['-y', ...timeline.args]
          if (args.audio_path) ffmpegArgs.push('-i', resolve(cwd, String(args.audio_path)))
          ffmpegArgs.push('-filter_complex', filter, '-map', map)
          if (args.audio_path) ffmpegArgs.push('-map', `${items.length}:a`, '-c:a', 'aac', '-shortest')
          ffmpegArgs.push('-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', out)
          await runMedia('ffmpeg', ffmpegArgs, { signal: exec.signal, timeoutMs: 600000 })
          const duration = await mediaDuration(out)
          const preview = await videoPreview(dir, out, 'mp4', duration, exec.signal)
          await deferMediaPreview(child, exec, preview, `Assembled video (${duration.toFixed(1)}s, ${items.length} clips): ${out}`)
          return { path: out, duration, clips: items.length, bytes: readFileSync(out).length }
        } finally {
          rmSync(dir, { recursive: true, force: true })
        }
      },
    })
  })

  // -------------------------------------------------------------------------
  // Web UI backend: /tiiny/api/*
  // -------------------------------------------------------------------------
  ctx.inject(['webServer'], (child) => {
    child.effect(() => child.webServer.register({
      kind: 'prefix',
      path: '/tiiny/api',
      handler: async (req, res) => {
        const send = (status, data) => {
          const text = JSON.stringify(data)
          res.writeHead(status, {
            'Content-Type': 'application/json; charset=utf-8',
            'Content-Length': Buffer.byteLength(text),
            'Cache-Control': 'no-store',
          })
          res.end(text)
        }
        const readBody = async () => {
          let text = ''
          for await (const chunk of req) text += chunk
          if (!text) return {}
          try { return JSON.parse(text) } catch { return {} }
        }
        try {
          const url = new URL(req.url ?? '/', 'http://localhost')
          const route = url.pathname.slice('/tiiny/api'.length) || '/'
          if (req.method === 'GET' && (route === '/' || route === '/summary')) {
            try {
              return send(200, await buildSummary(ctx, config))
            } catch (error) {
              // No configured or reachable device is a service condition, not a
              // server fault: a 503 with the reason lets the panel show it and
              // keeps a device-less environment (CI) meaningful.
              const message = String(error?.message ?? error)
              if (DEVICE_UNAVAILABLE.test(message)) return send(503, { error: message })
              throw error
            }
          }
          if (req.method === 'GET' && route === '/files') {
            // Saved voices and the voice studio's renders, for the client's
            // players. Only audio under a voice library directory is served.
            const wanted = String(url.searchParams.get('path') ?? '')
            const libraryRoot = voiceDirFor(config.voicesDir ?? null)
            const allowed = [libraryRoot, join(libraryRoot, 'renders')]
            const resolved = resolve(wanted)
            if (!allowed.some((root) => resolved === root || resolved.startsWith(`${root}${sep}`))) return send(403, { error: 'path outside the voice folders' })
            let bytes
            try { bytes = readFileSync(resolved) } catch { return send(404, { error: 'not found' }) }
            res.writeHead(200, { 'Content-Type': sniffAudioMediaType(bytes), 'Content-Length': bytes.length, 'Cache-Control': 'no-store' })
            return res.end(bytes)
          }
          if (req.method === 'GET' && route === '/voices') {
            return send(200, { voices: readVoiceLibrary(config.voicesDir ?? undefined) })
          }
          if (req.method === 'GET' && route === '/downloads') {
            const [tasks, firmware] = await Promise.all([deviceDownloadTasks(), firmwareState(config)])
            return send(200, { ...tasks, firmware })
          }
          if (req.method === 'GET' && route === '/defaults') {
            return send(200, {
              imageDefaults: config.imageDefaults ?? {},
              threeD: { quality: config.threeD?.quality ?? 'balance', preprocess: config.threeD?.preprocess !== false },
              speech: { format: config.speech?.format ?? 'wav', speed: config.speech?.speed ?? null },
              imageModels: await imageModelSummary(config),
            })
          }
          if (req.method === 'GET' && route === '/cleanup') {
            return send(200, await cleanupAudit(config))
          }
          if (req.method === 'GET' && route === '/speech/models') {
            try {
              return send(200, { models: await speechInstances(config) })
            } catch (error) {
              const message = String(error?.message ?? error)
              if (DEVICE_UNAVAILABLE.test(message)) return send(503, { models: [], error: message })
              throw error
            }
          }
          if (req.method === 'GET' && route === '/jobs') {
            const session = url.searchParams.get('session')
            // One entry per job: a registered job is mirrored under both its
            // provisional and registry ids while it starts.
            const seen = new Set()
            const jobs = []
            for (const entry of tiinyJobs.values()) {
              if (seen.has(entry)) continue
              seen.add(entry)
              if (session && entry.sessionId !== null && entry.sessionId !== session) continue
              jobs.push(publicTiinyJob(entry))
            }
            return send(200, { jobs })
          }
          if (req.method !== 'POST') {
            // Say which method was used and which route was resolved; a bare
            // 405 leaves the caller guessing whether the path or the method is wrong.
            return send(405, { error: 'method_not_allowed', method: req.method, route, hint: 'This endpoint accepts POST only.' })
          }
          const body = await readBody()
          if (route === '/defaults') {
            // Persist through the config editor so the profile keeps the rest of
            // the file and the change applies without a restart. The entries are
            // the live config objects this plugin was loaded with.
            const entry = ctx.fiber?.entry
            const editor = ctx.get('configEditor')
            if (!entry || !editor) {
              return send(501, { error: 'This profile cannot save plugin configuration (no config editor for this entry).' })
            }
            let saved = null
            try {
              // The editor hands us the row's complete current config; merge only
              // our fields, leave the rest (device address, voices dir) untouched.
              await editor.edit(entry, (current) => {
                saved = {
                  ...current,
                  imageDefaults: body.imageDefaults && typeof body.imageDefaults === 'object'
                    ? body.imageDefaults
                    : (current.imageDefaults ?? {}),
                  threeD: body.threeD && typeof body.threeD === 'object'
                    ? { quality: body.threeD.quality ?? 'balance', preprocess: body.threeD.preprocess !== false }
                    : (current.threeD ?? { quality: 'balance', preprocess: true }),
                  speech: body.speech && typeof body.speech === 'object'
                    ? { format: body.speech.format ?? 'wav', speed: body.speech.speed ?? null }
                    : (current.speech ?? { format: 'wav', speed: null }),
                }
                return saved
              })
            } catch (error) {
              return send(409, { error: String(error?.message ?? error) })
            }
            return send(200, { saved: true, defaults: { imageDefaults: saved?.imageDefaults ?? {}, threeD: saved?.threeD ?? null, speech: saved?.speech ?? null } })
          }
          if (route === '/download') {
            const model = String(body.model ?? '').trim()
            if (!model) return send(400, { error: 'model is required' })
            // Confirmation first: it needs no device call, so an unconfirmed
            // request costs nothing and cannot be mistaken for a bad id.
            if (body.confirm !== model) {
              return send(428, { error: `Confirm by sending confirm: "${model}"`, confirmWith: model, model })
            }
            const online = await settle(api(config, '/api/v1/models/online_models'))
            if (online.ok && Array.isArray(online.value) && !online.value.some((m) => (m.fullname ?? m.name) === model || m.model_id === model)) {
              return send(400, { error: `${model} is not in the device's model store; check the id.` })
            }
            const jobId = startSettingsJob(ctx, {
              kind: 'download',
              label: `Download ${model}`,
              work: async ({ signal, onProgress }) => {
                // One device-wide download at a time: the CLI drives the task,
                // and a second one would queue behind it invisibly.
                const before = await deviceDownloadTasks()
                if (before.ok && before.tasks.length > 0) {
                  throw new Error(`The device is already downloading ${before.tasks.map((t) => `${t.name} (${t.percent}%)`).join(', ')}. Wait for it to finish or cancel it first.`)
                }
                onProgress(`starting download of ${model}`)
                const run = runTiiny(['download', model, '-y'], 2 * 60 * 60 * 1000)
                const halt = pollDownload('download', model, onProgress, () => signal.aborted)
                try { await run } finally { halt() }
                return `Downloaded ${model}`
              },
            })
            return send(200, { jobId })
          }
          if (route === '/import') {
            const url = String(body.url ?? '').trim()
            if (body.confirm !== url) return send(428, { error: `Confirm by sending confirm: "${url}"`, confirmWith: url })
            if (!/^https?:\/\/(www\.)?huggingface\.co\//.test(url)) {
              return send(400, { error: 'url must be a huggingface.co model URL' })
            }
            const jobId = startSettingsJob(ctx, {
              kind: 'import',
              label: `Import ${url.replace(/^https?:\/\/(www\.)?huggingface\.co\//, '')}`,
              work: async ({ signal, onProgress }) => {
                onProgress('inspecting the model on Hugging Face')
                const args = ['import', url, '-y']
                if (body.description) args.push('-d', String(body.description))
                const run = runTiiny(args, 2 * 60 * 60 * 1000)
                const halt = pollDownload('import', url, onProgress, () => signal.aborted)
                try { await run } finally { halt() }
                return `Imported ${url}`
              },
            })
            return send(200, { jobId })
          }
          if (route === '/remove') {
            const model = String(body.model ?? '').trim()
            if (!model) return send(400, { error: 'model is required' })
            // A delete changes the device for every session; never on one request.
            if (body.confirm !== model) {
              return send(428, { error: `Confirm by sending confirm: "${model}" and { model: "${model}" }`, confirmWith: model, model })
            }
            // Never delete a model the NPU is using: that would pull it out
            // from under whichever session is running it.
            if (await modelInUse(config, model)) {
              return send(409, { error: `${model} is loaded on the device. Unload it first, then delete.` })
            }
            const jobId = startSettingsJob(ctx, {
              kind: 'remove',
              label: `Delete ${model}`,
              work: async ({ onProgress }) => {
                if (await modelInUse(config, model)) throw new Error(`${model} was loaded after the confirmation; unload it first.`)
                onProgress(`deleting ${model}`)
                const output = await runTiiny(['rm', model, '-y'], 120000)
                return `Deleted ${model}${output ? `: ${output.split('\n').slice(-1)[0]}` : ''}`
              },
            })
            return send(200, { jobId })
          }
          if (route === '/prune') {
            // Pruning deletes models. Without an explicit confirmed list it is a
            // dry run that reports what would go, so a stray request is harmless.
            const audit = await cleanupAudit(config)
            const wanted = Array.isArray(body.models) ? body.models.map(String) : audit.suggested.map((entry) => entry.model)
            if (body.confirm !== 'prune' || !Array.isArray(body.models)) {
              return send(200, { dryRun: true, wouldRemove: audit.models.filter((m) => wanted.includes(m.model)).map((m) => ({ model: m.model, sizeBytes: m.sizeBytes, reason: m.reason })) })
            }
            const inUse = []
            for (const model of body.models) if (await modelInUse(config, model)) inUse.push(model)
            if (inUse.length) return send(409, { error: `Unload these first: ${inUse.join(', ')}`, models: inUse })
            const jobId = startSettingsJob(ctx, {
              kind: 'prune',
              label: `Prune ${body.models.length} model(s)`,
              work: async ({ signal, onProgress }) => {
                const removed = []
                for (const model of body.models) {
                  if (signal.aborted) break
                  if (await modelInUse(config, model)) throw new Error(`${model} was loaded after the confirmation; unload it first.`)
                  onProgress(`deleting ${model}`)
                  await runTiiny(['rm', String(model), '-y'], 180000)
                  removed.push(model)
                }
                return `Pruned ${removed.length} model(s): ${removed.join(', ')}`
              },
            })
            return send(200, { jobId })
          }
          if (route === '/upgrade') {
            // The CLI owns this flow end to end. The plugin checks the
            // preconditions it can see and then runs `tiiny upgrade`, which
            // downloads, applies, reboots, and waits for the version to settle.
            const state = await firmwareState(config)
            if (!state.cli.installed) return send(409, { error: 'The Tiiny CLI is not installed; firmware updates need it.' })
            if (!state.device) return send(409, { error: 'The device did not report its firmware state.' })
            const phase = String(state.device.phase ?? '').toUpperCase()
            if (phase && !['SUCCESS', 'IDLE', 'NONE'].includes(phase)) {
              return send(409, { error: `An upgrade is already in progress (${phase} / ${state.device.step ?? '?'}). Wait for it to finish.` })
            }
            if (!state.device.updateAvailable) {
              return send(400, { error: `Firmware ${state.device.current} is already the latest.` })
            }
            if (body.confirm !== state.device.available) {
              return send(428, { error: `Confirm by sending confirm: "${state.device.available}"`, available: state.device.available, current: state.device.current })
            }
            const download = await deviceDownloadTasks()
            if (download.ok && download.tasks.length > 0) {
              return send(409, { error: `A download is in progress (${download.tasks.map((t) => t.name).join(', ')}). Finish or cancel it before upgrading.` })
            }
            const jobId = startSettingsJob(ctx, {
              kind: 'upgrade',
              label: `Firmware ${state.device.current} → ${state.device.available}`,
              work: async ({ onProgress }) => {
                onProgress(`upgrading to ${state.device.available}; the device will reboot`)
                await runTiiny(['upgrade', '-y'], 60 * 60 * 1000)
                // Re-read the device: the CLI waits for the new version to
                // report, so a mismatch here means it did not take.
                const after = await settle(firmwareState(config))
                const now = after.ok ? after.value?.device : null
                if (!now) throw new Error('The upgrade command finished but the device did not answer; unplug nothing and check `tiiny status` once it is back.')
                if (now.current !== state.device.available) {
                  throw new Error(`Upgrade did not take: the device reports ${now.current}, expected ${state.device.available}. Re-run the update from a terminal with \`tiiny upgrade\`; the device is still reachable.`)
                }
                return `Firmware ${now.current} installed (was ${state.device.current})`
              },
            })
            return send(200, { jobId })
          }
          if (route === '/speak') {
            // Settings → Tiiny voice studio: speak (and optionally save) a
            // described voice synchronously. There is no agent session here, so
            // the audio lands in a host folder served by /files.
            const text = String(body.text ?? '').trim()
            if (!text) return send(400, { error: 'text is required' })
            const request = resolveVoiceRequest(body, config.voicesDir ?? null)
            if (!request) return send(400, { error: 'Describe the voice (describe) or name a saved voice (voice).' })
            const result = await runSpeechTool(ctx, { agent: null }, config, {
              request: { ...request, text },
              args: { ...body, background: false },
              kind: 'speech',
              label: `Voice: ${text.slice(0, 60)}`,
              hostDir: join(voiceDirFor(config.voicesDir ?? null), 'renders'),
            })
            return send(200, result)
          }
          if (route === '/load') {
            const model = String(body.model ?? '').trim()
            if (!model) return send(400, { error: 'model is required' })
            return send(200, await api(config, `/api/v1/models/${encodeURIComponent(model)}/start`, { method: 'POST' }))
          }
          if (route === '/unload') {
            const model = String(body.model ?? '').trim()
            if (!model) return send(400, { error: 'model is required' })
            if (model.toLowerCase() === 'all') {
              return send(200, await api(config, '/api/v1/models/unload_all', { method: 'POST' }))
            }
            return send(200, await api(config, `/api/v1/models/${encodeURIComponent(model)}/stop`, { method: 'POST' }))
          }
          if (route === '/wifi') {
            const action = String(body.action ?? 'status')
            if (!['status', 'on', 'off', 'disconnect'].includes(action)) {
              return send(400, { error: 'unsupported action' })
            }
            const output = action === 'status'
              ? await vhost(config, 'wifi.api.tiiny', '/api/v1/sys/wifi/connection_status')
              : await runTiiny(['wifi', action, '-y'])
            return send(200, { output })
          }
          if (route === '/login') {
            return send(200, await login(config, body))
          }
          if (route === '/unlock') {
            return send(200, await unlock(config, body))
          }
          if (route === '/provider/key') {
            return send(200, await syncProviderCredential(ctx, config))
          }
          if (req.method === 'POST' && route === '/job/clear') {
            const session = body.session ?? null
            let removed = 0
            for (const [key, entry] of [...tiinyJobs.entries()]) {
              if (entry.status === 'running') continue
              if (session && entry.sessionId !== null && entry.sessionId !== session) continue
              tiinyJobs.delete(key)
              removed += 1
            }
            return send(200, { removed })
          }

          if (route === '/job/kill') {
            const entry = findTiinyJob(body.id)
            if (!entry) return send(404, { error: 'job not found' })
            // Stop the harness job too: its registry holds the cancel hook and
            // the Jobs list must show it as stopped.
            const registry = ctx.get('jobs')
            let registryStopped = false
            try {
              registryStopped = registry ? registry.kill(entry.id) === 'requested' : false
            } catch { /* a stale registry id is not fatal */ }
            entry.cancel()
            return send(200, { ok: true, registryStopped })
          }
          if (route === '/ensure') {
            const model = String(body.model ?? '').trim()
            if (!model) return send(400, { error: 'model is required' })
            const unload = Array.isArray(body.unload)
              ? body.unload.map((id) => String(id ?? '').trim()).filter(Boolean)
              : []
            return send(200, await ensureModelLoaded(config, model, unload))
          }
          return send(404, { error: 'not_found' })
        } catch (error) {
          return send(500, { error: String(error?.message ?? error) })
        }
      },
    }))
  })
}
