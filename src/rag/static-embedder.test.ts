// Adapted from GoogleChrome/modern-web-guidance-src (Apache-2.0). See NOTICE.
import { readFileSync } from "node:fs"

import { expect, it } from "vite-plus/test"

import { STATIC_DIMS } from "./quantize"
import { dotProduct } from "./search"
import { accumulateNormalizedVector, createStaticEmbedder, encodeTokens } from "./static-embedder"

const words = ["alpha", "beta", "high-speed", "omega", "speed"]

const loadDictionary = () => {
  const model = new URL("../../model/", import.meta.url)
  return {
    words: JSON.parse(readFileSync(new URL("query-words.json", model), "utf8")) as string[],
    table: readFileSync(new URL("query-words.i8", model)).toString("base64"),
    scales: readFileSync(new URL("query-words.scale.f32", model)).toString("base64"),
  }
}

it("Should resolve sorted vocabulary boundaries and skip missing terms", () => {
  expect(encodeTokens("ALPHA delta omega", words)).toStrictEqual([
    [0, 1],
    [3, 1],
  ])
})

it("Should prefer an exact hyphenated token and divide unknown compounds among known parts", () => {
  expect(encodeTokens("high-speed alpha-unknown-speed", words)).toStrictEqual([
    [2, 1],
    [0, 0.5],
    [4, 0.5],
  ])
})

it("Should normalize a weighted combination of dictionary rows", () => {
  const table = new Int8Array(STATIC_DIMS * 2)
  table[0] = 3
  table[STATIC_DIMS + 1] = 2
  const result = accumulateNormalizedVector(
    [
      [0, 1],
      [1, 0.5],
    ],
    table,
    new Float32Array([1, 4]),
  )
  expect(result.slice(0, 2)).toStrictEqual(new Float32Array([0.6, 0.8]))
})

it("Should return a zero vector when no token is known", () => {
  expect(accumulateNormalizedVector([], new Int8Array(), new Float32Array())).toStrictEqual(
    new Float32Array(STATIC_DIMS),
  )
})

it("Should store unique dictionary terms in binary search order", () => {
  const vocabulary: string[] = JSON.parse(
    readFileSync(new URL("../../model/query-words.json", import.meta.url), "utf8"),
  )
  expect(vocabulary.length).toBeGreaterThan(0)
  expect(
    vocabulary.every(
      (word, i) => typeof word === "string" && (i === 0 || vocabulary[i - 1] < word),
    ),
  ).toBe(true)
})

it("Should produce 256-d unit vectors, zero vectors for unknown queries, and rank related queries higher", () => {
  const embed = createStaticEmbedder(loadDictionary())

  const unit = embed("autofill address form")
  expect(unit).toHaveLength(STATIC_DIMS)
  let sumSq = 0
  for (let i = 0; i < unit.length; i++) sumSq += unit[i] * unit[i]
  expect(Math.abs(Math.sqrt(sumSq) - 1)).toBeLessThan(1e-4)

  expect(embed("$q \\")).toStrictEqual(new Float32Array(STATIC_DIMS))

  const qAutofill = embed("autofill shipping address form autocomplete")
  const qRelated = embed("html autocomplete postal-code address-line1")
  const qUnrelated = embed("webgl fragment shader matrix uniform buffer")
  expect(dotProduct(qAutofill, qRelated)).toBeGreaterThan(dotProduct(qAutofill, qUnrelated) + 0.15)
})
