import { Exception } from '@adonisjs/core/exceptions'
import type { HttpContext } from '@adonisjs/core/http'

/**
 * Raised when an unsafe HTTP request fails origin verification (`Origin` or `Sec-Fetch-Site`).
 * Applications can catch `E_ORIGIN_GUARD_REJECTED` in their HTTP exception handler to customise
 * the response for Inertia, Edge or API clients.
 */
export class OriginGuardRejectedException extends Exception {
  static code = 'E_ORIGIN_GUARD_REJECTED'
  static status = 403
  static message = 'Cross-site request rejected.'

  constructor() {
    super()
  }

  async handle(error: this, ctx: HttpContext) {
    ctx.response.status(error.status).send({ error: error.message })
  }
}

/** Alias of `OriginGuardRejectedException` matching AdonisJS exception code naming. */
export const E_ORIGIN_GUARD_REJECTED = OriginGuardRejectedException
