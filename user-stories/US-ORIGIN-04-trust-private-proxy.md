# US-ORIGIN-04 — Verify reverse-proxy peers before trusting forwarded headers

As an application operator, I want AdonisJS to trust forwarded headers from verified reverse proxies so that the app can use the client address and protocol those proxies provide.

**Status:** Operator
**Access:** Operator who controls `config/app.ts` and the proxy placement.
**Entry:** Configure AdonisJS's `http.trustProxy` with the host's verified reverse-proxy identities. Host code can call `isPrivatePeer(address)` as an address-range check.
**Documentation:** [Trust a proxy](../README.md#trust-a-proxy).
**Source:** [private peer check](../src/private_peer.ts).
**Coverage:** [Private peer tests](../tests/private_peer.spec.ts).

## Acceptance criteria

| Input     | Control    | Required/default/conditions                    |
| --------- | ---------- | ---------------------------------------------- |
| `address` | Argument 1 | Required. The peer address AdonisJS passes in. |

- Returns true for `127.0.0.0/8`, `10.0.0.0/8`, `172.16.0.0/12`, `192.168.0.0/16`, `::1` and `fc00::/7`, including IPv4-mapped IPv6 such as `::ffff:10.0.0.1`.
- Returns false for every other address, and for anything that is not an IP address. A malformed address string returns false.
- AdonisJS checks the immediate socket peer when deciding whether to use forwarded host and protocol metadata (a TLS socket already determines HTTPS). Its client-IP lookup can walk the `X-Forwarded-For` address chain and stops at the first untrusted address. The address predicate is exercised in the package tests. AdonisJS owns forwarded-header processing.
- Match the immediate peer against the intended proxy addresses and use network access controls to keep untrusted clients out of the accepted path. On a shared network, unrelated workloads can have private addresses. The helper establishes range membership. The host verifies proxy identity.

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

**Code references:** [isPrivatePeer](../src/private_peer.ts), [host proxy configuration](../README.md#trust-a-proxy).
