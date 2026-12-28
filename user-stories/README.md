# User story catalogue

Reviewed source: [`cf1d291ba00c8575593e14881f5c88cbd20d2fc8`](https://github.com/Kevinjohn/oss-adonisjs-origin-guard/commit/cf1d291ba00c8575593e14881f5c88cbd20d2fc8) (`main`, package v0.8.2). All five stories carry forward from [`fdac38e5`](https://github.com/Kevinjohn/oss-adonisjs-origin-guard/commit/fdac38e504a5cf4c18ece328379157cf9fb109e9) (v0.8.1). `parseProxyTrust` and `createTrustProxy` were added to [US-ORIGIN-04](US-ORIGIN-04-trust-private-proxy.md) after that review. The [middleware](US-ORIGIN-01-refuse-cross-site-writes.md) still checks the method exactly against `GET`, `HEAD` and `OPTIONS` before reading the origin headers.

## Index

| Story                                                    | Action                                                            | Status   |
| -------------------------------------------------------- | ----------------------------------------------------------------- | -------- |
| [US-ORIGIN-01](US-ORIGIN-01-refuse-cross-site-writes.md) | Refuse cross-site writes                                          | Current  |
| [US-ORIGIN-02](US-ORIGIN-02-validate-public-origin.md)   | Validate the public origin                                        | Operator |
| [US-ORIGIN-03](US-ORIGIN-03-parse-trusted-origins.md)    | Parse the trusted origin list                                     | Operator |
| [US-ORIGIN-04](US-ORIGIN-04-trust-private-proxy.md)      | Verify reverse-proxy peers before trusting forwarded headers      | Operator |
| [US-ORIGIN-05](US-ORIGIN-05-install-and-start.md)        | Install the origin-check middleware and validate settings at boot | Operator |

## Files

- [Template and maintenance rules](TEMPLATE.md)
- [Roles, interfaces and source map](REFERENCE.md)
- [Capability coverage](COVERAGE.md)
- [Decision gaps](GAPS.md)
