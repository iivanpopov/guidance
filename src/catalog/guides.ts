import type { QueryEmbedder } from "../rag/search"
import type { Catalog } from "./catalog"
import { createSearch } from "../rag/search"
import { renderReferences, retrieveCommand } from "./catalog"

export interface OpenGuidesOptions {
  embedQuery?: QueryEmbedder
  command?: string
}

export const openGuides = (
  data: Catalog,
  { command = "docs", embedQuery }: OpenGuidesOptions = {},
) => {
  if (typeof data === "string") throw new TypeError("Pass a catalog object to openGuides().")
  const { guides } = data
  let search: ReturnType<typeof createSearch> | undefined
  return {
    list: (categories: string[] = []) => {
      const filter = categories.length > 0 ? new Set(categories) : undefined
      return guides
        .filter((guide) => !filter || filter.has(guide.category))
        .map(({ id, description }) => ({ id, description }))
    },
    categories: () => {
      const counts = new Map<string, number>()
      for (const guide of guides) {
        counts.set(guide.category, (counts.get(guide.category) ?? 0) + 1)
      }
      return Object.fromEntries(counts)
    },
    search(query: string) {
      search ??= createSearch(data, embedQuery)
      return search(query)
    },
    retrieve(id: string, path = command) {
      const guide = guides.find((g) => g.id === id)
      if (!guide) throw new Error(`Unknown guide "${id}". Try search or list --categories.`)
      return renderReferences(guide.body, (target) => retrieveCommand(path, target), id)
    },
  }
}
