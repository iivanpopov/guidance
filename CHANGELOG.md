# @iivanpopov/guidance

## 0.4.0

### Minor Changes

- [#6](https://github.com/iivanpopov/guidance/pull/6) [`f9f7feb`](https://github.com/iivanpopov/guidance/commit/f9f7feb150df958b3bb7c4d56307dde16c3035dd) Thanks [@iivanpopov](https://github.com/iivanpopov)! - Relax guide ID and category validation so Guidance does not enforce lowercase kebab-case naming. Any non-empty name without whitespace, commas, `#`, quotes, path separators, or leading/double dots is accepted.

## 0.3.0

### Minor Changes

- [#4](https://github.com/iivanpopov/guidance/pull/4) [`2b212be`](https://github.com/iivanpopov/guidance/commit/2b212be99504295f1d68363998369e765f70adaf) Thanks [@iivanpopov](https://github.com/iivanpopov)! - Ship the `guidance-authoring` skill and document how to write and verify guides for readers and coding agents.

  Expand Markdown includes and per-build macros before indexing guides. Strip author comments while preserving literal examples.

## 0.2.0

### Minor Changes

- [#2](https://github.com/iivanpopov/guidance/pull/2) [`6c05cbd`](https://github.com/iivanpopov/guidance/commit/6c05cbda0acd345c7bc1ee567f0e4a46b23ec6c1) Thanks [@iivanpopov](https://github.com/iivanpopov)! - Add `cacAdapter`, `cittyAdapter`, `cleyeAdapter`, and `yargsAdapter` so guides can mount into existing host CLIs without adding runtime dependencies.
