// Adapted from GoogleChrome/modern-web-guidance-src (Apache-2.0). See NOTICE.
// Each catalog owns its index. Return compact results without telemetry.
import type { Catalog } from "../catalog/catalog"
import type { Bm25Index } from "./bm25"
import { rankBm25, reciprocalRankFusion } from "./bm25"
import { decodeTable, dequantizeVectorRow } from "./quantize"
import { createStaticEmbedder } from "./static-embedder"

export type QueryEmbedder = (query: string) => ArrayLike<number>

export const rankText =
  (index: Bm25Index | null, descriptions: Map<string, string>) =>
  (query: string, limit = 10): Array<{ id: string; description: string }> =>
    index
      ? rankBm25(index, query)
          .slice(0, limit)
          .map(({ id }) => ({ id, description: descriptions.get(id) ?? id }))
      : []

export const dotProduct = (a: ArrayLike<number>, b: ArrayLike<number>): number => {
  if (a.length !== b.length) {
    throw new Error(`Vector dimension mismatch in dotProduct: ${a.length} !== ${b.length}`)
  }
  let sum = 0
  for (let i = 0; i < a.length; i++) {
    sum += a[i] * b[i]
  }
  return sum
}

export const createSearch = ({ index, guides, semantic }: Catalog, embedQuery?: QueryEmbedder) => {
  const descriptions = new Map(guides.map((guide) => [guide.id, guide.description]))
  if (!semantic || !index) {
    if (embedQuery) {
      throw new Error("Build the catalog with embedDocuments before using embedQuery.")
    }
    return rankText(index, descriptions)
  }
  const { dictionary, minSimilarity } = semantic
  const embed = embedQuery ?? (dictionary && createStaticEmbedder(dictionary))
  if (!embed) return rankText(index, descriptions)
  const { table, scales } = decodeTable(semantic, index.docs.length)
  const vectors = index.docs.map(({ id }, i) => ({
    id,
    vector: dequantizeVectorRow(table, scales, i),
  }))

  return (query: string, limit = 10) => {
    const bm25Matches = rankBm25(index, query)
    const queryVector = embed(query)
    const best = new Map<string, { id: string; similarity: number }>()
    for (const item of vectors) {
      const sim = item.vector.length > 0 ? dotProduct(queryVector, item.vector) : 0
      const existing = best.get(item.id)
      if (!existing || sim > existing.similarity) {
        best.set(item.id, { id: item.id, similarity: sim })
      }
    }
    const dense = [...best.values()].toSorted((a, b) => b.similarity - a.similarity)

    const topDenseSim = dense.length > 0 ? dense[0].similarity : 0
    if (topDenseSim < minSimilarity && bm25Matches.length === 0) {
      return []
    }

    const fused = reciprocalRankFusion([
      topDenseSim < minSimilarity ? [] : dense.map((r) => r.id),
      bm25Matches.map((r) => r.id),
    ])

    return fused.slice(0, limit).map(({ id }) => ({ id, description: descriptions.get(id) ?? id }))
  }
}
