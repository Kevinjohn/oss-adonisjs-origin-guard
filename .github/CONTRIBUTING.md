# Contributing

## Before you start

- For a bug, open an issue with a reproduction first, unless the fix is a one-line change.
- For a new feature or a behaviour change, open an issue to agree on the shape before writing code.
  This package keeps a small public surface on purpose.
- Report security problems privately, as described in [SECURITY.md](SECURITY.md). Do not open a
  public issue.

## Local setup

You need Node.js 24 (24.11.1 or later) and pnpm. The repository pins Node 24 in `.nvmrc`.

```sh
nvm use
pnpm install
pnpm quick:test
```

## Checks

Run the repository scripts, not the bare tools. They carry the flags used by CI.

| Script                    | What it does                                                                                                               |
| ------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| `pnpm format:check`       | Checks formatting on tracked files                                                                                         |
| `pnpm lint`               | Runs ESLint with the AdonisJS config (`--max-warnings 0`)                                                                  |
| `pnpm typecheck`          | Runs TypeScript without emitting                                                                                           |
| `pnpm quick:test`         | Runs the Japa test suite                                                                                                   |
| `pnpm test`               | Runs `pnpm quick:test` with 100% coverage thresholds                                                                       |
| `pnpm check`              | Checks formatting, types, lint and Japa coverage                                                                           |
| `pnpm build`              | Compiles to `build/` and copies stubs                                                                                      |
| `pnpm test:built-exports` | After `pnpm build`, checks every built entry point and the packed file list                                                |
| `pnpm test:consumer`      | Packs the package and runs it in consumer applications at the peer floor and latest peers (`--profile=floor\|latest\|all`) |
| `pnpm release`            | Builds, packs, and runs `pnpm test:consumer` on the release archive locally                                                |

`pnpm test:consumer` installs with strict peer checks and its latest profile uses the newest
peers the ranges accept. An upstream release with an unmet peer therefore fails it, and CI, even
on a pull request that changes nothing related. That is deliberate: the failure is what a new
application would hit. Fix compatibility in code or tests; never raise a peer floor for it.

## Documentation

Run `pnpm install --frozen-lockfile` from the repository root before using the documentation
scripts.

| Script              | What it does                                                                                                                  |
| ------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| `pnpm docs:check`   | Checks local links, heading anchors and marked source examples in Markdown. It runs from a fresh checkout after installation. |
| `pnpm docs:api`     | Generates the public API reference with TypeDoc.                                                                              |
| `pnpm docs:dev`     | Generates the API reference and starts the Astro development server.                                                          |
| `pnpm docs:build`   | Generates the API reference and builds the static site.                                                                       |
| `pnpm docs:preview` | Serves the built site locally with search enabled.                                                                            |

`pnpm check:changed` selects `pnpm docs:check` and `pnpm docs:build` when Markdown, site or
TypeDoc inputs change. With `--static`, it still checks the Markdown and skips the site build.

The docs workflow uploads the built site on pull requests and deploys successful builds from `main`
to GitHub Pages. Before the first deployment, set **Settings → Pages → Source** to **GitHub Actions**.
The workflow also supports a manual deployment from `main`.
