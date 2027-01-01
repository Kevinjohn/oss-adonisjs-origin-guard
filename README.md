# Origin Guard for AdonisJS

[![coverage](https://codecov.io/gh/Kevinjohn/oss-adonisjs-origin-guard/branch/main/graph/badge.svg)](https://app.codecov.io/gh/Kevinjohn/oss-adonisjs-origin-guard)
[![checks](https://github.com/Kevinjohn/oss-adonisjs-origin-guard/actions/workflows/checks.yml/badge.svg?branch=main)](https://github.com/Kevinjohn/oss-adonisjs-origin-guard/actions/workflows/checks.yml)
[![Node.js 24.11.1+](https://img.shields.io/badge/node-%3E%3D24.11.1-339933)](package.json)
[![AdonisJS 7](https://img.shields.io/badge/AdonisJS-7-5a45ff)](https://adonisjs.com)

> Pre-release (`0.10.0`). Installed from GitHub releases; not published to npm.

Origin and proxy-peer security for AdonisJS 7 applications:

- Header-based cross-site write protection (`Origin` and `Sec-Fetch-Site`)
- Strict bare-origin parsing and boot-time validation
- Private-network address checks for proxy peers (`isPrivatePeer`)
- Proxy trust settings for AdonisJS's `trustProxy` (`parseProxyTrust`, `createTrustProxy`)

Origin Guard uses the `Origin` and `Sec-Fetch-Site` headers that browsers can send to reject
cross-site writes without issuing CSRF form tokens. It validates configured origins at boot and
checks requests in the server middleware stack, after CORS and before the Vite development server.

## Why use it

- **Tokenless CSRF protection.** Allows `GET`, `HEAD` and `OPTIONS`; rejects unsafe methods unless
  `Origin` matches your public or allowed origins exactly, or `Origin` is absent or empty and
  `Sec-Fetch-Site: same-origin` is present. Never trusts `Host` or `Origin: null`.
- **Fail-fast origin config.** `defineConfig` validates the public origin and allowlist when the
  application boots. The public origin and the allowlist require HTTPS in production.
- **Private peer address check.** `isPrivatePeer(address)` matches loopback and RFC 1918 / ULA private
  ranges (including IPv4-mapped IPv6). The host verifies proxy identity.
- **Zero hidden magic.** Throws `E_ORIGIN_GUARD_REJECTED` (403) so your exception handler can render
  JSON, Inertia or Edge responses however your app prefers.

## Install

Requires Node.js 24.11.1+, `@adonisjs/core ^7.0.0` and `@adonisjs/assembler` (dev dependency for
configure)
([0.10.0 release notes](https://github.com/Kevinjohn/oss-adonisjs-origin-guard/releases/tag/v0.10.0)):

```sh
pnpm add https://github.com/Kevinjohn/oss-adonisjs-origin-guard/releases/download/v0.10.0/kevinjohn-adonisjs-origin-guard-0.10.0.tgz
node ace configure @kevinjohn/adonisjs-origin-guard
```

`configure` writes `config/origin_guard.ts`, adds `ORIGIN_GUARD_PUBLIC_ORIGIN` and
`ORIGIN_GUARD_ALLOWED_ORIGINS` to `start/env.ts`, and adds blank placeholders to existing `.env` and
`.env.example` files only when neither file already assigns that key. It also
registers `@kevinjohn/adonisjs-origin-guard/origin_guard_middleware` at the end of the server
middleware stack in `start/kernel.ts`, after CORS, so a refused write carries CORS headers and the
browser can read the `403`. When the stack lists `@adonisjs/vite/vite_middleware`, the guard goes
just before it, so writes that Vite's `server.proxy` or plugin middleware would answer in
development are checked first. Keep that order if you edit the stack by hand. For an existing
installation, rerunning `configure` leaves a matching middleware import where it is; move it
manually if needed. The CORS origin list is separate: an origin listed only in `config/cors.ts` can
read but its writes are refused. Pass the same list to both with
`parseOrigins(env.get('ORIGIN_GUARD_ALLOWED_ORIGINS') ?? '')` in `config/cors.ts`. After configure,
set `ORIGIN_GUARD_PUBLIC_ORIGIN` to your app's public origin before running any process that boots
the app. Leave `ORIGIN_GUARD_ALLOWED_ORIGINS` unset or blank unless you need to accept additional
write origins.

## Parse origins

```ts
// config/origin_guard.ts (written by configure)
import env from '#start/env'
import { defineConfig } from '@kevinjohn/adonisjs-origin-guard'

export default defineConfig({
  publicOrigin: env.get('ORIGIN_GUARD_PUBLIC_ORIGIN'),
  allowedOrigins: env.get('ORIGIN_GUARD_ALLOWED_ORIGINS'),
  environment: env.get('NODE_ENV'),
})
```

Use the serialized public origin (`https://app.example`, with no trailing slash).
Pass additional origins as a comma-separated string or an array to `defineConfig`. Both settings
require HTTPS in production. Development and test accept HTTP additional origins and allow an HTTP
public origin on `localhost`, `127.0.0.1` or `[::1]`.

The standalone `parseOrigins` helper parses a comma-separated list of bare HTTP(S) origins and
returns serialized origins. Both list inputs normalize host case, default ports and an optional
trailing root slash. The parser rejects wildcards, credentials, paths beyond an optional root
slash, and query or fragment delimiters. Middleware also checks the loaded config: a config that
bypasses `defineConfig` must already export a serialized bare HTTP(S) `publicOrigin` and, when
present, an `allowedOrigins` array of serialized bare HTTP(S) origins, or middleware construction
throws `RuntimeException` naming the invalid key.

## Trust a proxy

Configure `trustProxy` using the host's verified reverse-proxy identities. Verify the immediate peer
against the deployment's proxy addresses and network access controls before trusting forwarded
headers. `isPrivatePeer` identifies address ranges only. On shared networks, unrelated workloads can
also have private addresses.

`parseProxyTrust` checks the value of your own environment variable and `createTrustProxy` turns the
result into the `trustProxy` callback:

```ts
// config/app.ts
import env from '#start/env'
import { defineConfig } from '@adonisjs/core/http'
import { createTrustProxy, parseProxyTrust } from '@kevinjohn/adonisjs-origin-guard'

export const http = defineConfig({
  trustProxy: createTrustProxy(parseProxyTrust(env.get('TRUST_PROXY', 'off'), 'TRUST_PROXY')),
})
```

Declare `TRUST_PROXY: Env.schema.string.optional()` in `start/env.ts`, so a blank value also falls back
to `off`.

| Setting                     | Trusted peers                                              |
| --------------------------- | ---------------------------------------------------------- |
| `off`                       | None                                                       |
| `loopback`                  | `127.0.0.0/8` and `::1`                                    |
| `private`                   | The loopback and private ranges `isPrivatePeer` recognises |
| `10.0.0.4, 2001:db8:1::/48` | Exactly the listed addresses and CIDR ranges               |

IPv4 and IPv4-mapped IPv6 count as the same address: `10.0.0.4` and `::ffff:10.0.0.4` match each other.
Any other IPv6 range never matches an IPv4 peer. Range names such as `uniquelocal`, dotted netmasks,
IPv6 zone identifiers, blank list entries, `/0` and IPv4-mapped prefixes below `/97` stop the
application at boot.

## Refuse cross-site writes

| Unsafe request headers                                      | Outcome                                   |
| ----------------------------------------------------------- | ----------------------------------------- |
| `Origin` matches `publicOrigin` or `allowedOrigins` exactly | Allowed                                   |
| No/empty `Origin` and `Sec-Fetch-Site: same-origin`         | Allowed                                   |
| No/empty `Origin` and any other/missing `Sec-Fetch-Site`    | Rejected (`E_ORIGIN_GUARD_REJECTED`, 403) |
| Any other `Origin` (including `null`)                       | Rejected (`E_ORIGIN_GUARD_REJECTED`, 403) |

If Origin Guard replaces Shield's token-based CSRF, disable Shield's CSRF check. Clients
without browser fetch metadata can send a trusted `Origin` header on unsafe requests.

To diagnose a rejected write, read the `warn` log line "Cross-site request rejected.": it records
the request's `origin` and `fetchSite`, each cut to 512 characters, with the request's `request_id`. The level is always `warn`:
your exception handler's `context()` and `getErrorLogLevel()` overrides do not apply to this line,
while `ignoreStatuses` and `ignoreCodes` still silence it. An `Origin` that is your own site under
another spelling, such as a `www` host or a different port, belongs in
`ORIGIN_GUARD_ALLOWED_ORIGINS`.

## Package API

Import `defineConfig`, `parseOrigins`, `resolvePublicOrigin`,
`isTrustedUnsafeOrigin`, `isPrivatePeer`, `parseProxyTrust` and `createTrustProxy` from the package
root. Import the rejection exception as
`OriginGuardRejectedException` or `E_ORIGIN_GUARD_REJECTED` from the package root, or through the
`errors` namespace:

```ts
import { errors } from '@kevinjohn/adonisjs-origin-guard'

if (error instanceof errors.E_ORIGIN_GUARD_REJECTED) {
  // render the application's own refusal
}
```

Without that branch your registered AdonisJS exception handler answers 403 with `Cache-Control: no-store` and
`{ errors: [{ code: 'E_ORIGIN_GUARD_REJECTED', message: 'Cross-site request rejected.' }] }`. When
`ctx.i18n` exists, the message is translated under `errors.E_ORIGIN_GUARD_REJECTED`.

## Where to go next

- [Searchable documentation](https://kevinjohn.github.io/oss-adonisjs-origin-guard/) and [documentation on GitHub](https://github.com/Kevinjohn/oss-adonisjs-origin-guard/blob/main/docs/README.md) cover installation, middleware setup, origin rules, proxy trust and the generated API reference.
- **User stories**: [user-stories/README.md](user-stories/README.md) — source-reviewed header
  checks, origin parsing rules and Mermaid diagrams.
- **Design & adoption**: [DECISIONS.md](DECISIONS.md) — header semantics, proxy assumptions and
  consumer migration notes.
- **Runnable examples**: used across all four apps in
  [Starter Examples](https://github.com/Kevinjohn/oss-adonisjs-starter-examples).
- **Project files**: [CHANGELOG.md](CHANGELOG.md), [CONTRIBUTING.md](.github/CONTRIBUTING.md),
  [SECURITY.md](.github/SECURITY.md).

## License

[MIT](LICENSE.md)
