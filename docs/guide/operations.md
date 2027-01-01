# Operations and trust boundaries

## Proxy trust

Configure AdonisJS `trustProxy` using the host's verified reverse-proxy identities. Verify the
immediate peer against deployment proxy addresses and network access controls before trusting
forwarded headers. The exported `isPrivatePeer(address)` helper only classifies loopback and private
network address ranges: IPv4 `127.0.0.0/8`, `10.0.0.0/8`, `172.16.0.0/12`, `192.168.0.0/16`, IPv6
`::1` and `fc00::/7`, including IPv4-mapped IPv6. It returns false for non-IP strings. A private
address does not identify a proxy on a shared network; unrelated workloads may also use private
addresses.

Use the callback in the host's HTTP configuration only when that classification matches the
deployment's trust boundary:

```ts
import { defineConfig } from '@adonisjs/core/http'
import { isPrivatePeer } from '@kevinjohn/adonisjs-origin-guard'

export const http = defineConfig({ trustProxy: isPrivatePeer })
```

To let an operator choose the trusted peers, read a setting with `parseProxyTrust` and pass it to
`createTrustProxy`. The application owns the environment variable's name and its default:

```ts
import env from '#start/env'
import { defineConfig } from '@adonisjs/core/http'
import { createTrustProxy, parseProxyTrust } from '@kevinjohn/adonisjs-origin-guard'

export const http = defineConfig({
  trustProxy: createTrustProxy(parseProxyTrust(env.get('TRUST_PROXY', 'off'), 'TRUST_PROXY')),
})
```

Declare `TRUST_PROXY: Env.schema.string.optional()` in `start/env.ts`, so a blank value also falls
back to `off`. Undeclared, a blank `TRUST_PROXY=` line in `.env` stops the application at boot.

The setting is `off`, `loopback`, `private`, or a comma-separated list of literal IPv4 and IPv6
addresses, each with an optional decimal prefix without leading zeros. A list is the narrowest choice when the proxy has a
known address. Any other entry, including a range name, a dotted netmask, an IPv6 zone identifier, a
`/0` prefix or an IPv4-mapped prefix below `/97`, throws while the configuration loads. The error names the setting and the entry's
position, not its value. A listed link-local address matches on every network interface.

The application remains responsible for establishing which peer is the trusted proxy and for
restricting network access to it.

## Rejections and logs

`E_ORIGIN_GUARD_REJECTED` has status 403. Your registered AdonisJS exception handler answers
it with `Cache-Control: no-store` and `{ errors: [{ code, message }] }`. When `ctx.i18n` exists, the message
is translated under `errors.E_ORIGIN_GUARD_REJECTED`. An application exception handler can intercept the exception to render its
own JSON, Inertia or Edge response.

The exception reports a warning with the request's `origin` and `fetchSite` values truncated to 512
characters and the request logger's `request_id`. This report does not use exception-handler
`context()` or `getErrorLogLevel()` overrides; `ignoreStatuses` and `ignoreCodes` still apply.

`defineConfig` validates settings as the application loads `config/origin_guard.ts`. The middleware
also checks that loaded config contains a serialized public bare HTTP(S) origin and, when present,
an array of serialized bare HTTP(S) allowed origins. If config bypasses `defineConfig` and is invalid,
middleware construction raises `RuntimeException` naming the invalid key. The package does not
provide its own provider; AdonisJS supplies the Config binding.

See [integration decisions](../../DECISIONS.md) for the recorded setup assumptions and migration
notes.
