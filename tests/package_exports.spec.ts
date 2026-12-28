// The middleware's container decorator reads metadata, as in an application that preloads it.
import 'reflect-metadata'
import { rejects } from 'node:assert/strict'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { test } from '@japa/runner'
import { publicExports } from '../bin/helpers/package_contents.ts'

const root = new URL('../', import.meta.url)
const manifest = JSON.parse(readFileSync(new URL('package.json', root), 'utf8'))
const exportsMap: Record<string, string | { types: string; default: string }> = manifest.exports
// Each entry's public runtime names; the type entry has none.
const runtimeNames: Record<string, string[]> = {
  '.': [
    'E_ORIGIN_GUARD_REJECTED',
    'OriginGuardRejectedException',
    'configure',
    'createTrustProxy',
    'defineConfig',
    'errors',
    'isPrivatePeer',
    'isTrustedUnsafeOrigin',
    'parseOrigins',
    'parseProxyTrust',
    'resolvePublicOrigin',
    'stubsRoot',
  ],
  './types': [],
  './origin_guard_middleware': ['default'],
}

if (process.env.TEST_BUILT_EXPORTS === '1') {
  test.group('built package exports', () => {
    test('build excludes tests and tooling directories', ({ assert }) => {
      const entries = readdirSync(new URL('../build/', import.meta.url))
      for (const directory of ['tests', 'bin']) assert.notInclude(entries, directory)
    })

    test('declares exactly the public export map', ({ assert }) => {
      assert.deepEqual(exportsMap, publicExports)
      assert.sameMembers(Object.keys(runtimeNames), Object.keys(publicExports))
    })

    for (const [subpath, target] of Object.entries(exportsMap)) {
      test(`${subpath} imports built ESM with declarations`, async ({ assert }) => {
        const runtime = typeof target === 'string' ? target : target.default
        const declarations =
          typeof target === 'string' ? target.replace(/\.js$/, '.d.ts') : target.types
        assert.match(runtime, /^\.\/build\/.+\.js$/)
        assert.isTrue(existsSync(new URL(declarations, root)), `${declarations} is missing`)

        const specifier = `${manifest.name}${subpath.slice(1)}`
        assert.equal(import.meta.resolve(specifier), new URL(runtime, root).href)
        const loaded = await import(specifier)
        assert.deepEqual(Object.keys(loaded).sort(), runtimeNames[subpath])
      })
    }

    test('refuses deep imports of implementation modules', async () => {
      for (const path of ['build/src/origins.js', 'src/origins.ts', 'build/index.js']) {
        await rejects(() => import(`${manifest.name}/${path}`), {
          code: 'ERR_PACKAGE_PATH_NOT_EXPORTED',
        })
      }
    })
  })
}
