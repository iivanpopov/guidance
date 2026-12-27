import { readFileSync } from "node:fs"

import { expect, it } from "vite-plus/test"

import { accumulateNormalizedVector, encodeTokens } from "./static-embedder"

const words = ["alpha", "beta", "high-speed", "omega", "speed"]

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
  const table = new Int8Array(512)
  table[0] = 3
  table[257] = 2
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
    new Float32Array(256),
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
