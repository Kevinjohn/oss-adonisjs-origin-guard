import { spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { test } from '@japa/runner'
import { listPackageProblems } from '../bin/helpers/package_contents.ts'

const root = fileURLToPath(new URL('../', import.meta.url))
const manifest = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'))

/** Paths `pnpm pack` would put in the package archive. */
function listPackedFiles(): string[] {
  const pack = spawnSync('pnpm', ['pack', '--dry-run', '--json'], { cwd: root, encoding: 'utf8' })
  if (pack.status !== 0) throw new Error(pack.stderr)
  return (JSON.parse(pack.stdout) as { files: { path: string }[] }).files.map((file) => file.path)
}

if (process.env.TEST_BUILT_EXPORTS === '1') {
  test('packs only the built package and its release documents', async ({ assert }) => {
    assert.deepEqual(await listPackageProblems(root, listPackedFiles(), manifest.exports), [])
  })

  test('reports a declaration an entry point re-exports when the archive lacks it', async ({
    assert,
  }) => {
    const files = listPackedFiles().filter((path) => path !== 'build/src/errors.d.ts')
    assert.deepEqual(await listPackageProblems(root, files, manifest.exports), [
      'Missing packed file: build/src/errors.d.ts',
    ])
  })
}
