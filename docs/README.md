# Origin Guard for AdonisJS

Origin Guard validates configured bare origins and checks unsafe request headers in an AdonisJS 7
server middleware. This site documents installation, configuration, request decisions, proxy trust
boundaries and the generated public API.

## Start here

- [Getting started](guide/getting-started.md): install and configure the package.
- [Request rules](guide/request-rules.md): see which unsafe requests are accepted or refused.
- [Operations and trust boundaries](guide/operations.md): middleware order, proxy trust and error handling.
- [Allow another application origin](recipes/allow-another-origin.md): configure a trusted frontend on another hostname.
- [Configuration and errors](reference/index.md): configuration requirements and exception behavior.
- [API overview](reference/api-overview.md): public entry points and links to the TypeScript source.

## Project information

- [Package README](../README.md)
- [Integration decisions](../DECISIONS.md)
- [Security policy](../.github/SECURITY.md)
- [Changelog](../CHANGELOG.md)
