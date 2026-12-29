import type { Bm25Index } from "../rag/bm25"
import { withCodeSpansProtected } from "../markdown/macro-parsing"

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

const reference = /\{\{\s*GUIDE_REF\(\s*"([^"]+)"\s*\)\s*\}\}/g

export const retrieveCommand = (command: string, id: string) => `\`${command} retrieve ${id}\``

export const renderReferences = (body: string, link: (id: string) => string, id: string) =>
  withCodeSpansProtected(body, (prose) => {
    const markdown = prose.replaceAll(reference, (_, target: string) => link(target))
    if (/\{\{\s*GUIDE_REF\b/.test(markdown)) throw new Error(`Malformed GUIDE_REF in ${id}`)
    return markdown
  })
