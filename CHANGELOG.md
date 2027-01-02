# Changelog

## 0.10.1 - 2027-01-02

### Changed

- Build and test with patched `minimatch` and `glob` releases. Applications never install them
  through this package, and its published code is unchanged.

## 0.10.0 - 2027-01-01

### Changed

- **Breaking:** `E_ORIGIN_GUARD_REJECTED` answers `{ errors: [{ code, message }] }` instead of
  `{ error }`, with `Cache-Control: no-store`. The message is translated under
  `errors.E_ORIGIN_GUARD_REJECTED` when `ctx.i18n` exists. Update clients that read `error`.

## 0.9.1 - 2026-12-31

### Changed

- Clarify proxy trust and origin validation. Test production origin checks at application startup.

## 0.9.0 - 2026-12-28

- Add `parseProxyTrust(value, variable?)` and `createTrustProxy(setting)` for AdonisJS's `trustProxy`
  option. A setting is `off`, `loopback`, `private` or a comma-separated list of literal IPv4 and
  IPv6 addresses with optional decimal prefixes. Range names, dotted netmasks, IPv6 zone
  identifiers, `/0` and IPv4-mapped prefixes below `/97` are refused. No dependency is added.

## 0.8.6 - 2026-12-27

- Move the guides and generated API reference to Astro Starlight. The documentation build checks
  local links, assets and heading anchors in the downloadable site. The published code
  is unchanged.

## 0.8.5 - 2026-12-26

- Extend the tests for forwarded requests at private proxy boundaries. The published code is unchanged.

## 0.8.4 - 2026-12-24

- Require Node.js 24.11.1 or later.
- State the exact Node.js floor in the contributor and API guides.

## 0.8.3 - 2026-12-17

- Align the origin checks documentation with the middleware's actual request handling.
- Update the user-story catalogue to reflect the current package behavior.
- Align local checks and development dependencies, pin the suite verifier, and verify packed build outputs and consumer compatibility when build configuration changes.
- Limit declaration output to package sources.

## 0.8.2 - 2026-12-11

- Publish the documentation site and generated API reference, including a guide for allowing a second
  application origin.
- Verify the packed package in consumer apps at the supported peer floor and with the latest supported peers.

## 0.8.1 - 2026-12-07

- Add an optional TypeScript peer and Japa assertions for the public config and middleware types.
- Align the TypeScript execution and build tool ranges with the suite.

## 0.8.0 - 2026-12-06

- `isTrustedUnsafeOrigin` trusts additional origins only from an array. Pass a comma-separated
  string through `defineConfig` or `parseOrigins` first.
- `isTrustedUnsafeOrigin` never trusts `Origin: null`, even when `publicOrigin` or
  `allowedOrigins` lists `'null'`.
- `OriginGuardMiddleware` throws `RuntimeException` when `config/origin_guard.ts` exports origins
  `defineConfig` would not produce: a public origin that is not serialized, or `allowedOrigins`
  that is not an array of serialized origins. Configs built with `defineConfig` are unaffected.
- Export the `errors` namespace: `import { errors } from '@kevinjohn/adonisjs-origin-guard'`, then
  recognise a rejection with `error instanceof errors.E_ORIGIN_GUARD_REJECTED`.
- Rejected writes log the request's `Origin` and `Sec-Fetch-Site` at `warn`, so a misconfigured
  origin (such as a `www` alias missing from `allowedOrigins`) can be told apart from an attack.
  The exception reports itself, so an app exception handler's `context()` and `getErrorLogLevel()`
  overrides no longer apply to this line; `ignoreStatuses` and `ignoreCodes` still do.
- `configure` appends the middleware after existing server middleware, so refused writes carry
  CORS headers and the browser can read the `403`. When the server stack lists
  `@adonisjs/vite/vite_middleware`, the guard goes just before it, because the Vite development
  server's `server.proxy` and plugin middleware can answer writes. Existing apps: move the Origin
  Guard line after `@adonisjs/cors/cors_middleware` and before `@adonisjs/vite/vite_middleware` in
  `start/kernel.ts` for readable refusals.

## 0.7.0 - 2026-12-02

- Refresh the user-story catalogue against the current implementation.

## 0.6.0 - 2026-11-30

- `defineConfig` requires HTTPS for each additional trusted write origin in production. Update
  HTTP entries before starting the application, including console commands that boot the app.
  Development and test allow HTTP additional origins.
- Origin parsing checks bare syntax before URL normalization. Use explicit HTTP(S) origins with
  no credentials, query, fragment or path beyond an optional root slash. The standalone list
  parser still normalizes host case, default ports and a trailing root slash. The public origin
  must already be serialized.
- Document how to use verified proxy identities and network access controls for `trustProxy`.
  `isPrivatePeer` checks address ranges.

## 0.5.0 - 2026-11-30

### Breaking changes

- Removed `createOriginGuard` and `createOriginCheck`. Use the package-root `defineConfig` in
  `config/origin_guard.ts` and register the server middleware from
  `@kevinjohn/adonisjs-origin-guard/origin_guard_middleware`.
- `defineConfig` takes a required `publicOrigin`, an optional `allowedOrigins` (comma-separated
  string or array of origin strings) and an explicit `environment` (`development`, `production` or
  `test`). The app supplies the public origin explicitly. The package never infers it from request
  headers or grants default trust to additional origins.
- Origin settings now validate eagerly whenever AdonisJS boots the application, including web
  and console processes. Previously, eager validation followed the host's HTTP kernel preload
  and could be scoped to web boot. Set valid values for Ace commands that boot the app, too.
- `OriginGuardMiddleware` now throws `RuntimeException` when `config/origin_guard.ts` is missing
  instead of returning `403`, and throws a typed `E_ORIGIN_GUARD_REJECTED` (`OriginGuardRejectedException`,
  status `403`) on rejected cross-site writes so applications (for example Inertia or Edge apps)
  can intercept it in their HTTP exception handler. Its default `handle()` method continues to
  respond with `403` and `{ "error": "Cross-site request rejected." }`.
- `GET`, `HEAD` and `OPTIONS` still pass through, and the standalone helpers (`parseOrigins`,
  `resolvePublicOrigin`, `isTrustedUnsafeOrigin`, `isPrivatePeer`) are unchanged.

### Changed

- `defineConfig` now guards against non-object `options` with `InvalidArgumentsException` and uses
  origin-guard wording (instead of CORS wording) in `config/origin_guard.ts` validation errors.
- Add `pnpm release` script, standard README badges and pre-release notice, and community health
  files (`SECURITY.md`, `CONTRIBUTING.md`, `CODE_OF_CONDUCT.md`, issue templates, PR template, and
  `FUNDING.yml`).

### Install and adopt

- To try the unreleased setup, run `pnpm build && pnpm pack` in this repository, then install the
  resulting tarball in the app with `pnpm add /absolute/path/to/archive.tgz`. For a fresh
  middleware setup, run `node ace configure @kevinjohn/adonisjs-origin-guard` with
  `@adonisjs/assembler` installed in the app. It creates `config/origin_guard.ts`, adds validation
  for `ORIGIN_GUARD_PUBLIC_ORIGIN` and `ORIGIN_GUARD_ALLOWED_ORIGINS` to `start/env.ts`, and
  prepends the middleware to the server stack. It adds blank placeholders to existing `.env` and
  `.env.example` files only for keys absent from both. Fill in the public origin and any additional
  write origins before booting the app. The scaffold passes `NODE_ENV` as `environment`.
- Existing applications on v0.4.0 that used the retired middleware factory can migrate manually by
  adding `config/origin_guard.ts` with `defineConfig({ publicOrigin, allowedOrigins, environment })`,
  replacing the local middleware import in `start/kernel.ts` with
  `() => import('@kevinjohn/adonisjs-origin-guard/origin_guard_middleware')`, and removing the old
  factory wrapper.
- Applications that use only the standalone `resolvePublicOrigin` helper (such as the API,
  Hypermedia, Inertia React and Inertia Vue Starter Examples) require no Origin Guard config, Ace
  configure step or middleware change.

See [Consumer adoption](./DECISIONS.md#consumer-adoption) for the integration details.

### Maintenance

- Require successful main CI for the release commit before packaging the GitHub release archive.

## 0.4.0 - 2026-11-24

- `parseOrigins` and `resolvePublicOrigin` now throw AdonisJS core's `InvalidArgumentsException`
  in place of a bare `Error` for invalid configuration.
- Add application examples to all public functions, including both middleware factory names.

## 0.3.3 - 2026-11-24

- Document how the public origin parser normalises entries, ignores blanks and reports invalid or wildcard origins.

## 0.3.2 - 2026-11-23

- Correction to 0.3.0, whose entry lists documentation only: 0.3.0 also added `createOriginCheck`,
  the same function as `createOriginGuard`, and the `@kevinjohn/adonisjs-origin-guard/types` entry
  for `OriginGuardConfig`, `PublicOrigin` and `UnsafeRequestHeaders`. Request behaviour, the 403
  body and the existing exports did not change.
- The `./types` entry now has a runtime module, so a side-effect import, a re-export or an inline
  type import kept at runtime resolves instead of failing with `ERR_PACKAGE_PATH_NOT_EXPORTED`.
- The package description calls the write check origin-check middleware instead of a guard.

## 0.3.1 - 2026-11-22

- Document the shipped `createOriginCheck` alias and the public `/types` entry, and use the alias
  in the middleware registration example.

## 0.3.0 - 2026-11-21

- Document and verify the package user stories and implementation flows.

## 0.2.1 - 2026-11-19

- Verify the packed release in a consumer before writing release outputs.
- Pass changed filenames literally to the formatter and reap timed-out check process groups.

## 0.2.0 - 2026-11-16

- Document eager HTTP startup validation, the required host environment setting, normalized origin
  parsing, direct guard configuration, proxy trust boundaries and the contributor runtime.
- Report invalid configured origins by entry position without echoing their values.
- Bound changed-check settlement after timeouts and interrupts, including failed signals and
  nonclosing output pipes.
- Reject test selections that execute only skipped or todo cases, and stop release packaging when
  a valid SHA-256 digest cannot be calculated.
- Check formatting for lockfile changes, avoid package builds for story-only edits, remove unused
  changed-check options and use the supported bundle source-map setting.
- Strengthen process-fixture readiness, cleanup, environment isolation, output collection and
  assertions against checks running after interruption.

## 0.1.0 - 2026-11-13

First release.

- `parseOrigins(list)` and `resolvePublicOrigin(value, environment, variable)`: bare HTTP(S) origin
  parsing, with HTTPS required in production and outside loopback.
- `createOriginGuard(config)`: a server middleware that refuses cross-site writes from `Origin` and
  `Sec-Fetch-Site` with 403 `Cross-site request rejected.`, and its evaluator
  `isTrustedUnsafeOrigin`.
- `isPrivatePeer(address)`: loopback and private-network check for `trustProxy`.
