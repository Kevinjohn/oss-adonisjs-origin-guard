import { spawn } from 'node:child_process'
import { cp, mkdir, mkdtemp, open, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { listPackageProblems } from './helpers/package_contents.ts'

// Builds and packs the package once, installs the archive into isolated consumer applications
// against the declared peer floor and the latest peers, and runs the guard through each one.
// `--package=<tgz>` checks an existing archive instead; the release gate passes its candidate.

const usage = 'Usage: pnpm test:consumer [--profile=floor|latest|all] [--package=<archive.tgz>]'
const packageName = '@kevinjohn/adonisjs-origin-guard'
const root = fileURLToPath(new URL('../', import.meta.url))
const commandTimeoutMs = 10 * 60_000

// The oldest peers the package supports: exactly the packed peers, each at its range's minimum.
const floor: Record<string, string> = {
  '@adonisjs/core': '7.0.0',
  '@adonisjs/assembler': '8.0.0',
  'typescript': '5.9.3',
}
// Consumer tooling, not peers: the versions the repository itself tests with.
const tooling = ['@poppinss/ts-exec', '@types/node', 'reflect-metadata']

function exitWithUsage(reason: string): never {
  console.error(`${reason}\n${usage}`)
  process.exit(1)
}

const options = new Map<string, string>()
for (const arg of process.argv.slice(2)) {
  const match = /^--(profile|package)=(.+)$/.exec(arg)
  if (!match || options.has(match[1])) exitWithUsage(`Unexpected argument: ${arg}`)
  options.set(match[1], match[2])
}
const profile = options.get('profile') ?? 'all'
if (!['floor', 'latest', 'all'].includes(profile)) exitWithUsage(`Unknown profile: ${profile}`)
const profiles = profile === 'all' ? ['floor', 'latest'] : [profile]

const consumerEnv: NodeJS.ProcessEnv = {
  ...process.env,
  NODE_ENV: 'test',
  FORCE_COLOR: '0',
  NO_COLOR: '1',
}
// Each consumer resolves only what it installed, never the repository's packages.
for (const name of ['ENV_PATH', 'NODE_OPTIONS', 'NODE_PATH']) delete consumerEnv[name]

// Commands run in their own process group, so a timeout or an interruption stops every process
// a command started, and the temporary directories are still removed before exiting.
let activeGroup: number | undefined
let interruptedBy: NodeJS.Signals | undefined
function stopGroup(group: number) {
  try {
    process.kill(-group, 'SIGKILL')
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ESRCH') throw error
  }
}
for (const signal of ['SIGINT', 'SIGTERM'] as const)
  process.on(signal, () => {
    interruptedBy ??= signal
    if (activeGroup !== undefined) stopGroup(activeGroup)
  })

/** Runs a command to completion, rejecting with its output on failure, timeout or interruption. */
function run(
  cwd: string,
  command: string[],
  env: NodeJS.ProcessEnv = consumerEnv
): Promise<{ stdout: string; output: string }> {
  if (interruptedBy) return Promise.reject(new Error(`Interrupted by ${interruptedBy}`))
  console.log(`[consumer] ${command.join(' ')}`)
  return new Promise((resolvePromise, reject) => {
    const child = spawn(command[0], command.slice(1), {
      cwd,
      env,
      detached: true,
      stdio: ['ignore', 'pipe', 'pipe'],
    })
    activeGroup = child.pid
    let stdout = ''
    let output = ''
    child.stdout.setEncoding('utf8').on('data', (chunk: string) => {
      stdout += chunk
      output += chunk
    })
    child.stderr.setEncoding('utf8').on('data', (chunk: string) => (output += chunk))
    let timedOut = false
    const timer = setTimeout(() => {
      timedOut = true
      if (child.pid !== undefined) stopGroup(child.pid)
    }, commandTimeoutMs)
    child.once('error', reject)
    child.once('close', (status, signal) => {
      clearTimeout(timer)
      activeGroup = undefined
      // A process the command left behind would outlive the temporary directory it uses.
      if (child.pid !== undefined) stopGroup(child.pid)
      if (status === 0 && !timedOut && !interruptedBy) resolvePromise({ stdout, output })
      else {
        const reason = interruptedBy
          ? `interrupted by ${interruptedBy}`
          : timedOut
            ? `timed out after ${commandTimeoutMs}ms`
            : `status ${status}, signal ${signal}`
        reject(new Error(`${command.join(' ')} failed (${reason}):\n${output}`))
      }
    })
  })
}

async function readManifest(path: string): Promise<Record<string, any>> {
  return JSON.parse(await readFile(join(path, 'package.json'), 'utf8'))
}

async function readInstalledVersion(directory: string, name: string): Promise<string> {
  const manifest = await readManifest(join(directory, 'node_modules', name))
  return manifest.version
}

type Version = [number, number, number]
const parseVersion = (version: string) => version.split('.').map(Number) as Version
const compareVersions = (a: Version, b: Version) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2]

/** The alternatives of a peer range; only `^x.y.z` and `~x.y.z` joined by `||` are supported. */
function parseRange(name: string, range: string) {
  return range.split('||').map((alternative) => {
    const match = /^\s*([\^~])(\d+)\.(\d+)\.(\d+)\s*$/.exec(alternative)
    if (!match || (match[1] === '^' && match[2] === '0'))
      throw new Error(`Unsupported ${name} peer range: ${range}`)
    return { operator: match[1], minimum: match.slice(2).map(Number) as Version }
  })
}

/** The lowest version a peer range accepts. */
function resolveRangeMinimum(name: string, range: string): string {
  const [lowest] = parseRange(name, range)
    .map(({ minimum }) => minimum)
    .sort(compareVersions)
  return lowest.join('.')
}

/** The greatest stable published version a peer range accepts, whatever the dist-tags say. */
async function resolveLatest(name: string, range: string): Promise<string> {
  const { stdout } = await run(root, ['pnpm', 'view', name, 'versions', '--json'])
  const listed: unknown = JSON.parse(stdout)
  const alternatives = parseRange(name, range)
  const accepted = (Array.isArray(listed) ? listed : [listed])
    .filter((version): version is string => /^\d+\.\d+\.\d+$/.test(String(version)))
    .map(parseVersion)
    .filter((version) =>
      alternatives.some(
        ({ operator, minimum }) =>
          compareVersions(version, minimum) >= 0 &&
          version[0] === minimum[0] &&
          (operator === '^' || version[1] === minimum[1])
      )
    )
    .sort(compareVersions)
  const latest = accepted.at(-1)
  if (!latest) throw new Error(`The registry lists no stable ${name} version for ${range}`)
  return latest.join('.')
}

/**
 * Installs the archive with exact direct versions and strict peers, so any package's unmet peer
 * fails the install, then checks the pinned packages resolved as pinned.
 */
async function install(
  directory: string,
  manifest: Record<string, unknown>,
  pinned: Record<string, string>
) {
  await writeFile(join(directory, 'package.json'), JSON.stringify(manifest, null, 2) + '\n')
  // ts-exec needs its compiler binary.
  await writeFile(
    join(directory, 'pnpm-workspace.yaml'),
    JSON.stringify({ allowBuilds: { '@swc/core': true } }, null, 2) + '\n'
  )
  const { output } = await run(directory, [
    ...['pnpm', 'install', '--no-frozen-lockfile', '--strict-peer-dependencies'],
  ])
  if (/unmet peer|issues with peer dependencies|ERR_PNPM_PEER_DEP/i.test(output))
    throw new Error(`Consumer installation reports incompatible peers:\n${output}`)
  for (const [name, version] of Object.entries(pinned)) {
    const installed = await readInstalledVersion(directory, name)
    if (installed !== version) throw new Error(`${name} resolved ${installed}, expected ${version}`)
  }
}

// Type-checks and runs every public entry point the way an application imports it.
const consumerProbe = `import 'reflect-metadata'
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { Config } from '@adonisjs/core/config'
import type { HttpContext } from '@adonisjs/core/http'
import type { NextFn } from '@adonisjs/core/types/http'
import {
  configure,
  defineConfig,
  stubsRoot,
  isPrivatePeer,
  isTrustedUnsafeOrigin,
  parseOrigins,
  resolvePublicOrigin,
  type OriginGuardConfig,
  type OriginGuardOptions,
  type PublicOrigin,
  type UnsafeRequestHeaders,
} from '${packageName}'
import type {
  OriginGuardConfig as SubpathConfig,
  OriginGuardOptions as SubpathOptions,
  PublicOrigin as SubpathOrigin,
  UnsafeRequestHeaders as SubpathHeaders,
} from '${packageName}/types'
import OriginGuardMiddleware from '${packageName}/origin_guard_middleware'

const publicOrigin: PublicOrigin = resolvePublicOrigin('https://app.example', 'production', 'APP_URL')
assert.deepEqual(publicOrigin, { origin: 'https://app.example', secure: true })

const options: OriginGuardOptions = {
  publicOrigin: publicOrigin.origin,
  allowedOrigins: 'https://trusted.example',
  environment: 'production',
}
const sameOptions: SubpathOptions = options
const config: OriginGuardConfig = defineConfig(sameOptions)
const headers: UnsafeRequestHeaders = { origin: publicOrigin.origin }
const sameConfig: SubpathConfig = config
const sameOrigin: SubpathOrigin = publicOrigin
const sameHeaders: SubpathHeaders = headers
assert.equal(typeof configure, 'function')
assert.ok(existsSync(join(stubsRoot, 'config/origin_guard.stub')))
assert.equal(isTrustedUnsafeOrigin(sameHeaders, sameConfig), true)
assert.equal(isTrustedUnsafeOrigin({ origin: 'https://trusted.example' }, config), true)
assert.equal(isTrustedUnsafeOrigin({ origin: 'https://evil.example' }, config), false)
assert.equal(sameOrigin.origin, publicOrigin.origin)
assert.deepEqual(parseOrigins('https://a.example,https://b.example'), ['https://a.example', 'https://b.example'])
assert.equal(isPrivatePeer('10.0.0.1'), true)

const middleware: { handle(context: HttpContext, next: NextFn): Promise<unknown> } =
  new OriginGuardMiddleware(new Config({ origin_guard: config }))
assert.equal(typeof middleware.handle, 'function')
// The type entry has a runtime target, so a side-effect import or re-export of it resolves.
await import('${packageName}/types')
// A variable specifier: the type checker refuses the internal path as well.
const internalPath: string = '${packageName}/build/src/origins.js'
await assert.rejects(import(internalPath), {
  code: 'ERR_PACKAGE_PATH_NOT_EXPORTED',
})

// These errors prove the root declarations resolve through to the implementation declarations.
if (false) {
  // @ts-expect-error The defineConfig declaration requires options.
  defineConfig()
  // @ts-expect-error The origins declaration requires a list.
  parseOrigins()
  // @ts-expect-error The private-peer declaration requires an address.
  isPrivatePeer()
}
console.log('CONSUMER_PROBE_PASSED')
`

// Runs the middleware with only the production dependencies an application deploys.
const runtimeProbe = `import 'reflect-metadata'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { Config } from '@adonisjs/core/config'
const entry = import.meta.resolve('${packageName}')
assert.throws(() => createRequire(entry).resolve('@adonisjs/assembler'), { code: 'MODULE_NOT_FOUND' })
const { defineConfig, E_ORIGIN_GUARD_REJECTED } = await import(entry)
const { default: OriginGuardMiddleware } = await import('${packageName}/origin_guard_middleware')
const guard = new OriginGuardMiddleware(
  new Config({ origin_guard: defineConfig({ publicOrigin: 'https://app.example', environment: 'production' }) })
)
const write = (origin) => ({
  request: { method: () => 'POST', header: (name) => (name === 'origin' ? origin : undefined) },
})
assert.equal(await guard.handle(write('https://app.example'), async () => 'reached'), 'reached')
await assert.rejects(guard.handle(write('https://evil.example'), async () => 'reached'), E_ORIGIN_GUARD_REJECTED)
console.log('RUNTIME_PROBE_PASSED')
`

async function checkProfile(selected: string, archive: string, peerRanges: Record<string, string>) {
  const pinned = { ...floor }
  if (selected === 'latest')
    for (const name of Object.keys(floor))
      pinned[name] = await resolveLatest(name, peerRanges[name])
  const tools = Object.fromEntries(
    await Promise.all(tooling.map(async (name) => [name, await readInstalledVersion(root, name)]))
  )
  console.log(`[consumer] ${selected}: ${JSON.stringify(pinned)}`)

  const app = await mkdtemp(join(tmpdir(), `origin_guard_consumer_${selected}_`))
  try {
    await cp(join(root, 'tests/fixtures/application'), app, { recursive: true })
    await cp(archive, join(app, 'package.tgz'))
    await install(
      app,
      {
        name: 'origin-guard-consumer',
        private: true,
        type: 'module',
        imports: { '#start/*': './start/*.js' },
        dependencies: {
          '@adonisjs/core': pinned['@adonisjs/core'],
          [packageName]: 'file:./package.tgz',
          'reflect-metadata': tools['reflect-metadata'],
        },
        devDependencies: {
          '@adonisjs/assembler': pinned['@adonisjs/assembler'],
          '@poppinss/ts-exec': tools['@poppinss/ts-exec'],
          '@types/node': tools['@types/node'],
          'typescript': pinned.typescript,
        },
      },
      pinned
    )
    await writeFile(join(app, 'consumer.mts'), consumerProbe)
    // The AdonisJS peer declares optional integrations that are absent in a minimal consumer.
    await run(app, [
      ...['pnpm', 'exec', 'tsc', '--noEmit', '--strict', '--skipLibCheck'],
      ...['--module', 'nodenext', '--types', 'node', 'consumer.mts'],
    ])
    const { output: probe } = await run(app, ['node', 'consumer.mts'])
    if (!probe.includes('CONSUMER_PROBE_PASSED')) throw new Error(`Consumer probe: ${probe}`)

    // Configure the package and serve writes through the host's real framework entry points.
    await writeFile(
      join(app, 'tsconfig.json'),
      JSON.stringify({
        compilerOptions: {
          module: 'NodeNext',
          moduleResolution: 'NodeNext',
          rewriteRelativeImportExtensions: true,
        },
      })
    )
    await writeFile(join(app, '.env'), 'NODE_ENV=test\n')
    await writeFile(join(app, '.env.example'), 'NODE_ENV=test\n')
    const node = ['node', '--import=@poppinss/ts-exec']
    await run(app, [...node, 'ace.ts', 'configure', packageName])
    const { output: served } = await run(app, [...node, 'boot.ts'], {
      ...consumerEnv,
      ORIGIN_GUARD_PUBLIC_ORIGIN: 'https://app.example',
      ORIGIN_GUARD_ALLOWED_ORIGINS: 'https://trusted.example',
    })
    const expected = `WRITE_RESULTS ${JSON.stringify({
      foreign: { status: 403, body: 'Cross-site request rejected.', existing: 'reached' },
      listed: { status: 200, body: 'handler reached', existing: 'reached' },
      public: { status: 200, body: 'handler reached', existing: 'reached' },
    })}`
    if (!served.includes('HTTP_START_REACHED') || !served.includes(expected))
      throw new Error(`Configured application did not guard writes as expected:\n${served}`)
  } finally {
    await rm(app, { recursive: true, force: true })
  }

  const runtime = await mkdtemp(join(tmpdir(), `origin_guard_runtime_${selected}_`))
  try {
    await cp(archive, join(runtime, 'package.tgz'))
    const runtimePins = { '@adonisjs/core': pinned['@adonisjs/core'] }
    await install(
      runtime,
      {
        name: 'origin-guard-runtime',
        private: true,
        type: 'module',
        dependencies: {
          ...runtimePins,
          [packageName]: 'file:./package.tgz',
          'reflect-metadata': tools['reflect-metadata'],
        },
      },
      runtimePins
    )
    await writeFile(join(runtime, 'runtime.mjs'), runtimeProbe)
    const { output: probe } = await run(runtime, ['node', 'runtime.mjs'])
    if (!probe.includes('RUNTIME_PROBE_PASSED')) throw new Error(`Runtime probe: ${probe}`)
  } finally {
    await rm(runtime, { recursive: true, force: true })
  }
  console.log(`[consumer] PASS ${selected}`)
}

/** Builds and packs the checkout; a lock keeps concurrent runs from cleaning each other's build. */
async function packCheckout(archive: string) {
  const lock = join(root, 'tmp', 'consumer-build.lock')
  await mkdir(join(root, 'tmp'), { recursive: true })
  const handle = await open(lock, 'wx').catch((error: NodeJS.ErrnoException) => {
    if (error.code !== 'EEXIST') throw error
    throw new Error(
      `Another consumer run is building this checkout (${lock}). Remove the lock if that run has ended.`
    )
  })
  try {
    await handle.writeFile(String(process.pid))
    await handle.close()
    await run(root, ['pnpm', 'build'], process.env)
    await run(root, ['pnpm', 'pack', '--out', archive], process.env)
  } finally {
    await rm(lock, { force: true })
  }
}

const workspace = await mkdtemp(join(tmpdir(), 'origin_guard_archive_'))
try {
  // Every consumer installs one private copy, so a rebuild cannot change the archive mid-run.
  const archive = join(workspace, 'package.tgz')
  const explicitArchive = options.get('package')
  if (explicitArchive === undefined) await packCheckout(archive)
  else await cp(resolve(root, explicitArchive), archive)
  const extracted = join(workspace, 'extracted')
  await mkdir(extracted)
  await run(workspace, ['tar', '-xzf', archive, '-C', extracted])
  const packageRoot = join(extracted, 'package')
  const { stdout: listing } = await run(workspace, ['tar', '-tzf', archive])
  const files = listing
    .split('\n')
    .filter((line) => line && !line.endsWith('/'))
    .map((line) => line.replace(/^package\//, ''))
  const packed = await readManifest(packageRoot)
  const problems = await listPackageProblems(packageRoot, files, packed.exports)
  if (problems.length) throw new Error(`The archive is not publishable:\n${problems.join('\n')}`)

  const peerRanges: Record<string, string> = packed.peerDependencies ?? {}
  if (Object.keys(peerRanges).sort().join() !== Object.keys(floor).sort().join())
    throw new Error(`Packed peers ${Object.keys(peerRanges)} differ from the consumer floor table`)
  for (const [name, version] of Object.entries(floor)) {
    const declared = resolveRangeMinimum(name, peerRanges[name])
    if (declared !== version)
      throw new Error(`Peer floor mismatch for ${name}: ${version} vs declared ${declared}`)
  }
  for (const selected of profiles) await checkProfile(selected, archive, peerRanges)
  console.log(`[consumer] Complete: ${profiles.join(', ')}`)
} catch (error) {
  console.error(error instanceof Error ? error.message : error)
  process.exitCode = interruptedBy === 'SIGINT' ? 130 : interruptedBy === 'SIGTERM' ? 143 : 1
} finally {
  await rm(workspace, { recursive: true, force: true })
}
