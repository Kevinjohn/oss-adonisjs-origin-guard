import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { test } from '@japa/runner'
import { listPackageProblems, publicExports } from '../../bin/helpers/package_contents.ts'

const declarations = [
  'build/index.d.ts',
  'build/src/types.d.ts',
  'build/src/origin_guard_middleware.d.ts',
]
const files = [
  'CHANGELOG.md',
  'LICENSE.md',
  'README.md',
  'package.json',
  'build/index.js',
  'build/src/types.js',
  'build/src/origin_guard_middleware.js',
  'build/stubs/main.js',
  'build/stubs/config/origin_guard.stub',
  ...declarations,
]

test.group('package contents', (group) => {
  let directory = ''
  group.each.setup(async () => {
    directory = await mkdtemp(join(tmpdir(), 'origin-guard-package-contents-'))
    for (const path of declarations) {
      await mkdir(dirname(join(directory, path)), { recursive: true })
      await writeFile(join(directory, path), 'export {}\n')
    }
    return () => rm(directory, { recursive: true, force: true })
  })

  test('a complete archive has no problems', async ({ assert }) => {
    assert.deepEqual(await listPackageProblems(directory, files, publicExports), [])
  })

  test('reports an export map other than the public map', async ({ assert }) => {
    const exportsMap = { ...publicExports, './origins': './build/src/origins.js' }
    assert.deepEqual(await listPackageProblems(directory, files, exportsMap), [
      `Export map differs from the public map: ${JSON.stringify(exportsMap)}`,
    ])
  })

  test('reports private and unlisted files', async ({ assert }) => {
    const extra = ['src/origins.ts', 'build/tests/origins.spec.js', 'tmp/notes.txt']
    assert.deepEqual(await listPackageProblems(directory, [...files, ...extra], publicExports), [
      'Unexpected packed file: src/origins.ts',
      'Unexpected packed file: build/tests/origins.spec.js',
      'Unexpected packed file: tmp/notes.txt',
    ])
  })
})
