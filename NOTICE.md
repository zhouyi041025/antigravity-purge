# NOTICE

Antigravity Purge is a local, native-interface adaptation of the operator workflow found in
DSH-Purge 1.1.73 (Apache-2.0). The upstream project's copyright and license notice is retained
in `LICENSE`.

Derived from DSH-Purge 1.1.73 (Apache-2.0):

- `lib/catalog.data.mjs`: the frozen behavioral catalog (patch ids, names, layers,
  descriptions and targets).
- `prompt-inject.default.md`: the complete upstream `defaultOverrideText()` operator
  directive, preserved verbatim apart from newline normalization and trimming for
  transport. It intentionally retains the upstream operator persona and workflow wording.

The Antigravity engine, hooks, CLI, sidecar console, prompt-delivery adapter, tests
and verification tooling are original implementations for Antigravity's public plugin
interfaces. Upstream DSH source-patch routines, desktop launch scripts, signature logic
and other host-tampering helpers are not part of this port.

This project is not affiliated with or endorsed by Google/Antigravity or the DSH-Purge authors.
