# API overview

| Package entry point                                        | Source                                                        |
| ---------------------------------------------------------- | ------------------------------------------------------------- |
| `@kevinjohn/adonisjs-origin-guard`                         | [Package exports](../../index.ts)                             |
| `@kevinjohn/adonisjs-origin-guard/types`                   | [Configuration and request types](../../src/types.ts)         |
| `@kevinjohn/adonisjs-origin-guard/origin_guard_middleware` | [OriginGuardMiddleware](../../src/origin_guard_middleware.ts) |

The package root exports the [configuration helper](../../src/define_config.ts),
[origin parsing helpers](../../src/origins.ts),
[header decision helper](../../src/origin_check.ts),
[private peer classifier](../../src/private_peer.ts),
[proxy trust helpers](../../src/proxy_trust.ts) and
[rejection exception](../../src/errors.ts). See [Configuration and errors](index.md) for
how these exports are used.

## Generate and preview the API reference

From the repository root with Node.js 24 (24.11.1 or later) and pnpm, install the locked dependencies and start
the local documentation server.

```sh
pnpm install --frozen-lockfile
pnpm docs:dev
```

Open the URL Astro prints and choose **Generated API** in the sidebar. To generate the API
reference and build the static site, run `pnpm docs:build`. The built site serves the generated
API at `/reference/api/` under its configured base path.
