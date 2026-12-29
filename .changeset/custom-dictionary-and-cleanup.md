---
"@iivanpopov/guidance": minor
---

Remove `argAdapter` and the `arg` dev dependency.

Add custom dictionary support via `embedDocuments: { dictionary }` (directory path or `DictionaryInput` with `Int8Array` and `Float32Array`), and export `DictionaryInput`. Validate dictionary word ordering and binary table byte lengths during `buildGuides()`.

Fix setext heading parsing, inline HTML slug stripping, spaced `{ #id }` anchors, and NUL sanitization in Markdown includes. Check `scales` byte length in `decodeTable()`.

Reorganize `src/` into `catalog/`, `markdown/`, `rag/`, and `cli/` subfolders, share CLI adapter helpers, merge `runGuidance` with the native runner, and remove unused upstream remnants (`STATIC_EMBEDDING_DIMS`, `meta["web-feature-ids"]`, dead `cac` branch, redundant base64 round-trip).
