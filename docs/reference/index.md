# Configuration and errors

`defineConfig` validates the application-owned configuration at boot. It requires `publicOrigin`,
accepts optional `allowedOrigins` as a comma-separated string or array, and takes the AdonisJS
environment (`production`, `development` or `test`). It returns a `publicOrigin` in serialized form
and an array of serialized allowed origins.

Use `parseOrigins` when another setting, such as CORS, needs the same comma-separated list. It skips
blank entries, normalizes host case, default ports and an optional root slash, and rejects wildcard,
credentials, non-HTTP(S), non-root paths, query and fragment delimiters. It does not enforce an
environment-specific HTTPS policy; `defineConfig` does.

`resolvePublicOrigin` validates one already-canonical public origin and reports whether it uses
HTTPS. `isTrustedUnsafeOrigin` exposes the same exact header decision used by the middleware.
`isPrivatePeer` is an address classifier for the host's `trustProxy` callback, not a proxy identity
check. `parseProxyTrust` validates an operator's proxy trust setting and `createTrustProxy` returns
the matching `trustProxy` callback; see [proxy trust](../guide/operations.md#proxy-trust).

The middleware is exported by the package subpath
`@kevinjohn/adonisjs-origin-guard/origin_guard_middleware`. The package root exports its configure
function, config helpers and types. `@kevinjohn/adonisjs-origin-guard/types` is also available as a
types subpath. The generated reference includes these public exports and the middleware class.

## Exception

`OriginGuardRejectedException` and its `E_ORIGIN_GUARD_REJECTED` alias are available from the package
root, as named exports and in the `errors` namespace. Your registered AdonisJS exception handler answers it with status 403,
`Cache-Control: no-store` and
`{ errors: [{ code: 'E_ORIGIN_GUARD_REJECTED', message: 'Cross-site request rejected.' }] }`. The application may catch this exception in its own
HTTP exception handler to choose a response format.

[API overview and source links](api-overview.md).
