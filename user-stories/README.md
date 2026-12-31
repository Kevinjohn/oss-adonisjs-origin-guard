# User story catalogue

Reviewed source: [`f8a77ae895ab9caef2c08d4662cd98a039dc47fb`](https://github.com/Kevinjohn/oss-adonisjs-origin-guard/commit/f8a77ae895ab9caef2c08d4662cd98a039dc47fb) (`main`, package v0.9.0). The previous reviewed source pin was [`cf1d291ba00c8575593e14881f5c88cbd20d2fc8`](https://github.com/Kevinjohn/oss-adonisjs-origin-guard/commit/cf1d291ba00c8575593e14881f5c88cbd20d2fc8) (v0.8.2). This refresh reconciles the proxy-trust helpers, their operator settings and the Node.js 24.11.1 floor while retaining the five existing stories. The middleware still checks the method exactly against `GET`, `HEAD` and `OPTIONS` before reading the origin headers.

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
