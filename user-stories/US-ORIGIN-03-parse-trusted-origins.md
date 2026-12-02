# US-ORIGIN-03 — Parse the trusted origin list

As an application operator, I want trusted origin entries validated and normalised so that host configuration can use explicit origins rather than a wildcard.

**Status:** Operator
**Access:** Host code calling `parseOrigins`, or an operator setting `ORIGIN_GUARD_ALLOWED_ORIGINS` for `config/origin_guard.ts`.
**Entry:** `parseOrigins(list)` is the standalone entry point. `defineConfig` uses the same entry validation when the application boots.
**Documentation:** [Parse origins](../README.md#parse-origins).
**Source:** [origins](../src/origins.ts).
**Coverage:** [Origin tests](../tests/origins.spec.ts).

## Acceptance criteria

| Input            | Control               | Required/default/conditions                                                                                                                                                                  |
| ---------------- | --------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `list`           | Argument 1            | Required string. Comma-separated; entries are trimmed and blank entries skipped. An empty string returns `[]`.                                                                               |
| `allowedOrigins` | `defineConfig` option | Optional comma-separated string or array of origin strings. A string is split on commas. In an array each element is one entry. Omission and blank entries contribute no additional origins. |

- `defineConfig` requires a string or an array containing only strings. It rejects an invalid shape before parsing any entry. Its errors for invalid shape, wildcards and invalid entries name `config/origin_guard.ts allowedOrigins`.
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
    A["Host supplies a trusted origin list"] --> B["Parse it directly or validate the write allowlist at startup"]
    B --> C{"Next nonblank entry?"}
    C -->|No| E["Caller receives the serialized origins"]
    C -->|Yes| D{"Wildcard or invalid bare origin?"}
    D -->|Yes| X["Parsing throws an error; correct the input"]
    D -->|No| F{"Production write allowlist with an HTTP origin?"}
    F -->|Yes| X
    F -->|No| C
    X --> A
```

## Code flow

Scope covers package parsing and the write allowlist transport policy. The host can reuse the standalone parser in its CORS configuration.

```mermaid
flowchart TD
    A["parseOrigins(list)"] --> X["Split string and supply CORS diagnostics"]
    Y["defineConfig validates options, environment and public origin, then checks the allowlist shape"] -->|Valid| Z["Split a string or use the array; supply config diagnostics and transport policy"]
    Y -->|Invalid configuration| R["Throw InvalidArgumentsException before list parsing"]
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
