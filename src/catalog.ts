import type { Bm25Index } from "./rag/bm25"

export interface Guide {
  id: string
  description: string
  category: string
  body: string
}

export interface VectorTable {
  table: string
  scales: string
}

export interface Dictionary extends VectorTable {
  words: string[]
}

export interface Catalog {
  guides: Guide[]
  semantic?: VectorTable & { minSimilarity: number; dictionary?: Dictionary }
  index: Bm25Index | null
}

export const reference = /\{\{\s*GUIDE_REF\(\s*"([^"]+)"\s*\)\s*\}\}/g

export const retrieveCommand = (command: string, id: string) => `\`${command} retrieve ${id}\``
