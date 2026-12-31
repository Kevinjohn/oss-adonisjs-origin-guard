# US-ORIGIN-04 — Verify reverse-proxy peers before trusting forwarded headers

As an application operator, I want AdonisJS to trust forwarded headers from verified reverse proxies so that the app can use the client address and protocol those proxies provide.

**Status:** Operator
**Access:** Operator who controls `config/app.ts` and the proxy placement.
**Entry:** Configure AdonisJS's `http.trustProxy` with the host's verified reverse-proxy identities. Host code can call `isPrivatePeer(address)` as an address-range check, or build the callback with `createTrustProxy(parseProxyTrust(value, variable?))`.
**Documentation:** [Trust a proxy](../README.md#trust-a-proxy).
**Source:** [private peer check](../src/private_peer.ts), [proxy trust setting](../src/proxy_trust.ts).
**Coverage:** [Private peer tests](../tests/private_peer.spec.ts), [proxy trust tests](../tests/proxy_trust.spec.ts).

## Acceptance criteria

| Action               | Input      | Control                             | Required/default/conditions                                                                                      |
| -------------------- | ---------- | ----------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| Check a private peer | `address`  | `isPrivatePeer(address)`            | Required string. The peer address AdonisJS passes in.                                                            |
| Parse a setting      | `value`    | `parseProxyTrust(value, variable?)` | Required string. Named value or comma-separated address/range list.                                              |
| Name a setting       | `variable` | `parseProxyTrust` argument 2        | Optional string; defaults to `Proxy trust setting`, used in errors.                                              |
| Build the callback   | `setting`  | `createTrustProxy(setting)`         | Required `ProxyTrustSetting \| readonly string[]`; a direct list receives the same validation as parsed entries. |

- Returns true for `127.0.0.0/8`, `10.0.0.0/8`, `172.16.0.0/12`, `192.168.0.0/16`, `::1` and `fc00::/7`, including IPv4-mapped IPv6 such as `::ffff:10.0.0.1`.
- Returns false for every other address, and for anything that is not an IP address. A malformed address string returns false.
- AdonisJS checks the immediate socket peer when deciding whether to use forwarded host and protocol metadata (a TLS socket already determines HTTPS). Its client-IP lookup can walk the `X-Forwarded-For` address chain and stops at the first untrusted address. The address predicate is exercised in the package tests. AdonisJS owns forwarded-header processing.
- Match the immediate peer against the intended proxy addresses and use network access controls to keep untrusted clients out of the accepted path. On a shared network, unrelated workloads can have private addresses. The helper establishes range membership. The host verifies proxy identity.

`parseProxyTrust(value, variable?)` and `createTrustProxy(setting)`:

- `off`, `loopback` and `private` are kept as named settings. Any other value is a comma-separated list of literal IPv4 or IPv6 addresses, each with an optional decimal prefix without leading zeros; surrounding spaces are ignored.
- A blank entry, range name, dotted netmask, IPv6 zone identifier, `/0`, IPv4-mapped prefix below `/97` or out-of-range prefix throws `InvalidArgumentsException` naming `variable` and the entry's position. `createTrustProxy` applies the same rules to a list passed directly.
- The callback trusts no peer for `off`, `127.0.0.0/8` and `::1` for `loopback`, the `isPrivatePeer` ranges for `private`, and exactly the listed ranges for a list. IPv4 and IPv4-mapped IPv6 count as the same address in entries and peers; any other IPv6 range never matches an IPv4 peer. A zone identifier on a peer is ignored, as `isPrivatePeer` does. A peer that is not an IP address is not trusted.
- The host owns the environment variable's name and the default for an unset one, and declares it as an optional string so a blank value also takes the default.

## User flow

```mermaid
flowchart TD
    A["Operator sets trustProxy to a named setting or peer list"] --> B{"Does the setting parse?"}
    B -->|No| X["Startup reports the setting and invalid entry position; correct it and restart"]
    X --> A
    B -->|Yes| C["AdonisJS checks the immediate socket peer against the callback"]
    C -->|Trusted| D["AdonisJS may use forwarded host and protocol metadata when applicable"]
    C -->|Untrusted| E["AdonisJS uses request host and socket protocol"]
    C --> F["When client IP is requested, AdonisJS can walk X-Forwarded-For and stop at the first untrusted address"]
```

## Code flow

The host owns the proxy identity decision and assigns the returned callback to AdonisJS's `http.trustProxy`. These flows trace the package setting parser and range checker.

```mermaid
flowchart TD
    P["Host config sets http.trustProxy"] --> S["parseProxyTrust(value, variable?)"]
    H2["Host passes a named setting or list directly"] --> C["createTrustProxy(setting)"]
    S --> T{"off, loopback or private?"}
    T -->|Yes| V["Return named setting"]
    T -->|No| R["Validate every list entry and return parsed list"]
    V --> C
    R --> C
    C --> OFF{"Setting is off?"}
    OFF -->|Yes| OF["Return callback that always refuses"]
    OFF -->|No| PR{"Setting is private?"}
    PR -->|Yes| IP["Return isPrivatePeer callback"]
    PR -->|No| BL["Build separate IPv4 and IPv6 BlockLists for loopback or supplied ranges"]
    BL --> CB["Return callback for AdonisJS to call with socket peer"]
    CB --> FAM["Resolve peer address family and check only its matching BlockList"]
    FAM --> OUT["Return membership result to AdonisJS"]
    H["Host calls isPrivatePeer(address) directly"] --> A["isPrivatePeer maps dotted IPv4-mapped addresses and checks IP family"]
    A --> I["Return private-range membership to host"]
    R -->|Invalid entry| X["throw InvalidArgumentsException naming setting and position"]
    C -->|Invalid direct list| X
```

**Code references:** [parseProxyTrust and createTrustProxy](../src/proxy_trust.ts), [isPrivatePeer](../src/private_peer.ts), [host proxy configuration](../README.md#trust-a-proxy).
