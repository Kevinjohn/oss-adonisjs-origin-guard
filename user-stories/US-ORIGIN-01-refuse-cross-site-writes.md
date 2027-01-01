# US-ORIGIN-01 — Refuse cross-site writes

As an application developer, I want browser writes from untrusted origins refused before they reach my routes so that a hostile page cannot make a signed-in user change data, without issuing or checking a CSRF token.

**Status:** Current
**Access:** Application developer who controls `start/kernel.ts` and the host's origin settings. Applies to every request through the server middleware stack. Hosts can also call the exported decision helper directly.
**Entry:** [Ace configure](US-ORIGIN-05-install-and-start.md) registers the package middleware in `start/kernel.ts`. Hosts can call `isTrustedUnsafeOrigin({ origin, fetchSite }, config)` directly to get a boolean for the two optional headers.
**Documentation:** [Request rules](../docs/guide/request-rules.md), [rejection handling and logs](../docs/guide/operations.md#rejections-and-logs) and the [trusted frontend recipe](../docs/recipes/allow-another-origin.md).
**Source:** [Middleware](../src/origin_guard_middleware.ts) and [origin decision](../src/origin_check.ts).
**Coverage:** [Origin-check tests](../tests/origin_check.spec.ts) and [HTTP startup fixture](../tests/configure.spec.ts).

## Acceptance criteria

| Input            | Control                            | Required/default/conditions                                                                                                                                                                                          |
| ---------------- | ---------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `publicOrigin`   | `OriginGuardConfig.publicOrigin`   | Required. A validated origin the application is served from, in the serialized form browsers send; [US-ORIGIN-02](US-ORIGIN-02-validate-public-origin.md) produces it during host startup.                           |
| `allowedOrigins` | `OriginGuardConfig.allowedOrigins` | Optional; defaults to none. Further [validated serialized origins](US-ORIGIN-03-parse-trusted-origins.md) trusted for writes. At application startup, `defineConfig` requires HTTPS for these origins in production. |
| `Origin`         | Request header                     | Compared as sent; nothing is normalised. An empty value counts as absent.                                                                                                                                            |
| `Sec-Fetch-Site` | Request header                     | Decides the result only when `Origin` is absent or empty; only `same-origin` is accepted.                                                                                                                            |

- `GET`, `HEAD` and `OPTIONS` pass through without reading either header.
- A non-empty Origin decides the outcome even when Sec-Fetch-Site disagrees. Any other method is accepted when `Origin` equals the public origin or an allowed origin exactly, or when `Origin` is absent or empty and `Sec-Fetch-Site` is `same-origin`.
- If `origin_guard` configuration is missing, middleware construction throws `RuntimeException` with setup guidance. It also throws `RuntimeException`, naming the key, when the public origin or `allowedOrigins` is not in serialized form (a config that bypasses `defineConfig`). AdonisJS constructs the middleware for each request, so every request through the server stack fails until the config is corrected.
- Every other write, including `Origin: null`, a `same-site` or `cross-site` fetch without `Origin`, and a request with neither header, throws `E_ORIGIN_GUARD_REJECTED` and stops the rest of the stack. The exception has status `403`. The built-in AdonisJS server fallback sends the exception message as text when no app handler is registered. An app handler delegating to the exception’s `handle` sends `403` with `Cache-Control: no-store` and `{ "errors": [{ "code": "E_ORIGIN_GUARD_REJECTED", "message": "Cross-site request rejected." }] }`, with the message translated under `errors.E_ORIGIN_GUARD_REJECTED` when `ctx.i18n` exists. An app handler can render its own response. When AdonisJS reports the exception through its `report` method, the request logger logs a warning with `request_id`, `origin` and `fetchSite`. Header values are capped at 512 characters each. The exception report bypasses the app handler’s `context()` and `getErrorLogLevel()` overrides. Its `ignoreStatuses` and `ignoreCodes` can still suppress the report.
- A browser calling from an allowed frontend origin also needs host CORS settings. A write that requires preflight, such as a JSON `POST`, reaches Origin Guard only after preflight succeeds. CORS controls whether frontend JavaScript can read the response.
- `Host` and the request protocol are never consulted. A non-browser client without fetch metadata can supply a trusted `Origin`.
- The host supplies validated configuration at startup. Each time the middleware is constructed, it checks that the configured origins are in serialized form; it does not reapply the environment's HTTPS policy. It then compares request headers with that configuration.
- The host turns off Shield's token-based CSRF if this middleware replaces it; the package does not. The host must keep GET, HEAD and OPTIONS free of state-changing actions and apply authentication and authorisation separately.

## User flow

```mermaid
flowchart TD
    P["Application boots with validated write origins"] --> A["Frontend asks the browser to send a write to the application"]
    A --> X1{"Browser requires a CORS preflight?"}
    X1 -->|No| W["Browser sends the write"]
    X1 -->|Yes| X2["Browser sends an OPTIONS preflight"]
    X2 --> X3{"Host CORS permits the preflight?"}
    X3 -->|No| X4["Browser does not send the write"]
    X3 -->|Yes| W
    W --> B{"GET, HEAD or OPTIONS?"}
    B -->|Yes| C["Request continues through the middleware stack"]
    B -->|No| D{"Origin present and not empty?"}
    D -->|Yes| E{"Origin is the public origin or an allowed origin?"}
    D -->|No| F{"Sec-Fetch-Site is same-origin?"}
    E -->|Yes| C
    F -->|Yes| C
    E -->|No| G["Write is refused before it reaches the route; default response is 403"]
    F -->|No| G
```

## Code flow

Scope: the package middleware and standalone origin decision. The application owns its trusted origins and Shield configuration. Direct helper callers supply their own serialized origins.

```mermaid
flowchart TD
    O["defineConfig validates write origins when the host loads the config"] -.-> P
    P["OriginGuardMiddleware reads origin_guard from the injected Config"] --> X{"Configuration present and serialized?"}
    X -->|No| W["throw RuntimeException naming the missing config or key"]
    X -->|Yes| A["OriginGuardMiddleware.handle(ctx, next)"]
    A --> B{"SAFE_METHODS.has(request.method())? (GET, HEAD or OPTIONS)"}
    B -->|Yes| N["return next()"]
    B -->|No| R["Read origin and sec-fetch-site via request.header"]
    R --> C["isTrustedUnsafeOrigin({ origin, fetchSite }, config)"]
    A2["Host directly calls isTrustedUnsafeOrigin(headers, config)"] --> C
    C --> D{"origin empty or absent?"}
    D -->|Yes| E["return fetchSite === 'same-origin'"]
    D -->|No| F["return false for Origin null; otherwise origin === publicOrigin or allowedOrigins is an array that includes origin"]
    E --> S{"Who called the helper?"}
    F --> S
    S -->|Host code| T["Return boolean to host"]
    S -->|Middleware| G{"Decision is true?"}
    G -->|Yes| N
    G -->|No| H["throw E_ORIGIN_GUARD_REJECTED"]
    H --> V["Hand off to the HTTP exception handler"]
    V -->|No app handler| L["AdonisJS server fallback sends 403 and message text"]
    V -->|App delegates to the exception| J["OriginGuardRejectedException.handle sends 403 JSON"]
    V -->|App handles exception itself| K["App chooses response"]
    V -.->|Handler delegates reporting and does not ignore error| Z["Exception report logs warn with request ID and capped header values"]
```

**Code references:** [Boot validation](US-ORIGIN-05-install-and-start.md#code-flow), [OriginGuardMiddleware](../src/origin_guard_middleware.ts), [isTrustedUnsafeOrigin](../src/origin_check.ts), [OriginGuardConfig](../src/types.ts), [default exception handler](../src/errors.ts).
