# Reference

See the [reviewed source revision](README.md) for the catalogue baseline.

## Actors and boundaries

- **Application developer**: runs the Ace configure hook and owns the origin settings in the generated config.
- **Operator**: sets the public URL and trusted-origin settings the host passes to US-ORIGIN-02/03, and supplies verified proxy identities and network access controls for US-ORIGIN-04.
- **Browser client**: can send `Origin` and `Sec-Fetch-Site`. With configuration present, the middleware reads those headers on requests other than `GET`, `HEAD` and `OPTIONS`.

## Shared source map

- Public exports: [`index.ts`](../index.ts).
- Origin-check middleware and decision function: [middleware](../src/origin_guard_middleware.ts), [origin decision](../src/origin_check.ts), [rejection exception](../src/errors.ts).
- Shared bare syntax checks and list normalization: [`src/origins.ts`](../src/origins.ts).
- Optional address-range check for the host proxy policy: [`src/private_peer.ts`](../src/private_peer.ts).
- Proxy trust setting and callback: [`src/proxy_trust.ts`](../src/proxy_trust.ts).
- Production HTTPS policy for configured write origins: [defineConfig](../src/define_config.ts).
- Contracts and host wiring examples: [README](../README.md), [request rules](../docs/guide/request-rules.md), [operations](../docs/guide/operations.md) and the [API overview](../docs/reference/api-overview.md). See also the [integration decisions](../DECISIONS.md) for installation and consumer adoption.
- Test evidence: [`tests/origin_check.spec.ts`](../tests/origin_check.spec.ts), [`tests/origins.spec.ts`](../tests/origins.spec.ts), [`tests/private_peer.spec.ts`](../tests/private_peer.spec.ts), [`tests/proxy_trust.spec.ts`](../tests/proxy_trust.spec.ts), [startup and real HTTP fixture](../tests/configure.spec.ts).

## Availability

`Current` describes callable package source. The middleware requires host registration, and the request decision helper can also be called directly. `Operator` marks setup the host runs at startup or in its HTTP config rather than a per-request action.

## Availability definitions

- **Current:** callable under the stated configuration; not a test result.
- **Hidden:** implementation remains but its ordinary entry or trigger is unavailable.
- **Removed:** historical capability has no current product entry.
- **Demo:** available only in a named demo context.
- **Operator:** installation, configuration or hosting outside ordinary application requests.
- **Planned:** agreed target without an ordinary implemented journey.

See the [portable template](TEMPLATE.md) for writing and diagram maintenance rules.
