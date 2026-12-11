# User story catalogue

Describes the package entry points, host integration, boot checks and request decisions for five public actions at reviewed source revision `fdac38e504a5cf4c18ece328379157cf9fb109e9` (`main`, package v0.8.1). The previously reviewed revision `78b3bed` remains the baseline for unchanged request behavior.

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
