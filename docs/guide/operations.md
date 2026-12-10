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

The application remains responsible for establishing which peer is the trusted proxy and for
restricting network access to it.

## Rejections and logs

`E_ORIGIN_GUARD_REJECTED` has status 403. Its default exception handler sends a JSON body containing
the exception message. An application exception handler can intercept the exception to render its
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
