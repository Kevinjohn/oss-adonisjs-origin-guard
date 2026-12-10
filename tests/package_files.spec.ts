import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { test } from '@japa/runner'

const root = fileURLToPath(new URL('../', import.meta.url))

/** Paths `pnpm pack` would put in the package archive. */
function listPackedFiles(): string[] {
  const pack = spawnSync('pnpm', ['pack', '--dry-run', '--json'], { cwd: root, encoding: 'utf8' })
  if (pack.status !== 0) throw new Error(pack.stderr)
  return (JSON.parse(pack.stdout) as { files: { path: string }[] }).files.map((file) => file.path)
}

const rootFiles = ['CHANGELOG.md', 'LICENSE.md', 'README.md', 'package.json']

if (process.env.TEST_BUILT_EXPORTS === '1') {
  test('packs only the built package and its release documents', ({ assert }) => {
    const files = listPackedFiles()
    const unexpected = files.filter(
      (path) =>
        !rootFiles.includes(path) &&
        !(/^build\/.+\.(js|d\.ts|stub)$/.test(path) && !/^build\/(bin|tests)\//.test(path))
    )
    assert.deepEqual(unexpected, [])
    for (const path of [
      ...rootFiles,
      'build/index.js',
      'build/index.d.ts',
      'build/configure.d.ts',
      'build/src/types.js',
      'build/src/types.d.ts',
      'build/src/origin_guard_middleware.js',
      'build/src/origin_guard_middleware.d.ts',
      'build/stubs/main.js',
      'build/stubs/main.d.ts',
      'build/stubs/config/origin_guard.stub',
    ])
      assert.include(files, path)
  })
}
