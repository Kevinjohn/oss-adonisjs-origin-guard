# Origin Guard for AdonisJS

[![checks](https://github.com/Kevinjohn/oss-adonisjs-origin-guard/actions/workflows/checks.yml/badge.svg?branch=main)](https://github.com/Kevinjohn/oss-adonisjs-origin-guard/actions/workflows/checks.yml)
[![Node.js 24+](https://img.shields.io/badge/node-%3E%3D24-339933)](package.json)
[![AdonisJS 7](https://img.shields.io/badge/AdonisJS-7-5a45ff)](https://adonisjs.com)

> Pre-release (`0.5.0`). Installed from GitHub releases; not published to npm.

Origin and proxy-peer security for AdonisJS 7 applications:

- Header-based cross-site write protection (`Origin` and `Sec-Fetch-Site`)
- Strict bare-origin parsing and boot-time validation
- Private-network proxy peer checks (`trustProxy`)

Origin Guard uses the `Origin` and `Sec-Fetch-Site` headers that browsers can send to reject
cross-site writes without issuing CSRF form tokens. It validates configured origins at boot and
checks requests at the front of the server middleware stack.

## Why use it

- **Tokenless CSRF protection.** Allows `GET`, `HEAD` and `OPTIONS`; rejects unsafe methods unless
  `Origin` matches your public or allowed origins exactly, or `Origin` is absent or empty and
  `Sec-Fetch-Site: same-origin` is present. Never trusts `Host` or `Origin: null`.
- **Fail-fast origin config.** `defineConfig` validates the public origin and allowlist when the
  application boots. The public origin requires HTTPS in production.
- **Safe `trustProxy` helper.** `isPrivatePeer(address)` matches loopback and RFC 1918 / ULA private
  ranges (including IPv4-mapped IPv6) for apps behind a reverse proxy.
- **Zero hidden magic.** Throws `E_ORIGIN_GUARD_REJECTED` (403) so your exception handler can render
  JSON, Inertia or Edge responses however your app prefers.

## Install

Requires Node.js 24+, `@adonisjs/core ^7.0.0` and `@adonisjs/assembler` (dev dependency for
configure)
([0.5.0 release notes](https://github.com/Kevinjohn/oss-adonisjs-origin-guard/releases/tag/v0.5.0)):

```sh
pnpm add https://github.com/Kevinjohn/oss-adonisjs-origin-guard/releases/download/v0.5.0/kevinjohn-adonisjs-origin-guard-0.5.0.tgz
node ace configure @kevinjohn/adonisjs-origin-guard
```

`configure` writes `config/origin_guard.ts`, adds `ORIGIN_GUARD_PUBLIC_ORIGIN` and
`ORIGIN_GUARD_ALLOWED_ORIGINS` to `start/env.ts` (and placeholders to `.env` / `.env.example`), and
registers `@kevinjohn/adonisjs-origin-guard/origin_guard_middleware` at the front of
`start/kernel.ts`. After configure, set `ORIGIN_GUARD_PUBLIC_ORIGIN` to your app's public origin
before running any process that boots the app. Leave `ORIGIN_GUARD_ALLOWED_ORIGINS` unset or blank
unless you need to accept additional write origins.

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

Use the serialized origin (for example, `https://app.example` with no trailing slash).
`resolvePublicOrigin` allows plain HTTP only for `localhost`, `127.0.0.1` or `[::1]` in development
or test. The allowlist accepts bare HTTP or HTTPS origins in every environment. Pass it as a
comma-separated string or an array to `defineConfig`. The standalone `parseOrigins` helper
parses a comma-separated list and returns serialized origins. Wildcards, credentials and parsed
components beyond the root path, such as a non-empty query or fragment, are rejected.

## Trust a proxy

```ts
// config/app.ts (optional: trust loopback / private reverse proxies)
import { defineConfig } from '@adonisjs/core/http'
import { isPrivatePeer } from '@kevinjohn/adonisjs-origin-guard'

export const http = defineConfig({ trustProxy: isPrivatePeer })
```

Use `isPrivatePeer` only when untrusted clients cannot reach your app directly from a private address.

## Refuse cross-site writes

| Unsafe request headers                                      | Outcome                                   |
| ----------------------------------------------------------- | ----------------------------------------- |
| `Origin` matches `publicOrigin` or `allowedOrigins` exactly | Allowed                                   |
| No/empty `Origin` and `Sec-Fetch-Site: same-origin`         | Allowed                                   |
| No/empty `Origin` and any other/missing `Sec-Fetch-Site`    | Rejected (`E_ORIGIN_GUARD_REJECTED`, 403) |
| Any other `Origin` (including `null`)                       | Rejected (`E_ORIGIN_GUARD_REJECTED`, 403) |

If Origin Guard replaces Shield's token-based CSRF, disable Shield's CSRF check. Clients
without browser fetch metadata can send a trusted `Origin` header on unsafe requests.

## Package API

Import `defineConfig`, `parseOrigins`, `resolvePublicOrigin`,
`isTrustedUnsafeOrigin` and `isPrivatePeer` from the package root. Import the rejection exception as
`OriginGuardRejectedException` or `E_ORIGIN_GUARD_REJECTED` from the package root.

## Where to go next

- **User stories**: [user-stories/README.md](user-stories/README.md) — source-reviewed header
  checks, origin parsing rules and Mermaid diagrams.
- **Design & adoption**: [DECISIONS.md](DECISIONS.md) — header semantics, proxy assumptions and
  consumer migration notes.
- **Runnable examples**: used across all four apps in
  [Starter Examples](https://github.com/Kevinjohn/oss-adonisjs-starter-examples).
- **Project files**: [CHANGELOG.md](CHANGELOG.md), [CONTRIBUTING.md](CONTRIBUTING.md),
  [SECURITY.md](SECURITY.md).

## License

[MIT](LICENSE.md)
