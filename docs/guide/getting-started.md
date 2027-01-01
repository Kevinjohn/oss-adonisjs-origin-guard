# Getting started

Origin Guard checks unsafe requests using the browser's `Origin` and `Sec-Fetch-Site` headers. It
does not issue CSRF tokens. Use Node.js 24.11.1 or newer, AdonisJS core `^7.0.0`, and install the
pre-release package from the release archive described in the [package README](../../README.md#install).

## Install and configure

```sh
pnpm add https://github.com/Kevinjohn/oss-adonisjs-origin-guard/releases/download/v0.10.0/kevinjohn-adonisjs-origin-guard-0.10.0.tgz
node ace configure @kevinjohn/adonisjs-origin-guard
```

The configure command writes `config/origin_guard.ts`, declares the two environment settings in
`start/env.ts`, adds blank environment placeholders only when the files do not already assign those
keys, and registers the server middleware. Set `ORIGIN_GUARD_PUBLIC_ORIGIN` before starting an app
process. Leave `ORIGIN_GUARD_ALLOWED_ORIGINS` unset or blank unless another site must send writes.

The generated config calls `defineConfig`:

```ts
import env from '#start/env'
import { defineConfig } from '@kevinjohn/adonisjs-origin-guard'

export default defineConfig({
  publicOrigin: env.get('ORIGIN_GUARD_PUBLIC_ORIGIN'),
  allowedOrigins: env.get('ORIGIN_GUARD_ALLOWED_ORIGINS'),
  environment: env.get('NODE_ENV'),
})
```

`publicOrigin` must be a serialized bare origin such as `https://app.example` with no trailing
slash. `allowedOrigins` accepts a comma-separated string or an array. The config function parses and
normalizes allowed entries, but the public origin must already be canonical. In production both
settings require HTTPS. Development and test permit HTTP additional origins and permit an HTTP public
origin only on `localhost`, `127.0.0.1` or `[::1]`.

## Keep CORS and middleware aligned

The CORS allowlist and write-origin allowlist are separate settings. An origin listed only in CORS
may read a response, but Origin Guard still refuses its unsafe writes. To share the same configured
list, pass `parseOrigins(env.get('ORIGIN_GUARD_ALLOWED_ORIGINS') ?? '')` to CORS as well.

The middleware must run after CORS so rejected responses include CORS headers. If the stack contains
`@adonisjs/vite/vite_middleware`, place Origin Guard immediately before it so Vite's development
proxy or plugin middleware cannot answer an unsafe request first. The configure command inserts it
after existing middleware and moves a new registration before Vite when it can parse the server
stack. When rerunning configure on an installation where the guard is already registered, it leaves
that matching registration in place; check or move the entry manually if the order is wrong.

See [request rules](request-rules.md) and [operations](operations.md) before enabling the package in
production.
