# US-ORIGIN-03 — Parse the trusted origin list

As an application operator, I want a comma-separated list of trusted origins validated and normalised when the application starts so that CORS and the origin check trust exactly the origins I meant, never a wildcard.

**Status:** Operator.
**Access:** Operator who sets `ORIGIN_GUARD_ALLOWED_ORIGINS`; the application reads the setting in `config/origin_guard.ts`.
**Entry:** `parseOrigins(list)` is the standalone entry point. `defineConfig` uses the same entry validation when the application boots.
**Documentation:** [Parse origins](../README.md#parse-origins).
**Source:** [origins](../src/origins.ts).
**Coverage:** [Origin tests](../tests/origins.spec.ts).

## Acceptance criteria

| Input            | Control               | Required/default/conditions                                                                                              |
| ---------------- | --------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| `list`           | Argument 1            | Required string. Comma-separated; entries are trimmed and blank entries skipped. An empty string returns `[]`.           |
| `allowedOrigins` | `defineConfig` option | Optional comma-separated string or array of origin strings. Omission and blank entries contribute no additional origins. |

- Config errors for wildcards and invalid entries name `config/origin_guard.ts allowedOrigins`.
- Each entry is returned in the serialized form a browser sends in `Origin` (for example a trailing `/` is dropped and the host is lower-cased).
- `*` throws `InvalidArgumentsException` with `CORS requires explicit origins when credentials are enabled`.
- Each entry must have a literal HTTP(S) scheme followed by an authority and an optional root slash. The parser rejects user information, backslashes, internal whitespace or control characters, other paths, query and fragment delimiters, and malformed URLs. Standalone parsing throws `InvalidArgumentsException` with `Invalid CORS origin at position <n>: expected a bare HTTP(S) origin`. The rejected value is omitted from diagnostics.
- The parser validates the bare syntax before WHATWG URL parsing. The returned `URL.origin` normalizes host case, default ports and a trailing root slash.
- `defineConfig` requires HTTPS for every additional origin in production. The error names the setting and one-based entry position. Development and test accept HTTP additional origins.
- The standalone list parser accepts HTTP and HTTPS and has no environment argument.

The returned array preserves entry order and duplicates. Parsing stops at the first invalid non-blank entry. Its one-based position counts blank fields in the original comma-separated input. The wildcard has its own diagnostic without a position.

## User flow

```mermaid
flowchart TD
    A["Operator sets the trusted origin list"] --> B["Application starts and parses it"]
    B --> C{"Any entry is a wildcard or not a bare HTTP(S) origin?"}
    C -->|Yes| D["Boot stops with a parsing error; correct the setting"]
    D --> A
    C -->|No| F{"Production write allowlist with an HTTP origin?"}
    F -->|Yes| X["Boot stops with an HTTPS error for that entry"]
    X --> A
    F -->|No| E["Application receives the parsed origins"]
```

## Code flow

Scope covers package parsing and the write allowlist transport policy. The host can reuse the standalone parser in its CORS configuration.

```mermaid
flowchart TD
    A["parseOrigins(list)"] --> X["Split string and supply CORS diagnostics"]
    Y["defineConfig validates and splits the string or accepts the array"] --> Z["Supply config diagnostics and transport policy"]
    X --> P["parseOriginEntries"]
    Z --> P
    P --> B["Trim entries, retain original positions and remove blanks"]
    B --> I{"Next remaining entry?"}
    I -->|No| J["Return array of origins"]
    I -->|Yes| C{"origin === '*'?"}
    C -->|Yes| D["Throw wildcard diagnostic for the caller"]
    C -->|No| F{"parseBareOrigin accepts bare syntax and then parses the URL?"}
    F -->|No| G["Throw invalid-origin diagnostic for the caller with original position"]
    F -->|Yes| K{"Transport validator supplied by defineConfig?"}
    K -->|No| H["Collect parsed.origin"]
    K -->|Yes| T{"Production and parsed protocol is HTTP?"}
    T -->|Yes| L["Throw HTTPS diagnostic with original position"]
    T -->|No| H
    H --> I
```

**Code references:** [defineConfig](../src/define_config.ts), [parseOrigins and parseOriginEntries](../src/origins.ts).
