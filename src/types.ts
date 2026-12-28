/** Host-provided settings consumed by `defineConfig`. */
export interface OriginGuardOptions {
  /** The application's canonical public origin. */
  publicOrigin: string
  /**
   * Additional write origins as a comma-separated string or array. Production requires HTTPS.
   * The CORS origin list is separate: an origin listed only there can read but its writes are
   * refused. `parseOrigins(env.get('ORIGIN_GUARD_ALLOWED_ORIGINS') ?? '')` reuses one list for both.
   */
  allowedOrigins?: string | readonly string[]
  /** The application's runtime environment, which determines the HTTPS policy. */
  environment: 'production' | 'development' | 'test'
}

/**
 * The origins an unsafe request may come from, in the serialized form browsers send.
 * Constructing `OriginGuardMiddleware`, which AdonisJS does for each request, throws
 * `RuntimeException` for a value not in this form. `defineConfig` produces it.
 */
export interface OriginGuardConfig {
  /**
   * The public origin in the serialized form browsers send.
   */
  publicOrigin: string
  /**
   * Further validated serialized origins trusted for writes. Use `defineConfig` to validate
   * their syntax and enforce the environment's transport policy.
   */
  allowedOrigins?: readonly string[]
}

/** The two request headers the decision reads. */
export interface UnsafeRequestHeaders {
  origin?: string
  fetchSite?: string
}

/** One validated public origin and whether it is served over HTTPS. */
export interface PublicOrigin {
  origin: string
  secure: boolean
}

/**
 * Which peers may supply forwarded headers: none, loopback, loopback and private networks, or the
 * listed literal IP addresses and CIDR ranges.
 */
export type ProxyTrustSetting = 'off' | 'loopback' | 'private' | string[]
