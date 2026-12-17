import { inject } from '@adonisjs/core'
// The container uses this class at runtime through emitted decorator metadata.
// eslint-disable-next-line @typescript-eslint/consistent-type-imports
import { Config } from '@adonisjs/core/config'
import { RuntimeException } from '@adonisjs/core/exceptions'
import type { HttpContext } from '@adonisjs/core/http'
import type { NextFn } from '@adonisjs/core/types/http'
import { E_ORIGIN_GUARD_REJECTED } from './errors.ts'
import { isTrustedUnsafeOrigin } from './origin_check.ts'
import { isSerializedOrigin } from './origins.ts'
import type { OriginGuardConfig } from './types.ts'

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS'])

/** Refuses unsafe requests whose headers do not establish a trusted write origin. */
@inject()
export default class OriginGuardMiddleware {
  #config: OriginGuardConfig

  constructor(config: Config) {
    const resolved = config.get<OriginGuardConfig>('origin_guard')
    if (!resolved) {
      throw new RuntimeException(
        'Missing config/origin_guard.ts configuration. Run "node ace configure @kevinjohn/adonisjs-origin-guard" or export defineConfig(...) from config/origin_guard.ts'
      )
    }
    if (!isSerializedOrigin(resolved.publicOrigin)) {
      throw new RuntimeException(
        'config/origin_guard.ts publicOrigin must be a serialized bare HTTP(S) origin. Export defineConfig(...) from config/origin_guard.ts'
      )
    }
    const { allowedOrigins } = resolved
    if (
      allowedOrigins !== undefined &&
      !(Array.isArray(allowedOrigins) && allowedOrigins.every(isSerializedOrigin))
    ) {
      throw new RuntimeException(
        'config/origin_guard.ts allowedOrigins must be an array of serialized bare HTTP(S) origins. Export defineConfig(...) from config/origin_guard.ts'
      )
    }
    this.#config = resolved
  }

  /** Continues safe methods and unsafe requests from a trusted origin, or throws a 403. */
  async handle({ request }: HttpContext, next: NextFn) {
    if (SAFE_METHODS.has(request.method())) return next()

    if (
      !isTrustedUnsafeOrigin(
        { origin: request.header('origin'), fetchSite: request.header('sec-fetch-site') },
        this.#config
      )
    ) {
      throw new E_ORIGIN_GUARD_REJECTED()
    }
    return next()
  }
}
