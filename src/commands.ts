import type { Catalog } from "./catalog"
import type { OpenGuidesOptions } from "./guides"
import { openGuides } from "./guides"

export interface ListOptions {
  categories?: boolean
  category?: string
}

type Guides = ReturnType<typeof openGuides>

export class UsageError extends Error {}

const createCommands = (guides: Guides, command: string) => ({
  search(query: string) {
    if (!query.trim()) throw new UsageError("Expected a search query.")
    return JSON.stringify(guides.search(query))
  },
  retrieve(args: string[]) {
    const ids = new Set(
      args
        .join(" ")
        .split(/[\s,;]+/)
        .filter(Boolean),
    )
    if (ids.size === 0) throw new UsageError("Expected a guide ID.")
    return [...ids].map((id) => guides.retrieve(id, command)).join("\n\n")
  },
  list({ category, categories }: ListOptions = {}) {
    const selected = category
      ?.split(",")
      .map((item) => item.trim())
      .filter(Boolean)
    if (category !== undefined && (!selected || selected.length === 0)) {
      throw new UsageError("Expected a --category value.")
    }
    if (categories && category !== undefined) {
      throw new UsageError("Cannot combine --categories and --category.")
    }
    return JSON.stringify(categories ? guides.categories() : guides.list(selected))
  },
})

export type GuideCommands = ReturnType<typeof createCommands>

export interface GuidanceAdapter<Result> {
  command: string
  register: (commands: GuideCommands) => Result
}

export const guidance = <Result>(adapter: GuidanceAdapter<Result>, source: Catalog | Guides) => {
  const guides = "guides" in source ? openGuides(source) : source
  return adapter.register(createCommands(guides, adapter.command))
}

export const descriptions = {
  docs: "Search and read guides offline",
  search: "Find guide IDs and descriptions for an English task or API",
  retrieve: "Read Markdown for one or more guide IDs separated by commas or spaces",
  list: "List guide IDs and descriptions",
  category: "Filter by category names separated by commas",
  categories: "Show guide counts by category",
}

/** Return plain output so any library can mount these commands below its own CLI. */
export const runGuidance = (
  source: Catalog,
  command: string,
  args: string[],
  options?: OpenGuidesOptions,
) => {
  const [action, ...rest] = args
  const help = [
    `${command} search "<English task or API>"`,
    `${command} retrieve <id>[,<id>...]`,
    `${command} list [--categories | -c <category>]`,
  ].join("\n")
  if (!action || action === "--help" || action === "-h") return help
  const commands = createCommands(openGuides(source, options), command)
  if (action === "search" && rest.join(" ").trim()) {
    return commands.search(rest.join(" "))
  }
  if (action === "retrieve") {
    return commands.retrieve(rest)
  }
  if (action === "list") {
    if (rest.length === 0) return commands.list()
    if (rest.length === 1 && rest[0] === "--categories") return commands.list({ categories: true })
    if (rest.length === 2 && (rest[0] === "-c" || rest[0] === "--category")) {
      return commands.list({ category: rest[1] })
    }
  }
  throw new Error(help)
}
