# Benchmark results

Run command: `pnpm bench` (`pnpm build && bun bench/run.ts`).

Each cell spawns **7 fresh, isolated `bun` processes**. Every process reads the catalog JSON from disk, runs one command through `runGuidance(data, "acme docs", args)`, reports its RSS, and exits. This matches real single-shot CLI usage without JIT or allocator carryover between modes.

Synthetic corpus: Markdown guides with 3 sections each, a code block, and a `GUIDE_REF` link.

## Single-shot CLI benchmark (Bun 1.5.0, median / p95)

| Catalog                                       |     JSON |    gzip | `search` median / p95 | RSS (`search`) | `retrieve` median | `list` median |
| --------------------------------------------- | -------: | ------: | --------------------: | -------------: | ----------------: | ------------: |
| 100 guides / BM25 only                        | 128.9 KB |  8.1 KB |            12 / 24 ms |        25.5 MB |              9 ms |          9 ms |
| 100 guides / small custom dict (215 words)    | 339.5 KB | 11.6 KB |            14 / 15 ms |        34.2 MB |             10 ms |         10 ms |
| 100 guides / built-in `model/` (29,165 words) | 10.20 MB | 6.68 MB |            39 / 41 ms |        70.2 MB |             25 ms |         25 ms |
| 500 guides / BM25 only                        | 651.5 KB | 33.4 KB |            24 / 31 ms |        46.9 MB |             21 ms |         23 ms |
| 500 guides / built-in `model/` (29,165 words) | 11.24 MB | 6.96 MB |            69 / 77 ms |        95.6 MB |             37 ms |         36 ms |

## Takeaways

- **BM25 only** starts, loads the catalog, searches, and exits in **12 ms** (100 guides) or **24 ms** (500 guides).
- **Small custom dictionary (215 words)** adds **2 ms** to `search` and **8.7 MB RSS** over BM25 (339.5 KB JSON, 11.6 KB gzip).
- **Built-in `model/` (29,165 words)** adds **27 to 45 ms** to `search` and **~45 to 49 MB RSS** over BM25 because the JSON file is ~10 MB larger.
- `retrieve` and `list` stay faster than `search` on hybrid catalogs (**25 ms vs 39 ms** for 100 guides, **37 ms vs 69 ms** for 500 guides) because they skip vector decoding. Their extra time over BM25 comes from parsing the larger JSON file.

## Bun 1.5 AOT compiled executable

Run command: `pnpm bench:aot` (`pnpm build && bun bench/aot.ts`).

Built with `Bun.build({ minify: true, compile: { aot: true, trim: true, functionSource: false } })` and the catalog embedded as a virtual `./guides.js` module. Measured across **7 fresh runs** per cell.

| Catalog                                       | Binary size | `search` median / p95 | RSS (`search`) | `retrieve` median | `list` median |
| --------------------------------------------- | ----------: | --------------------: | -------------: | ----------------: | ------------: |
| 100 guides / BM25 only                        |    22.87 MB |          4.0 / 5.7 ms |        17.2 MB |            4.0 ms |        3.9 ms |
| 100 guides / small custom dict (215 words)    |    23.19 MB |          5.3 / 6.6 ms |        19.4 MB |            4.6 ms |        4.5 ms |
| 100 guides / built-in `model/` (29,165 words) |    43.09 MB |        19.3 / 23.9 ms |        40.4 MB |            7.6 ms |        6.6 ms |
| 500 guides / BM25 only                        |    24.01 MB |         9.7 / 10.6 ms |        23.7 MB |            8.9 ms |        9.3 ms |
| 500 guides / built-in `model/` (29,165 words) |    44.78 MB |        26.7 / 28.1 ms |        49.3 MB |           11.6 ms |       11.9 ms |

### Additional AOT findings (500 guides, built-in `model/`, 11 fresh runs)

- `explain: ["trim", "text"]` reported `trim: the compiler can see every API this program uses` and **81.4%** fast property accesses (92 of 113).
- Adding profile-guided layout (`aotRecordOrder: true` + `aotOrder`) changed `search` from **24.3 / 26.0 ms** to **23.4 / 25.3 ms** with the same binary size (44.78 MB) and RSS (49.4 MB).
