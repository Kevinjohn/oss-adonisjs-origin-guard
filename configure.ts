import type Configure from '@adonisjs/core/commands/configure'
import { EnvEditor } from '@adonisjs/core/env/editor'
import { stubsRoot } from './stubs/main.ts'

const middlewarePath = '@kevinjohn/adonisjs-origin-guard/origin_guard_middleware'
const guardImport = `() => import('${middlewarePath}')`

/** The parts of the ts-morph array node that hold the `server.use([...])` stack. */
interface MiddlewareArray {
  getElements(): { getText(): string }[]
  insertElement(index: number, text: string): unknown
  removeElement(index: number): void
}

/** Finds the literal `server.use([...])` array in `start/kernel.ts`, when the codemods can parse it. */
async function findServerStack(
  command: Configure,
  codemods: Awaited<ReturnType<Configure['createCodemods']>>
) {
  const project = await codemods.getTsMorphProject()
  const kernel = project?.getSourceFile(command.app.startPath('kernel.ts'))
  const stack = kernel
    ?.getDescendants()
    .find(
      (node) =>
        node.getKindName() === 'ArrayLiteralExpression' &&
        node.getParent()?.getFirstChild()?.getText() === 'server.use'
    )
  return kernel && stack ? { kernel, stack: stack as unknown as MiddlewareArray } : undefined
}

/**
 * Scaffolds the application's configuration and registers the server middleware at the end of the
 * server stack, after existing middleware such as CORS, so a refused write carries CORS headers.
 * A new registration goes before `@adonisjs/vite/vite_middleware`, whose development server can
 * answer writes through `server.proxy` or plugin middleware.
 */
export async function configure(command: Configure) {
  try {
    await command.app.import('@adonisjs/assembler/code_transformer')
  } catch (error) {
    if (
      !(error instanceof Error) ||
      !('code' in error) ||
      error.code !== 'ERR_MODULE_NOT_FOUND' ||
      !error.message.startsWith("Cannot find package '@adonisjs/assembler'")
    ) {
      throw error
    }
    command.logger.error('Install @adonisjs/assembler in the application to configure Origin Guard')
    command.exitCode = 1
    return
  }

  const codemods = await command.createCodemods()

  await codemods.makeUsingStub(stubsRoot, 'config/origin_guard.stub', {})
  const variables = {
    ORIGIN_GUARD_PUBLIC_ORIGIN: 'Env.schema.string()',
    ORIGIN_GUARD_ALLOWED_ORIGINS: 'Env.schema.string.optional()',
  }
  await codemods.defineEnvValidations({ variables })

  // The environment codemod overwrites assignments, so only add entirely new keys.
  const envEditor = await EnvEditor.create(command.app.appRoot)
  const envFiles = envEditor.toJSON()
  const placeholders = Object.fromEntries(
    Object.keys(variables)
      .filter((key) => {
        const assignment = new RegExp(`^\\s*(?:export\\s+)?${key}\\s*=`)
        return !envFiles.some(({ contents }) => contents.some((line) => assignment.test(line)))
      })
      .map((key) => [key, ''])
  )
  if (Object.keys(placeholders).length) await codemods.defineEnvVariables(placeholders)
  const existing = await findServerStack(command, codemods)
  const registered = existing?.stack.getElements().some((e) => e.getText() === guardImport)
  await codemods.registerMiddleware('server', [
    {
      name: 'originGuard',
      path: middlewarePath,
      position: 'after',
    },
  ])
  if (registered) return

  const found = await findServerStack(command, codemods)
  const elements = found?.stack.getElements().map((element) => element.getText()) ?? []
  const vite = elements.findIndex((text) => text.includes('@adonisjs/vite/vite_middleware'))
  const guard = elements.indexOf(guardImport)
  if (!found || vite === -1 || guard < vite) return
  found.stack.removeElement(guard)
  found.stack.insertElement(vite, guardImport)
  found.kernel.formatText({ indentSize: 2, convertTabsToSpaces: true })
  await found.kernel.save()
}
