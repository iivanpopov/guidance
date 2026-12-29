import { expect, it } from "vite-plus/test"

import { catalog } from "./build"
import { openGuides } from "./guides"

const makeData = () =>
  catalog([
    {
      id: "timer",
      category: "recipes",
      markdown:
        '---\nname: timer\ndescription: Build a timer\n---\n# Timer\n\nNeed a watch? {{ GUIDE_REF("watch") }}',
    },
    {
      id: "watch",
      category: "reference",
      markdown: "---\nname: watch\ndescription: Keep time\n---\n# Watch\n\nKeep time.",
    },
    {
      id: "init",
      category: "constructor",
      markdown: "---\nname: init\ndescription: Build an instance\n---\n# Init\n\nConstruct.",
    },
  ])

it("Should list all guides by default and filter by category list", () => {
  const guides = openGuides(makeData())
  expect(guides.list()).toStrictEqual([
    { id: "timer", description: "Build a timer" },
    { id: "watch", description: "Keep time" },
    { id: "init", description: "Build an instance" },
  ])
  expect(guides.list(["recipes"])).toStrictEqual([{ id: "timer", description: "Build a timer" }])
  expect(guides.list(["missing"])).toStrictEqual([])
})

it("Should count categories safely including prototype property names", () => {
  const data = catalog([
    {
      id: "init",
      category: "constructor",
      markdown: "---\nname: init\ndescription: First\n---\n# Init\n\nBody.",
    },
    {
      id: "second",
      category: "constructor",
      markdown: "---\nname: second\ndescription: Second\n---\n# Second\n\nBody.",
    },
    {
      id: "timer",
      category: "recipes",
      markdown: "---\nname: timer\ndescription: Timer\n---\n# Timer\n\nBody.",
    },
  ])
  expect(openGuides(data).categories()).toStrictEqual({ constructor: 2, recipes: 1 })
})

it("Should isolate catalogs and resolve GUIDE_REF using the configured or override command", () => {
  const guides = openGuides(makeData(), { command: "alpha docs" })
  expect(guides.retrieve("timer")).toBe("# Timer\n\nNeed a watch? `alpha docs retrieve watch`")
  expect(guides.retrieve("timer", "beta manual")).toBe(
    "# Timer\n\nNeed a watch? `beta manual retrieve watch`",
  )
})

it("Should reuse the created search function across repeated search calls", () => {
  const guides = openGuides(makeData())
  const expected = [
    { id: "watch", description: "Keep time" },
    { id: "timer", description: "Build a timer" },
  ]
  expect(guides.search("watch")).toStrictEqual(expected)
  expect(guides.search("watch")).toStrictEqual(expected)
  expect(guides.search("unrelated")).toStrictEqual([])
})

it("Should reject invalid catalog inputs, unknown guides, and embedQuery without embedDocuments", () => {
  expect(() => openGuides("guides" as unknown as ReturnType<typeof catalog>)).toThrow(
    "Pass a catalog object to openGuides().",
  )
  const guides = openGuides(makeData(), { embedQuery: () => [] })
  expect(() => guides.retrieve("missing")).toThrow(
    'Unknown guide "missing". Try search or list --categories.',
  )
  expect(() => guides.search("timer")).toThrow(
    "Build the catalog with embedDocuments before using embedQuery.",
  )
})
