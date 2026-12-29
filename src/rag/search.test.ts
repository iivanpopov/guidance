// Adapted from GoogleChrome/modern-web-guidance-src (Apache-2.0). See NOTICE.
import { expect, it } from "vite-plus/test"

import { buildGuides } from "../catalog/build"
import { decodeTable, dequantizeVectorRow, STATIC_DIMS } from "./quantize"
import { createSearch, dotProduct, rankText } from "./search"

const unitAxis = (axis: number) => {
  const v = new Float32Array(STATIC_DIMS)
  v[axis] = 1
  return v
}

const makeGuide = (id: string, description: string, body: string) => ({
  id,
  category: "core",
  markdown: `---\nname: ${id}\ndescription: ${description}\n---\n# ${id}\n\n${body}`,
})

it("Should compute the dot product and throw on dimension mismatch", () => {
  expect(dotProduct([1, 2, 3], [4, -5, 6])).toBe(12)
  expect(() => dotProduct([1, 2], [1, 2, 3])).toThrow(/dimension mismatch/)
})

it("Should return empty results for a null index, honor limit, and fall back to id in rankText", () => {
  expect(rankText(null, new Map())("anything")).toStrictEqual([])
  const map = new Map([["a", "Desc A"]])
  const index = {
    docs: [
      { id: "a", length: 1, freqs: { alpha: 2 } },
      { id: "b", length: 1, freqs: { alpha: 1 } },
    ],
    docFreq: { alpha: 2 },
    avgDocLength: 1,
  }
  expect(rankText(index, map)("alpha", 1)).toStrictEqual([{ id: "a", description: "Desc A" }])
  expect(rankText(index, map)("alpha", 5)).toStrictEqual([
    { id: "a", description: "Desc A" },
    { id: "b", description: "b" },
  ])
})

it("Should produce L2-normalized corpus vectors during build", async () => {
  const data = await buildGuides({
    source: [
      makeGuide("alpha", "Alpha guide", "Alpha content."),
      makeGuide("beta", "Beta guide", "Beta content."),
    ],
    embedDocuments: "static",
  })
  const { table, scales } = decodeTable(data.semantic!, data.index!.docs.length)
  for (let i = 0; i < data.index!.docs.length; i++) {
    const vec = dequantizeVectorRow(table, scales, i)
    if (vec.length === 0) continue
    let sumSq = 0
    for (let k = 0; k < vec.length; k++) sumSq += vec[k] * vec[k]
    expect(Math.abs(Math.sqrt(sumSq) - 1)).toBeLessThan(0.001)
  }
})

it("Should fuse dense and BM25 rankings with RRF when topDenseSim meets minSimilarity and honor limit", async () => {
  const data = await buildGuides({
    source: [
      makeGuide("dense-only", "Dense winner", "Plain filler."),
      makeGuide("hybrid", "Hybrid winner", "raretoken"),
      makeGuide("third", "Third guide", "Another doc."),
    ],
    embedDocuments: (chunks) =>
      Promise.resolve(
        chunks.map((c) => {
          if (c.includes("dense-only")) return unitAxis(0)
          if (c.includes("hybrid")) {
            const v = new Float32Array(STATIC_DIMS)
            v[0] = 0.8
            v[1] = 0.6
            return v
          }
          return unitAxis(1)
        }),
      ),
    minSimilarity: 0.3,
  })
  const search = createSearch(data, () => unitAxis(0))
  const results = search("raretoken", 2)
  expect(results).toHaveLength(2)
  expect(results[0].id).toBe("hybrid")
})

it("Should max-pool dense similarity across chunks and skip zero-scale vectors", async () => {
  const data = await buildGuides({
    source: [
      makeGuide("multi", "Multi chunk", "## One\n\nFirst.\n\n## Two\n\nSecond."),
      makeGuide("empty-vec", "Empty vector", "Filler."),
    ],
    embedDocuments: (chunks) =>
      Promise.resolve(
        chunks.map((c) => {
          if (c.includes("empty-vec")) return new Float32Array(STATIC_DIMS)
          if (c.includes("Second.")) return unitAxis(0)
          return unitAxis(1)
        }),
      ),
    minSimilarity: 0.5,
  })
  const search = createSearch(data, () => unitAxis(0))
  expect(search("unmatched-lexical")).toStrictEqual([
    { id: "multi", description: "Multi chunk" },
    { id: "empty-vec", description: "Empty vector" },
  ])
})

it("Should return only BM25 matches without sub-floor dense padding when topDenseSim < minSimilarity", async () => {
  const data = await buildGuides({
    source: [
      makeGuide("match", "Match guide", "uniquelexicalterm appears here."),
      makeGuide("other", "Other guide", "Unrelated filler text."),
    ],
    embedDocuments: (chunks) => Promise.resolve(chunks.map(() => unitAxis(0))),
    minSimilarity: 0.3,
  })
  const search = createSearch(data, () => new Float32Array(STATIC_DIMS))
  expect(search("uniquelexicalterm", 10)).toStrictEqual([
    { id: "match", description: "Match guide" },
  ])
})

it("Should return an empty list when dense top-1 is below minSimilarity and BM25 has no matches", async () => {
  const data = await buildGuides({
    source: [makeGuide("alpha", "Alpha guide", "Alpha content.")],
    embedDocuments: (chunks) => Promise.resolve(chunks.map(() => unitAxis(0))),
    minSimilarity: 0.3,
  })
  const search = createSearch(data, () => new Float32Array(STATIC_DIMS))
  expect(search("xyznonexistentterm")).toStrictEqual([])
})
