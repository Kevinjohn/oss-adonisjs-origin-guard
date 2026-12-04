# Origin Guard integration decisions

- The v0.5.0 setup targets fresh installations and implements
  [#83](https://github.com/Kevinjohn/oss-adonisjs-origin-guard/issues/83),
  [#84](https://github.com/Kevinjohn/oss-adonisjs-origin-guard/issues/84) and
  [#85](https://github.com/Kevinjohn/oss-adonisjs-origin-guard/issues/85).
  The middleware factories were retired. Keep the standalone origin parsing, request decision
  and proxy helpers available independently of middleware installation.
- The application supplies its public origin explicitly, with no inferred host or default trust.
  AdonisJS loads and validates the app-owned `config/origin_guard.ts` in every process that
  boots the application. Ace configure itself can run before those settings are populated.
  The middleware uses the core provider's Config binding and needs no package provider.

## Consumer adoption

Use these steps to upgrade a v0.4.0 installation to v0.5.0.

- Applications consuming the retired middleware factory in a local middleware wrapper should add
  `config/origin_guard.ts` with `defineConfig`. Pass the application's canonical `publicOrigin`,
  any additional `allowedOrigins` (as a comma-separated string or an array of origin strings), and
  `env.get('NODE_ENV')` from `#start/env`. Replace the local middleware import in `start/kernel.ts`
  with `() => import('@kevinjohn/adonisjs-origin-guard/origin_guard_middleware')` in the existing
  server-stack slot, remove the retired local factory wrapper, and keep a single registration.
- Applications that call only the standalone `resolvePublicOrigin` helper (such as the API,
  Hypermedia, Inertia React and Inertia Vue Starter Examples) can update the pin without running
  Ace configure or changing any middleware.

## Departures

1. VOC-3. The package keeps "guard" as the head noun of its coined names:
   `stubs/config/origin_guard.stub` and the `config/origin_guard.ts` file it writes (config key
   `origin_guard`). Renaming them would rename an installed configuration path and the package
   identity. Decided in [#107](https://github.com/Kevinjohn/oss-adonisjs-origin-guard/issues/107).
