// Adapted from GoogleChrome/modern-web-guidance-src (Apache-2.0). See NOTICE.
import type { Dictionary } from "../catalog"
import { tokenize } from "./bm25"
import { decodeTable, STATIC_EMBEDDING_DIMS } from "./quantize"

// The vocabulary is sorted during model preparation. A short CLI query only
// needs a few lookups, so avoid constructing a 29k-entry Map on each launch.
const findWord = (words: readonly string[], token: string) => {
  let left = 0
  let right = words.length
  while (left < right) {
    const mid = (left + right) >>> 1
    const word = words[mid]
    if (word === token) return mid
    if (word < token) left = mid + 1
    else right = mid
  }
}

/**
 * Encodes text into `[(wordIndex, fraction)]` weights using BM25 tokenization with hyphen fallback.
 * Unknown hyphenated tokens split on `"-"` into known parts, each weighted `1 / matched.length`.
 */
export const encodeTokens = (text: string, words: readonly string[]): Array<[number, number]> => {
  const out: Array<[number, number]> = []
  for (const tok of tokenize(text)) {
    const directIdx = findWord(words, tok)
    if (directIdx !== undefined) {
      out.push([directIdx, 1])
      continue
    }
    if (tok.includes("-")) {
      const matched: number[] = []
      for (const part of tok.split("-")) {
        const idx = findWord(words, part)
        if (idx !== undefined) matched.push(idx)
      }
      if (matched.length > 0) {
        const weight = 1 / matched.length
        for (const idx of matched) {
          out.push([idx, weight])
        }
      }
    }
  }
  return out
}

/** Accumulates the weighted sum of `table` rows for `enc` and L2-normalizes in-place. */
export const accumulateNormalizedVector = (
  enc: ReadonlyArray<[number, number]>,
  table: Int8Array | Float32Array,
  scales: Float32Array,
  out = new Float32Array(STATIC_EMBEDDING_DIMS),
): Float32Array => {
  out.fill(0)
  if (enc.length === 0) {
    return out
  }
  for (const [i, f] of enc) {
    const wt = scales[i] * f
    const offset = i * STATIC_EMBEDDING_DIMS
    for (let k = 0; k < STATIC_EMBEDDING_DIMS; k++) {
      out[k] += wt * table[offset + k]
    }
  }
  let normSq = 0
  for (let k = 0; k < STATIC_EMBEDDING_DIMS; k++) {
    normSq += out[k] * out[k]
  }
  const norm = Math.sqrt(normSq) || 1
  for (let k = 0; k < STATIC_EMBEDDING_DIMS; k++) {
    out[k] /= norm
  }
  return out
}

export const createStaticEmbedder = (dictionary: Dictionary) => {
  const { words } = dictionary
  const { table, scales } = decodeTable(dictionary, words.length)
  return (text: string) => accumulateNormalizedVector(encodeTokens(text, words), table, scales)
}
