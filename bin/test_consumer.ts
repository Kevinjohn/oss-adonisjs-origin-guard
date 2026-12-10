import { spawnSync } from 'node:child_process'
import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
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

// The oldest peers the package supports. Each must match the floor of the packed peer range.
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
delete consumerEnv.ENV_PATH
delete consumerEnv.NODE_OPTIONS

/** Runs a command to completion and returns its output, throwing with the output on failure. */
function run(cwd: string, command: string[], env: NodeJS.ProcessEnv = consumerEnv): string {
  console.log(`[consumer] ${command.join(' ')}`)
  const result = spawnSync(command[0], command.slice(1), {
    cwd,
    env,
    encoding: 'utf8',
    timeout: commandTimeoutMs,
    killSignal: 'SIGKILL',
  })
  const output = `${result.stdout ?? ''}${result.stderr ?? ''}`
  if (result.error || result.status !== 0) {
    throw new Error(
      `${command.join(' ')} failed (status ${result.status}, signal ${result.signal}): ${result.error?.message ?? ''}\n${output}`
    )
  }
  return output
}

async function readManifest(path: string): Promise<Record<string, any>> {
  return JSON.parse(await readFile(join(path, 'package.json'), 'utf8'))
}

async function readInstalledVersion(directory: string, name: string): Promise<string> {
  const manifest = await readManifest(join(directory, 'node_modules', name))
  return manifest.version
}

/** The greatest stable version the registry lists for a range. */
function resolveLatest(name: string, range: string): string {
  const listed: unknown = JSON.parse(
    run(root, ['pnpm', 'view', `${name}@${range}`, 'version', '--json'])
  )
  const versions = (Array.isArray(listed) ? listed : [listed]).filter(
    (version): version is string => typeof version === 'string' && /^\d+\.\d+\.\d+$/.test(version)
  )
  const parts = (version: string) => version.split('.').map(Number)
  const latest = versions.sort((a, b) => {
    const [left, right] = [parts(a), parts(b)]
    return left[0] - right[0] || left[1] - right[1] || left[2] - right[2]
  })[versions.length - 1]
  if (!latest) throw new Error(`The registry lists no stable ${name} version for ${range}`)
  return latest
}

/** Installs the archive with the given dependencies and checks the peers resolved as pinned. */
async function install(
  directory: string,
  manifest: Record<string, unknown>,
  pinned: Record<string, string>
) {
  await writeFile(join(directory, 'package.json'), JSON.stringify(manifest, null, 2) + '\n')
  // Overrides hold transitive copies to the same versions; ts-exec needs its compiler binary.
  await writeFile(
    join(directory, 'pnpm-workspace.yaml'),
    JSON.stringify({ overrides: pinned, allowBuilds: { '@swc/core': true } }, null, 2) + '\n'
  )
  const output = run(directory, ['pnpm', 'install', '--no-frozen-lockfile'])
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
    for (const name of Object.keys(floor)) pinned[name] = resolveLatest(name, peerRanges[name])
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
    run(app, [
      ...['pnpm', 'exec', 'tsc', '--noEmit', '--strict', '--skipLibCheck'],
      ...['--module', 'nodenext', '--types', 'node', 'consumer.mts'],
    ])
    const probe = run(app, ['node', 'consumer.mts'])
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
    run(app, [...node, 'ace.ts', 'configure', packageName])
    const served = run(app, [...node, 'boot.ts'], {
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
    const probe = run(runtime, ['node', 'runtime.mjs'])
    if (!probe.includes('RUNTIME_PROBE_PASSED')) throw new Error(`Runtime probe: ${probe}`)
  } finally {
    await rm(runtime, { recursive: true, force: true })
  }
  console.log(`[consumer] PASS ${selected}`)
}

const workspace = await mkdtemp(join(tmpdir(), 'origin_guard_archive_'))
try {
  // Every consumer installs one private copy, so a rebuild cannot change the archive mid-run.
  const archive = join(workspace, 'package.tgz')
  const explicitArchive = options.get('package')
  if (explicitArchive === undefined) {
    run(root, ['pnpm', 'build'], process.env)
    run(root, ['pnpm', 'pack', '--out', archive], process.env)
  } else await cp(resolve(root, explicitArchive), archive)
  const extracted = join(workspace, 'extracted')
  await mkdir(extracted)
  run(workspace, ['tar', '-xzf', archive, '-C', extracted])
  const packageRoot = join(extracted, 'package')
  const files = run(workspace, ['tar', '-tzf', archive])
    .split('\n')
    .filter((line) => line && !line.endsWith('/'))
    .map((line) => line.replace(/^package\//, ''))
  const packed = await readManifest(packageRoot)
  const problems = await listPackageProblems(packageRoot, files, packed.exports)
  if (problems.length) throw new Error(`The archive is not publishable:\n${problems.join('\n')}`)
  for (const [name, version] of Object.entries(floor)) {
    const declared = packed.peerDependencies?.[name]?.match(/\d+\.\d+\.\d+/)?.[0]
    if (declared !== version)
      throw new Error(`Peer floor mismatch for ${name}: ${version} vs declared ${declared}`)
  }
  for (const selected of profiles) await checkProfile(selected, archive, packed.peerDependencies)
  console.log(`[consumer] Complete: ${profiles.join(', ')}`)
} finally {
  await rm(workspace, { recursive: true, force: true })
}
