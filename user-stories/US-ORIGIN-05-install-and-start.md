# US-ORIGIN-05 — Install the origin-check middleware and validate settings before serving requests

As an application developer, I want Ace to install the origin-check middleware and the application to validate my trust settings during boot so that errors surface before the first write.

**Status:** Operator
**Access:** Developer who controls the host's installation and configuration.
**Entry:** Install the [v0.10.1 release](../README.md#install), then run `node ace configure @kevinjohn/adonisjs-origin-guard` from the app.
**Documentation:** [Installation and host settings](../docs/guide/getting-started.md).
**Source:** [Configure hook](../configure.ts), [config stub](../stubs/config/origin_guard.stub), [defineConfig](../src/define_config.ts), [middleware](../src/origin_guard_middleware.ts).
**Coverage:** [Scratch application and startup tests](../tests/configure.spec.ts) and [packed consumer checks](../bin/test_consumer.ts).

## Acceptance criteria

| Input                          | Control                 | Required/default/conditions                                                                                                                                                                         |
| ------------------------------ | ----------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ORIGIN_GUARD_PUBLIC_ORIGIN`   | App environment setting | Required. No default. Canonical origin; [US-ORIGIN-02](US-ORIGIN-02-validate-public-origin.md) describes the HTTPS policy.                                                                          |
| `ORIGIN_GUARD_ALLOWED_ORIGINS` | App environment setting | Optional. If omitted or empty, trusts no additional origins. [US-ORIGIN-03](US-ORIGIN-03-parse-trusted-origins.md) describes the list syntax. Every configured origin must use HTTPS in production. |
| `NODE_ENV`                     | App environment setting | Required by the generated config; `development`, `production` or `test`. It selects the HTTPS policy for the public origin and the write allowlist.                                                 |

- Installation requires Node 24.11.1+ and AdonisJS core 7. The Ace configure command uses the host’s assembler to create `config/origin_guard.ts`, add environment schema entries and register the lazy server middleware.
- Configure installs origin checking only. It does not change `http.trustProxy`; the host configures that separately, using the optional helpers in [US-ORIGIN-04](US-ORIGIN-04-trust-private-proxy.md).
- If the host assembler is missing, configure logs an installation instruction, exits with code 1 and performs no codemods. Other import failures propagate. Ace reports codemod failures with a nonzero exit, and earlier completed changes can remain. A kernel without a conventional literal `server.use([...])` stack can need a manual registration.
- A normal rerun preserves an existing config file, environment schema entries and existing environment assignments. The host command’s optional `--force` (`-f`) replaces existing `config/origin_guard.ts` with the stub. For each key, configure adds empty placeholders only to existing environment files and only if neither has an assignment for that key. The assembler appends a new middleware import to the literal server array, after existing server middleware such as CORS, and leaves a matching existing import in its current position. Configure then moves a new import to just before `@adonisjs/vite/vite_middleware` when the array lists it, so the Vite development server's proxy and plugin middleware cannot answer a write before the check.
- `defineConfig` also rejects a non-object options input, an unsupported `environment`, or `allowedOrigins` other than a string or an array of strings. It checks the input object and environment, then validates the public origin and allowlist. The application loads the config at boot, including for console processes that boot the app. An invalid configured origin causes `InvalidArgumentsException` before startup completes. Errors name the config key and withhold the rejected value. The operator corrects the setting and retries. A config that bypasses `defineConfig` and exports a public origin or allowlist not in serialized form makes middleware construction throw `RuntimeException` naming the key.
- With valid settings, a write with the public origin or a listed origin continues through the remaining server stack. A write with a foreign origin throws the middleware rejection exception. The host HTTP handler determines the response body. [US-ORIGIN-01](US-ORIGIN-01-refuse-cross-site-writes.md) describes the full request decision.

## User flow

```mermaid
flowchart TD
    A["Install the tarball and run Ace configure"] --> K{"Assembler available and configure succeeds?"}
    K -->|No| L["Correct the setup error and retry"]
    L --> A
    K -->|Yes| S["Set the public origin and write allowlist, using HTTPS in production"]
    S --> T["Start the web or console process"]
    T --> B{"Settings valid at boot?"}
    B -->|No| C["Read the configuration error"]
    C --> S
    B -->|Yes| D["Finish booting the web or console process"]
    D -->|Web request| E{"Request admitted by origin check?"}
    E -->|Yes| F["Request reaches remaining stack"]
    E -->|No| G["Write is refused; default response is 403"]
```

## Code flow

```mermaid
flowchart TD
    A["Ace runs configure(command)"] --> Q{"Import assembler code transformer"}
    Q -->|Missing assembler| Z["Log installation instruction; set exitCode 1 and return"]
    Q -->|Other failure| Y["Rethrow error"]
    Q -->|Success| C["makeUsingStub creates config or replaces it when forced"]
    C --> H["defineEnvValidations adds missing environment schema entries"]
    H --> J["EnvEditor checks existing assignments and defineEnvVariables adds missing placeholders"]
    J --> K["registerMiddleware appends a new import, placed before Vite when listed, or keeps the matching import"]
    C -.-> W["Ace reports codemod error. Earlier changes can remain"]
    H -.-> W
    J -.-> W
    K -.-> W
    K --> E["Host sets public origin and optional allowlist"]
    E --> I["AdonisJS loads config/origin_guard.ts during app.boot()"]
    I --> V["The config imports the host environment module"]
    V -->|Settings available| B["defineConfig checks options, environment, public origin and allowlist input shape"]
    V -->|Environment loading fails| X["App boot fails"]
    B -->|Throws| X
    B -->|Options valid| L["parseOriginEntries validates bare list entries and requires HTTPS in production"]
    L -->|Throws| X
    L -->|Returns| S["Config stores the validated settings"]
    S -->|Console| P["Console process starts"]
    S -->|Web| D["App loads the kernel preload and starts HTTP"]
    D --> M["Container resolves OriginGuardMiddleware with Config"]
    M --> R["OriginGuardMiddleware.handle applies US-ORIGIN-01"]
```

**Code references:** [Configure hook](../configure.ts), [config stub](../stubs/config/origin_guard.stub), [defineConfig](../src/define_config.ts), [host boot contract](../DECISIONS.md), [allowlist flow](US-ORIGIN-03-parse-trusted-origins.md#code-flow), [middleware constructor](../src/origin_guard_middleware.ts), [request flow](US-ORIGIN-01-refuse-cross-site-writes.md#code-flow).
