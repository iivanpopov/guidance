// Adapted from GoogleChrome/modern-web-guidance-src (Apache-2.0). See NOTICE.
import { expect, it } from "vite-plus/test"

import {
  decodeTable,
  dequantizeVectorRow,
  l2Normalize,
  quantizeVectors,
  STATIC_DIMS,
  truncateAndNormalize256,
} from "./quantize"

const toBase64 = (view: ArrayBufferView) =>
  new Uint8Array(view.buffer, view.byteOffset, view.byteLength).toBase64()

it("Should restore normalized directions from independent signed vector rows", () => {
  const { qTable, scales } = quantizeVectors(
    [
      [0, 2],
      [-10, 0],
    ],
    2,
  )
  expect(qTable[1]).toBe(127)
  expect(qTable[2]).toBe(-127)
  expect(dequantizeVectorRow(qTable, scales, 0, 2)).toStrictEqual(new Float32Array([0, 1]))
  expect(dequantizeVectorRow(qTable, scales, 1, 2)).toStrictEqual(new Float32Array([-1, 0]))
})

it("Should retain an empty row for empty and zero embeddings", () => {
  const { qTable, scales } = quantizeVectors([[], [0, 0]], 2)
  expect(scales[0]).toBe(0)
  expect(scales[1]).toBe(0)
  expect(dequantizeVectorRow(qTable, scales, 0, 2)).toHaveLength(0)
  expect(dequantizeVectorRow(qTable, scales, 1, 2)).toHaveLength(0)
})

it("Should discard components after the first 256 before normalization", () => {
  const vector = new Float32Array(768)
  vector[255] = 3
  vector[256] = 4
  const result = truncateAndNormalize256(vector)
  expect(result).toHaveLength(STATIC_DIMS)
  expect(result[255]).toBe(1)
})

it("Should keep unit norm when truncating a 768-d vector", () => {
  const v768 = new Float32Array(768)
  for (let i = 0; i < v768.length; i++) v768[i] = Math.sin(i + 1)
  const v256 = truncateAndNormalize256(v768)
  let sumSq = 0
  for (let i = 0; i < STATIC_DIMS; i++) sumSq += v256[i] * v256[i]
  expect(Math.abs(Math.sqrt(sumSq) - 1)).toBeLessThan(1e-6)
})

it("Should round-trip 256-d unit vectors with cosine similarity > 0.999", () => {
  const originals = Array.from({ length: 10 }, (_, i) => {
    const vec = new Float32Array(STATIC_DIMS)
    for (let k = 0; k < STATIC_DIMS; k++) {
      vec[k] = Math.cos((i + 1) * (k + 1))
    }
    return l2Normalize(vec)
  })

  const { qTable, scales } = quantizeVectors(originals, STATIC_DIMS)
  for (let i = 0; i < originals.length; i++) {
    const restored = dequantizeVectorRow(qTable, scales, i, STATIC_DIMS)
    let dot = 0
    for (let k = 0; k < STATIC_DIMS; k++) {
      dot += originals[i][k] * restored[k]
    }
    expect(dot).toBeGreaterThan(0.999)
  }
})

it("Should decode valid vector tables and reject corrupted or unaligned lengths", () => {
  const vec = new Float32Array(STATIC_DIMS)
  vec[0] = 1
  const { qTable, scales } = quantizeVectors([vec])
  const decoded = decodeTable({ table: toBase64(qTable), scales: toBase64(scales) }, 1)
  expect(decoded.table).toHaveLength(STATIC_DIMS)
  expect(decoded.scales).toHaveLength(1)

  ;[
    { table: toBase64(new Uint8Array(10)), scales: toBase64(new Float32Array(1)) },
    { table: toBase64(new Uint8Array(STATIC_DIMS)), scales: toBase64(new Float32Array(2)) },
    { table: toBase64(new Uint8Array(STATIC_DIMS)), scales: toBase64(new Uint8Array(3)) },
  ].forEach((corrupt) => {
    expect(() => decodeTable(corrupt, 1)).toThrow(`Expected 1 vectors of ${STATIC_DIMS} dimensions`)
  })
})
