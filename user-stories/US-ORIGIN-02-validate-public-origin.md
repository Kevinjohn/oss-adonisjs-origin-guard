# US-ORIGIN-02 — Validate the public origin

As an application operator, I want to validate the public origin so that a malformed or insecure setting is rejected before use.

**Status:** Operator
**Access:** Host code calling the helper, or an operator setting the public origin read by `config/origin_guard.ts`.
**Entry:** `resolvePublicOrigin(value, environment, variable)`; `defineConfig` calls it during application boot. Hosts using only this helper can call it directly with no Origin Guard installation hook or middleware registration.
**Documentation:** [Parse origins](../README.md#parse-origins).
**Source:** [origins](../src/origins.ts).
**Coverage:** [Origin tests](../tests/origins.spec.ts).

## Acceptance criteria

| Input         | Control    | Required/default/conditions                                                                                                                                                      |
| ------------- | ---------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `value`       | Argument 1 | Required. Must have bare HTTP(S) syntax and exactly equal its own serialized origin, for example `https://app.example`: no credentials, trailing slash, path, query or fragment. |
| `environment` | Argument 2 | Required. The public type allows `production`, `development` or `test`. `defineConfig` validates that set before calling this helper.                                            |
| `variable`    | Argument 3 | Required. The setting's name, used only in error messages.                                                                                                                       |

- A valid value returns `{ origin, secure }`, where `secure` is true for HTTPS.
- HTTPS is required in production. Plain HTTP is accepted in development and test only on `localhost`, `127.0.0.1` or `[::1]`.
- The configure hook declares `ORIGIN_GUARD_PUBLIC_ORIGIN` in the app environment schema and the generated config reads it.
- A value that does not parse, is not HTTP(S), carries credentials or differs from its serialized origin throws `<variable> must be a bare HTTP(S) origin` as `InvalidArgumentsException`. When called by `defineConfig`, this stops application boot.
- `InvalidArgumentsException` for plain HTTP reports `<variable>: public production origins require HTTPS` in production. In development and test it throws `<variable> must use HTTPS outside loopback in development/test` unless the hostname is `localhost`, `127.0.0.1` or `[::1]`. The host corrects the setting and retries; the startup example requires a restart.

The comparison uses the complete input string. Host case, an explicit default port or a trailing slash that changes on serialisation fails the bare-origin check. A canonical non-default port remains part of the origin.

## User flow

```mermaid
flowchart TD
    A["Host supplies the public origin and environment"] --> B["Validate at application startup or call the helper directly"]
    B --> C{"Bare HTTP(S) origin in serialized form?"}
    C -->|No| D["Validation throws a bare-origin error; correct the setting"]
    C -->|Yes| E{"HTTPS, or HTTP in development/test on localhost, 127.0.0.1 or [::1]?"}
    E -->|No| F["Validation throws an HTTPS error; correct the setting"]
    E -->|Yes| G["Helper returns the origin and HTTPS flag to the caller"]
    D --> A
    F --> A
```

## Code flow

Scope: package validation; reading the setting and using `secure` are host-owned.

```mermaid
flowchart TD
    H["defineConfig(options) validates options and environment"] --> A["resolvePublicOrigin(value, environment, variable)"]
    J["Host calls resolvePublicOrigin directly"] --> A
    A --> B{"parseBareOrigin accepts the syntax before parsing the URL?"}
    B -->|No| D["throw variable must be a bare HTTP(S) origin"]
    B -->|Yes| C{"url.origin === value?"}
    C -->|No| D
    C -->|Yes| E{"protocol not https and (production or hostname not loopback)?"}
    E -->|Yes| F["throw production or development/test HTTPS error"]
    E -->|No| G["return { origin, secure }"]
    G --> K{"Caller?"}
    K -->|defineConfig| L["Retain origin and continue validating allowlist"]
    K -->|Direct host call| M["Return both fields to host"]
```

**Code references:** [defineConfig](../src/define_config.ts), [resolvePublicOrigin and parseBareOrigin](../src/origins.ts), [PublicOrigin](../src/types.ts).
