import { Exception } from '@adonisjs/core/exceptions'
import type { HttpContext } from '@adonisjs/core/http'

/**
 * Raised when an unsafe HTTP request fails origin verification (`Origin` or `Sec-Fetch-Site`).
 * Applications can catch `E_ORIGIN_GUARD_REJECTED` in their HTTP exception handler to customise
 * the response for Inertia, Edge or API clients. The default `handle()` answers every request with
 * `403` and `{ error }` JSON, bypassing status pages and content negotiation unless the application
 * intercepts `E_ORIGIN_GUARD_REJECTED`. `report()` logs the request's `Origin` and `Sec-Fetch-Site`, each cut to 512 characters,
 * at `warn` through the request logger, which carries `request_id`. It replaces the exception
 * handler's default report, so a handler's `context()` and `getErrorLogLevel()` overrides do not
 * apply to this exception; its `ignoreStatuses` and `ignoreCodes` still do.
 */
export class OriginGuardRejectedException extends Exception {
  static code = 'E_ORIGIN_GUARD_REJECTED'
  static status = 403
  static message = 'Cross-site request rejected.'

  constructor() {
    super()
  }

  /** Logs the rejected request with origin and fetch-site headers capped at 512 characters. */
  report(error: this, ctx: HttpContext) {
    // Any real origin fits; the cap keeps a flood of oversized headers from inflating the log.
    const logged = (name: string) => ctx.request.header(name)?.slice(0, 512)
    ctx.logger.warn(
      { origin: logged('origin'), fetchSite: logged('sec-fetch-site') },
      error.message
    )
  }

  /** Sends the rejection as JSON with the exception's 403 status. */
  async handle(error: this, ctx: HttpContext) {
    ctx.response.status(error.status).send({ error: error.message })
  }
}

/** Alias of `OriginGuardRejectedException` matching AdonisJS exception code naming. */
export const E_ORIGIN_GUARD_REJECTED = OriginGuardRejectedException
