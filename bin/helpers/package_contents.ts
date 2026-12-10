import { readFile } from 'node:fs/promises'
import { isDeepStrictEqual } from 'node:util'
import { join, posix } from 'node:path'

/** The complete public export map every packed manifest must carry. */
export const publicExports = {
  '.': './build/index.js',
  './types': { types: './build/src/types.d.ts', default: './build/src/types.js' },
  './origin_guard_middleware': './build/src/origin_guard_middleware.js',
}

const rootFiles = ['CHANGELOG.md', 'LICENSE.md', 'README.md', 'package.json']
const stubFiles = ['build/stubs/main.js', 'build/stubs/config/origin_guard.stub']

/** Declaration files that a `.d.ts` file imports or re-exports by relative path. */
function listRelativeDeclarations(path: string, source: string): string[] {
  const specifiers = source.matchAll(/(?:\bfrom\s*|\bimport\s*\(\s*)['"](\.{1,2}\/[^'"]+)['"]/g)
  return [...specifiers].map(([, specifier]) =>
    posix.join(posix.dirname(path), specifier).replace(/\.(?:d\.)?[jt]s$/, '.d.ts')
  )
}

/**
 * Every problem with a package archive: an export map other than {@link publicExports}, a file
 * outside the build output and release documents, or a missing entry point, stub, release
 * document or declaration reachable from an entry point. `directory` holds the files to read.
 */
export async function listPackageProblems(
  directory: string,
  files: string[],
  exportsMap: unknown
): Promise<string[]> {
  const problems: string[] = []
  if (!isDeepStrictEqual(exportsMap, publicExports))
    problems.push(`Export map differs from the public map: ${JSON.stringify(exportsMap)}`)
  for (const path of files)
    if (
      !rootFiles.includes(path) &&
      !(/^build\/.+\.(js|d\.ts|stub)$/.test(path) && !/^build\/(bin|tests)\//.test(path))
    )
      problems.push(`Unexpected packed file: ${path}`)

  const required = [...rootFiles, ...stubFiles]
  const pending: string[] = []
  for (const target of Object.values(publicExports)) {
    const runtime = typeof target === 'string' ? target : target.default
    required.push(posix.normalize(runtime))
    pending.push(
      posix.normalize(typeof target === 'string' ? runtime.replace(/\.js$/, '.d.ts') : target.types)
    )
  }
  const declarations = new Set<string>()
  for (let path = pending.pop(); path !== undefined; path = pending.pop()) {
    if (declarations.has(path)) continue
    declarations.add(path)
    if (!files.includes(path)) continue
    pending.push(...listRelativeDeclarations(path, await readFile(join(directory, path), 'utf8')))
  }
  for (const path of [...required, ...declarations])
    if (!files.includes(path)) problems.push(`Missing packed file: ${path}`)
  return problems
}
