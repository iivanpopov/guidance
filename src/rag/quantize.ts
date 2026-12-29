// Adapted from GoogleChrome/modern-web-guidance-src (Apache-2.0). See NOTICE.
import type { VectorTable } from "../catalog/catalog"

export const STATIC_DIMS = 256

/** Normalizes an array-like vector to unit L2 norm in-place. */
export const l2Normalize = (v: Float32Array): Float32Array => {
  let sumSq = 0
  for (let i = 0; i < v.length; i++) sumSq += v[i] * v[i]
  const norm = Math.sqrt(sumSq) || 1
  for (let i = 0; i < v.length; i++) v[i] /= norm
  return v
}

export const assertTableByteLengths = (
  tableByteLength: number,
  scaleByteLength: number,
  count: number,
) => {
  if (tableByteLength !== count * STATIC_DIMS || scaleByteLength !== count * 4) {
    throw new Error(`Expected ${count} vectors of ${STATIC_DIMS} dimensions`)
  }
}

export const decodeTable = (data: VectorTable, count: number) => {
  const tableBytes = Uint8Array.fromBase64(data.table)
  const scaleBytes = Uint8Array.fromBase64(data.scales)
  assertTableByteLengths(tableBytes.byteLength, scaleBytes.byteLength, count)
  const table = new Int8Array(tableBytes.buffer, tableBytes.byteOffset, tableBytes.byteLength)
  const scales = new Float32Array(
    scaleBytes.buffer.slice(scaleBytes.byteOffset, scaleBytes.byteOffset + scaleBytes.byteLength),
  )
  return { table, scales }
}

/**
 * Dequantizes a single vector row from symmetric Int8 to unit Float32Array. If the row's scale is
 * zero (e.g. empty fallback vector), returns an empty Float32Array(0).
 */
export const dequantizeVectorRow = (
  qTable: Int8Array,
  scales: Float32Array,
  index: number,
  dims = STATIC_DIMS,
): Float32Array => {
  const scale = scales[index]
  if (!scale) {
    return new Float32Array(0)
  }
  const offset = index * dims
  const vec = new Float32Array(dims)
  for (let k = 0; k < dims; k++) {
    vec[k] = qTable[offset + k] * scale
  }
  return l2Normalize(vec)
}

/**
 * Symmetric per-row Int8 quantization with per-row maxAbs / 127 scale factors. Empty or all-zero
 * rows get scale = 0 and zeros in the qTable.
 */
export const quantizeVectors = (
  vectors: Array<ArrayLike<number>>,
  dims = STATIC_DIMS,
): { qTable: Int8Array; scales: Float32Array } => {
  const N = vectors.length
  const qTable = new Int8Array(N * dims)
  const scales = new Float32Array(N)

  for (let i = 0; i < N; i++) {
    const v = vectors[i]
    if (!v || v.length === 0) {
      scales[i] = 0
      continue
    }
    let maxAbs = 0
    for (let k = 0; k < dims; k++) {
      const a = Math.abs(v[k] || 0)
      if (a > maxAbs) maxAbs = a
    }
    if (maxAbs === 0) {
      scales[i] = 0
      continue
    }
    const scale = maxAbs / 127
    scales[i] = scale
    const offset = i * dims
    for (let k = 0; k < dims; k++) {
      const q = Math.round((v[k] || 0) / scale)
      qTable[offset + k] = Math.max(-127, Math.min(127, q))
    }
  }

  return { qTable, scales }
}

/** Truncates an embedding vector to 256 dimensions and L2-normalizes it. */
export const truncateAndNormalize256 = (v: ArrayLike<number>): Float32Array => {
  const t = new Float32Array(STATIC_DIMS)
  for (let i = 0; i < STATIC_DIMS; i++) t[i] = v[i] || 0
  return l2Normalize(t)
}
