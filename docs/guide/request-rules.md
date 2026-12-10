# Request rules

The middleware allows `GET`, `HEAD` and `OPTIONS` without origin checks. For other methods it calls
`isTrustedUnsafeOrigin` with only the `Origin` and `Sec-Fetch-Site` request headers.

| Unsafe request headers                                                        | Decision                              |
| ----------------------------------------------------------------------------- | ------------------------------------- |
| `Origin` exactly equals `publicOrigin` or an entry in `allowedOrigins`        | Continue to the next middleware       |
| `Origin` is absent or empty and `Sec-Fetch-Site` is `same-origin`             | Continue to the next middleware       |
| `Origin` is absent or empty and `Sec-Fetch-Site` is absent or any other value | Throw `E_ORIGIN_GUARD_REJECTED` (403) |
| `Origin` is `null` or any other non-matching value                            | Throw `E_ORIGIN_GUARD_REJECTED` (403) |

Origin comparison is exact. The request's `Host`, protocol and other headers do not add trust.
Origins are normalized when configuration is built, not when request headers are compared. A site
served under another hostname or port must be listed explicitly.

When Origin Guard replaces Shield's token-based CSRF check, disable Shield's CSRF check to avoid
running both protections. A non-browser client without fetch metadata can send a trusted `Origin`
header on unsafe requests. The package does not issue or verify a form token.

For standalone parsing and decision helpers, see the [API overview](../reference/api-overview.md).
