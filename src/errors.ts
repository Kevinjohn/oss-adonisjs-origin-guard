import { Exception } from '@adonisjs/core/exceptions'
import type { HttpContext } from '@adonisjs/core/http'

/** The slice of `@adonisjs/i18n`'s translator the error handler uses. */
interface Translator {
  t(key: string, data: Record<string, unknown>, fallback: string): string
}

/**
 * Raised when an unsafe HTTP request fails origin verification (`Origin` or `Sec-Fetch-Site`).
 * Applications can catch `E_ORIGIN_GUARD_REJECTED` in their HTTP exception handler to customise
 * the response for Inertia, Edge or API clients. The default `handle()` answers every request with
 * `403` and `{ errors: [{ code, message }] }` JSON, bypassing status pages and content negotiation unless
 * the application intercepts `E_ORIGIN_GUARD_REJECTED`. `report()` logs the request's `Origin` and `Sec-Fetch-Site`, each cut to 512 characters,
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

  /**
   * Sends the exception's 403 status, `Cache-Control: no-store` and `{ errors: [{ code, message }] }`.
   * The message is `ctx.i18n.t('errors.<code>', {}, <English>)` when `ctx.i18n` exists.
   */
  async handle(error: this, ctx: HttpContext): Promise<void> {
    const i18n = (ctx as { i18n?: Translator }).i18n
    const message = i18n ? i18n.t(`errors.${error.code}`, {}, error.message) : error.message
    ctx.response
      .status(error.status)
      .header('Cache-Control', 'no-store')
      .type('json')
      .json({ errors: [{ code: error.code, message }] })
  }
}

/** Alias of `OriginGuardRejectedException` matching AdonisJS exception code naming. */
export const E_ORIGIN_GUARD_REJECTED = OriginGuardRejectedException
