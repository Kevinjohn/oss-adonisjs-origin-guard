# US-ORIGIN-04 — Verify reverse-proxy peers before trusting forwarded headers

As an application operator, I want AdonisJS to trust forwarded headers from verified reverse proxies so that the app can use the client address and protocol those proxies provide.

**Status:** Operator
**Access:** Operator who controls `config/app.ts` and the proxy placement.
**Entry:** Configure AdonisJS's `http.trustProxy` with the host's verified reverse-proxy identities. Host code can call `isPrivatePeer(address)` as an address-range check, or build the callback with `createTrustProxy(parseProxyTrust(value, variable?))`.
**Documentation:** [Trust a proxy](../README.md#trust-a-proxy).
**Source:** [private peer check](../src/private_peer.ts), [proxy trust setting](../src/proxy_trust.ts).
**Coverage:** [Private peer tests](../tests/private_peer.spec.ts), [proxy trust tests](../tests/proxy_trust.spec.ts).

## Acceptance criteria

| Input     | Control    | Required/default/conditions                    |
| --------- | ---------- | ---------------------------------------------- |
| `address` | Argument 1 | Required. The peer address AdonisJS passes in. |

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
    A["Operator configures trustProxy for verified proxy peers and restricts network access"] --> B["Request arrives with a socket peer and optional forwarded headers"]
    B --> C{"Host trustProxy accepts the immediate socket peer?"}
    C -->|Yes| D["AdonisJS may use forwarded host and protocol metadata when applicable"]
    C -->|No| E["AdonisJS uses request host and socket protocol"]
    B --> F["When client IP is requested, AdonisJS can walk X-Forwarded-For and stop at the first untrusted address"]
```

## Code flow

The host owns the proxy identity decision. This flow traces the optional package address-range check.

```mermaid
flowchart TD
    P["Host code requests a range check"] --> A["isPrivatePeer(address)"]
    A --> B["Extract dotted mapped IPv4 if matched; otherwise retain address"]
    B --> C{"isIP(peerAddress) is 0?"}
    C -->|Yes| D["return false"]
    C -->|No| E["privateAddressRanges.check(peerAddress, ipv4 or ipv6)"]
    E --> F["Return range membership to host"]
```

```mermaid
flowchart TD
    A["parseProxyTrust(value, variable)"] --> B{"off, loopback or private?"}
    B -->|Yes| C["return the named setting"]
    B -->|No| D["parseRanges checks every list entry"]
    D -->|Invalid entry| X["throw InvalidArgumentsException"]
    D -->|Valid| E["return the entries"]
    C --> F["createTrustProxy(setting)"]
    E --> F
    F --> G["Return a callback that checks IPv4 and IPv6 peers against their own ranges"]
```

**Code references:** [parseProxyTrust and createTrustProxy](../src/proxy_trust.ts), [isPrivatePeer](../src/private_peer.ts), [host proxy configuration](../README.md#trust-a-proxy).
