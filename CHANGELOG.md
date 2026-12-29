# @iivanpopov/guidance

## 0.5.0

### Minor Changes

- [#8](https://github.com/iivanpopov/guidance/pull/8) [`a1fe33b`](https://github.com/iivanpopov/guidance/commit/a1fe33b4ce0646322934d01b81ed3f2b0b379bd9) Thanks [@iivanpopov](https://github.com/iivanpopov)! - Remove `argAdapter` and the `arg` dev dependency.
  
  Add custom dictionary support via `embedDocuments: { dictionary }` (directory path or `DictionaryInput` with `Int8Array` and `Float32Array`), and export `DictionaryInput`. Validate dictionary word ordering and binary table byte lengths during `buildGuides()`.
  
  Fix setext heading parsing, inline HTML slug stripping, spaced `{ #id }` anchors, and NUL sanitization in Markdown includes. Check `scales` byte length in `decodeTable()`.
  
  Reorganize `src/` into `catalog/`, `markdown/`, `rag/`, and `cli/` subfolders, share CLI adapter helpers, merge `runGuidance` with the native runner, and remove unused upstream remnants (`STATIC_EMBEDDING_DIMS`, `meta["web-feature-ids"]`, dead `cac` branch, redundant base64 round-trip).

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
