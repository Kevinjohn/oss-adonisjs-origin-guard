import { InvalidArgumentsException } from '@adonisjs/core/exceptions'
import { parseOriginEntries, resolvePublicOrigin } from './origins.ts'
import type { OriginGuardConfig, OriginGuardOptions } from './types.ts'

/**
 * Validates the host's write origins when AdonisJS loads `config/origin_guard.ts`.
 * The public origin must be canonical. Additional allowed origins may be passed as a
 * comma-separated string or an array of origin strings. All origins require HTTPS in production.
 * Development and test accept HTTP additional origins, such as `http://localhost:5173`.
 *
 * @example
 * ```ts
 * import env from '#start/env'
 * import { defineConfig } from '@kevinjohn/adonisjs-origin-guard'
 *
 * export default defineConfig({
 *   publicOrigin: env.get('ORIGIN_GUARD_PUBLIC_ORIGIN'),
 *   allowedOrigins: env.get('ORIGIN_GUARD_ALLOWED_ORIGINS'),
 *   environment: env.get('NODE_ENV'),
 * })
 * ```
 */
export function defineConfig(options: OriginGuardOptions): OriginGuardConfig {
  if (typeof options !== 'object' || options === null || Array.isArray(options)) {
    throw new InvalidArgumentsException('config/origin_guard.ts options must be an object')
  }

  const { publicOrigin, allowedOrigins = '', environment } = options
  if (!['development', 'production', 'test'].includes(environment)) {
    throw new InvalidArgumentsException(
      'config/origin_guard.ts environment must be development, production or test'
    )
  }

  const { origin } = resolvePublicOrigin(
    publicOrigin,
    environment,
    'config/origin_guard.ts publicOrigin'
  )

  let entries: readonly string[]
  if (typeof allowedOrigins === 'string') {
    entries = allowedOrigins.split(',')
  } else if (
    Array.isArray(allowedOrigins) &&
    allowedOrigins.every((entry) => typeof entry === 'string')
  ) {
    entries = allowedOrigins
  } else {
    throw new InvalidArgumentsException(
      'config/origin_guard.ts allowedOrigins must be a string or an array of strings'
    )
  }

  return {
    publicOrigin: origin,
    allowedOrigins: parseOriginEntries(entries, {
      wildcard: 'config/origin_guard.ts allowedOrigins does not allow wildcard origins',
      invalid: (position) =>
        `config/origin_guard.ts allowedOrigins has an invalid origin at position ${position}: expected a bare HTTP(S) origin`,
      validateTransport: (url, position) => {
        if (environment === 'production' && url.protocol !== 'https:') {
          throw new InvalidArgumentsException(
            `config/origin_guard.ts allowedOrigins origin at position ${position} must use HTTPS in production`
          )
        }
      },
    }),
  }
}
