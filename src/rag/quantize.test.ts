import { expect, it } from "vite-plus/test"

import { quantizeVectors, dequantizeVectorRow, truncateAndNormalize256 } from "./quantize"

it("Should restore normalized directions from independent signed vector rows", () => {
  const { qTable, scales } = quantizeVectors(
    [
      [0, 2],
      [-10, 0],
    ],
    2,
  )
  expect(dequantizeVectorRow(qTable, scales, 0, 2)).toStrictEqual(new Float32Array([0, 1]))
  expect(dequantizeVectorRow(qTable, scales, 1, 2)).toStrictEqual(new Float32Array([-1, 0]))
})

it("Should retain an empty row for a missing embedding", () => {
  const { qTable, scales } = quantizeVectors([[0, 0]], 2)
  expect(dequantizeVectorRow(qTable, scales, 0, 2)).toHaveLength(0)
})

it("Should discard components after the first 256 before normalization", () => {
  const vector = new Float32Array(257)
  vector[255] = 3
  vector[256] = 4
  const result = truncateAndNormalize256(vector)
  expect(result).toHaveLength(256)
  expect(result[255]).toBe(1)
})
