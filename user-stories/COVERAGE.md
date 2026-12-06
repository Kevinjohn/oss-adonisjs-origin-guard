# Capability coverage

The five rows map observable package or host actions to their stories at reviewed source revision `78b3bed` (`main`). Existing means the story predates this refresh; New would mean newly documented, not newly implemented. The catalogue was first reconciled at `29bde16` (`v0.7.0`).

| Story                                                    | Action                                                                                                         | Access                                                                           | Status   | Catalogue |
| -------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------- | -------- | --------- |
| [US-ORIGIN-01](US-ORIGIN-01-refuse-cross-site-writes.md) | Refuse writes unless `Origin` is trusted, or `Origin` is absent or empty and `Sec-Fetch-Site` is `same-origin` | Host registers the server middleware or calls the helper with configured origins | Current  | Existing  |
| [US-ORIGIN-02](US-ORIGIN-02-validate-public-origin.md)   | Validate the served origin and report whether it is HTTPS                                                      | Host code, including at startup                                                  | Operator | Existing  |
| [US-ORIGIN-03](US-ORIGIN-03-parse-trusted-origins.md)    | Parse bare list entries and require HTTPS for the production write allowlist                                   | Host code, including at startup                                                  | Operator | Existing  |
| [US-ORIGIN-04](US-ORIGIN-04-trust-private-proxy.md)      | Verify proxy peers for forwarded headers, with an optional private-range check                                 | Host deployment controls and AdonisJS `trustProxy`                               | Operator | Existing  |
| [US-ORIGIN-05](US-ORIGIN-05-install-and-start.md)        | Install and configure the origin-check middleware before application startup                                   | Host application developer                                                       | Operator | Existing  |

Public exports mapped: `isTrustedUnsafeOrigin`, `OriginGuardConfig`, `UnsafeRequestHeaders`, `E_ORIGIN_GUARD_REJECTED` / `OriginGuardRejectedException` and the
`errors` namespace (US-ORIGIN-01), `resolvePublicOrigin` and `PublicOrigin` (US-ORIGIN-02), `parseOrigins`
(US-ORIGIN-03), `isPrivatePeer` (US-ORIGIN-04), `configure`, `stubsRoot`, `defineConfig`,
`OriginGuardOptions` and the default middleware class under `./origin_guard_middleware`
(US-ORIGIN-05). The root and `./types` expose the public types.
