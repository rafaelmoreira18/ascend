# 8. npm workspaces, no build orchestrator

Status: accepted

## Context

The repository holds five packages: the API, the web, the shared domain rules, the generated contracts
and the infrastructure. They must share one lockfile and one TypeScript baseline, and the two shared
packages must be importable by name. Monorepo tools such as Turborepo or Nx add a task graph, caching
and affected-project detection on top of that. Their value grows with the number of packages and the
length of the builds; here a full typecheck, lint and unit-test pass takes a couple of minutes.

## Decision

Use npm workspaces and nothing else. Root scripts fan out with `npm run <script> --workspaces
--if-present` (`npm run check`) or target one package with `-w`. Packages reference each other by name
through the workspace link; `@ascend/domain` builds to CommonJS and ES modules with `tsc`, and the web
reads its TypeScript source directly through an export condition. Heavy commands are serialized on a
development machine by `scripts/heavy.mjs`, a small lock script, instead of by a tool.

## Consequences

- One tool to know, already installed with Node. No cache to invalidate, no pipeline file to keep in
  step with the scripts, no extra daemon.
- CI and the Docker build are ordinary `npm ci` and `npm run` calls. The image installs only the API's
  workspaces, and the build context is an allowlist, so web-only changes do not rebuild it.
- No task caching and no "only what changed": CI runs everything every time, in parallel jobs. Fine at
  this size.
- Build order between packages is written by hand (the API's scripts build the domain package first).
  With two shared packages that is one line; it would not scale to twenty.

## Alternatives considered

- **Turborepo or Nx.** Worth it when builds are slow or packages are many; here it is another moving
  part whose cache we would have to trust.
- **pnpm workspaces.** Stricter and faster installs; a second package manager to install everywhere
  for a difference that does not matter at this size.
- **Separate repositories.** Clean boundaries, but contracts and domain rules would need publishing and
  versioning for a team of one.
