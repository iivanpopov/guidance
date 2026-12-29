import { expect, it } from "vite-plus/test"

import { catalog } from "../catalog/build"
import { openGuides } from "../catalog/guides"
import { createCommands, guidance } from "./commands"

const data = catalog([
  {
    id: "timer",
    category: "recipes",
    markdown:
      '---\nname: timer\ndescription: Set a timer.\n---\n# Timer\n\nSee {{ GUIDE_REF("clock") }}.',
  },
  {
    id: "clock",
    category: "reference",
    markdown: "---\nname: clock\ndescription: Read time.\n---\n# Clock\n\nTime.",
  },
])

it("Should search, deduplicate retrieve IDs in order, and list with trimmed categories", () => {
  const commands = createCommands(openGuides(data), "acme docs")
  expect(JSON.parse(commands.search("timer"))).toStrictEqual([
    { id: "timer", description: "Set a timer." },
  ])
  expect(commands.retrieve(["clock,timer", "clock;timer"])).toBe(
    "# Clock\n\nTime.\n\n# Timer\n\nSee `acme docs retrieve clock`.",
  )
  expect(JSON.parse(commands.list())).toHaveLength(2)
  expect(JSON.parse(commands.list({ category: "recipes, reference" }))).toStrictEqual([
    { id: "timer", description: "Set a timer." },
    { id: "clock", description: "Read time." },
  ])
  expect(JSON.parse(commands.list({ categories: true }))).toStrictEqual({
    recipes: 1,
    reference: 1,
  })
})

it("Should let a custom adapter choose its own command path and return type", () => {
  const read = guidance(
    { command: "tool manual", register: (commands) => (id: string) => commands.retrieve([id]) },
    data,
  )
  expect(read("timer")).toContain("`tool manual retrieve clock`")
})

it("Should accept an openGuides instance even when it defines a non-array guides property", () => {
  const base = openGuides(data)
  const customGuides = { ...base, guides: "not-an-array" } as unknown as ReturnType<
    typeof openGuides
  >
  const result = guidance(
    { command: "tool docs", register: (commands) => commands.list() },
    customGuides,
  )
  expect(JSON.parse(result)).toHaveLength(2)
})

it("Should reject empty queries, empty IDs, empty category filters, and conflicting list options", () => {
  const commands = createCommands(openGuides(data), "acme docs")
  expect(() => commands.search("   ")).toThrow("Expected a search query.")
  expect(() => commands.retrieve([])).toThrow("Expected a guide ID.")
  expect(() => commands.retrieve([", ;"])).toThrow("Expected a guide ID.")
  expect(() => commands.list({ category: "," })).toThrow("Expected a --category value.")
  expect(() => commands.list({ category: " , " })).toThrow("Expected a --category value.")
  expect(() => commands.list({ categories: true, category: "recipes" })).toThrow(
    "Cannot combine --categories and --category.",
  )
})
