import { mkdirSync, mkdtempSync, writeFileSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"

import {
  argAdapter,
  buildGuides,
  cacAdapter,
  catalog,
  cittyAdapter,
  cleyeAdapter,
  commanderAdapter,
  guidance,
  nativeAdapter,
  openGuides,
  runGuidance,
  yargsAdapter,
} from "@iivanpopov/guidance"
import arg from "arg"
import { cac } from "cac"
import { runCommand } from "citty"
import { cli as cleye, command as cleyeCommand } from "cleye"
import { Command } from "commander"
import { expect, it, vi } from "vite-plus/test"
import yargs from "yargs"

const project = () => {
  const source = []
  const add = (id, content, category = "recipes") => {
    source.push({
      id,
      category,
      markdown: `---\nname: ${id}\ndescription: Build a ${id}\n---\n# ${id}\n\n${content}`,
    })
  }
  return { add, source }
}

it("Should isolate catalogs and resolve links using the owning CLI", () => {
  const a = project()
  const b = project()
  a.add("timer", 'Need a watch? {{ GUIDE_REF("watch") }}')
  a.add("watch", "Keep time.")
  b.add("timer", "Record an interval.")
  const left = openGuides(catalog(a.source), { command: "alpha docs" })
  const right = openGuides(catalog(b.source), { command: "beta docs" })
  expect(left.retrieve("timer")).toContain("`alpha docs retrieve watch`")
  expect(right.retrieve("timer")).toContain("Record an interval")
  expect(left.search("watch").map((g) => g.id)).toContain("watch")
  expect(right.search("watch").map((g) => g.id)).not.toContain("watch")
  expect(left.list(["recipes"])).toStrictEqual([
    { id: "timer", description: "Build a timer" },
    { id: "watch", description: "Build a watch" },
  ])
})

it("Should reject unresolved references", async () => {
  const { source, add } = project()
  add("start", '{{ GUIDE_REF("missing") }}')
  await expect(buildGuides({ source })).rejects.toThrow("unknown guide missing")
})

it("Should reject a duplicate ID across categories", async () => {
  const { source, add } = project()
  add("start", "first")
  add("start", "duplicate", "other")
  await expect(buildGuides({ source })).rejects.toThrow("Duplicate guide ID")
})

it("Should accept precomputed document vectors", async () => {
  const { source, add } = project()
  add("date", "Use a calendar.")
  const embedDocuments = (parts) =>
    Promise.resolve(parts.map(() => new Float32Array(256).fill(0.01)))
  const json = JSON.stringify(await buildGuides({ source, embedDocuments }))
  const data = JSON.parse(json)
  const embedQuery = () => new Float32Array(256).fill(1 / 16)
  expect(openGuides(data).search("unrelated")).toEqual([])
  expect(openGuides(data, { embedQuery }).search("unrelated")[0].id).toBe("date")
})

it("Should reject invalid dimensions before replacing a valid catalog", async () => {
  const { source, add } = project()
  add("date", "Original.")
  const original = catalog(source)
  source.length = 0
  add("date", "Replacement.")
  await expect(
    buildGuides({ source, embedDocuments: () => Promise.resolve([[0]]) }),
  ).rejects.toThrow("embedding")
  expect(openGuides(original).retrieve("date")).toBe("# date\n\nOriginal.")
})

it("Should omit draft stubs from the catalog and search results", () => {
  const { source, add } = project()
  add("start", "Ready.")
  add("draft", "Unfinished.")
  source[1].markdown = "---\ndraft: stub\n---\n"
  const guides = openGuides(catalog(source))
  expect(guides.list()).toStrictEqual([{ id: "start", description: "Build a start" }])
  expect(() => guides.retrieve("draft")).toThrow("Unknown guide")
})

it("Should retrieve multiple IDs once in request order", () => {
  const { source, add } = project()
  add("start", "First.")
  add("end", "Last.")
  expect(runGuidance(catalog(source), "tool docs", ["retrieve", "start,end", "start"])).toBe(
    "# start\n\nFirst.\n\n# end\n\nLast.",
  )
})

it("Should propagate an embedding failure", async () => {
  const { source, add } = project()
  add("start", "First.")
  const error = new Error("Document model unavailable")
  await expect(buildGuides({ source, embedDocuments: () => Promise.reject(error) })).rejects.toBe(
    error,
  )
})

it("Should find related terms with the local dictionary when no words match", async () => {
  const { source, add } = project()
  add("javascript", "Write a function.")
  add("color", "Pick a shade.")
  const data = await buildGuides({ source, embedDocuments: "static", minSimilarity: 0.6 })
  source.length = 0
  const json = JSON.stringify(data)
  const guides = openGuides(JSON.parse(json))
  expect(guides.search("js")[0]?.id).toBe("javascript")
  expect(guides.search("colour")[0]?.id).toBe("color")
  expect(guides.search("zzyyxxyy")).toEqual([])
  expect(guides.search("javascript")[0]?.id).toBe("javascript")
})

it("Should preserve the search index and guide references through a JSON round trip", () => {
  const { source, add } = project()
  add("start", 'See {{ GUIDE_REF("next") }} for the constructor.')
  add("next", "Follow the steps.")
  const json = JSON.stringify(catalog(source))
  const data = JSON.parse(json)
  source.length = 0
  expect(runGuidance(data, "sample docs", ["retrieve", "start"])).toContain(
    "`sample docs retrieve next`",
  )
  expect(openGuides(data).search("constructor")).toEqual([
    { id: "start", description: "Build a start" },
  ])
  expect(openGuides(data).search("unrelated")).toEqual([])
})

it("Should read only guide.md at build time and work after deleting the sources", (context) => {
  const root = mkdtempSync(join(tmpdir(), "guides-"))
  context.onTestFinished(() => rmSync(root, { recursive: true, force: true }))
  const path = join(root, "guides")
  expect(() => catalog(path)).toThrow()
  mkdirSync(path)
  expect(() => catalog(path)).toThrow("No guides")
  const directory = join(path, "recipes/timer")
  mkdirSync(directory, { recursive: true })
  writeFileSync(
    join(directory, "guide.md"),
    "---\nname: timer\ndescription: Count down\n---\n# Timer\n\nCountdown.",
  )
  writeFileSync(join(directory, "expectations.md"), "zzprivategrader")
  const data = catalog(path)
  rmSync(root, { recursive: true })
  const guides = openGuides(data)
  expect(guides.search("countdown")[0].id).toBe("timer")
  expect(guides.search("zzprivategrader")).toEqual([])
  expect(guides.retrieve("timer")).toContain("Countdown.")
  expect(() => openGuides(path)).toThrow("catalog object")
})

it("Should omit the dictionary and vectors from BM25 catalogs", async () => {
  const { source, add } = project()
  add("timer", "Countdown.")
  const data = await buildGuides({ source })
  expect(data).toStrictEqual(catalog(source))
  expect(data).not.toHaveProperty("semantic")
  expect(openGuides(data).search("countdown")[0].id).toBe("timer")
  const guides = openGuides(data, { embedQuery: () => [] })
  expect(() => guides.search("timer")).toThrow("embedDocuments")
})

it("Should use the host command name and keep sibling commands available", async (context) => {
  const { source, add } = project()
  add("timer", 'See {{ GUIDE_REF("clock") }}.')
  add("clock", "Check the time.")
  const cli = new Command("sample")
  const sibling = vi.fn()
  cli.command("other").action(sibling)
  guidance(commanderAdapter(cli), catalog(source))
  const log = vi.spyOn(console, "log").mockImplementation(() => {})
  context.onTestFinished(() => log.mockRestore())

  await cli.parseAsync(["docs", "retrieve", "timer"], { from: "user" })
  expect(log).toHaveBeenCalledWith("# timer\n\nSee `sample docs retrieve clock`.")
  await cli.parseAsync(["docs", "list", "-c", "other"], { from: "user" })
  expect(log).toHaveBeenLastCalledWith("[]")
  await cli.parseAsync(["other"], { from: "user" })
  expect(sibling).toHaveBeenCalledOnce()
})

it("Should index YAML keywords and return the original Markdown", () => {
  const { source, add } = project()
  add("timer", "")
  const body = "# Set a timer\n\nUse **seconds** or `ms`.\n\n~~~sh\n# Example\n~~~"
  const header =
    "---\nname: timer\ndescription: >-\n  Configure a\n  timer.\nkeywords: [deadline, timeout]\n---\n"
  source[0].markdown = header + body
  const guides = openGuides(catalog(source))
  expect(guides.search("deadline")).toStrictEqual([
    { id: "timer", description: "Configure a timer." },
  ])
  expect(guides.retrieve("timer")).toBe(body)
})

it("Should reject a heading that appears only inside a code example", () => {
  const { source, add } = project()
  add("example", "")
  source[0].markdown = "---\nname: example\ndescription: Test\n---\n~~~sh\n# Comment\n~~~"
  expect(() => catalog(source)).toThrow("Missing H1")
})

it.each([
  [["search", "set", "countdown"]],
  [["retrieve", "clock,timer", "clock"]],
  [["list"]],
  [["list", "--categories"]],
  [["list", "-c", "reference"]],
  [["list", "--category=recipes,reference"]],
])("Should return the same output across all 7 adapters for %j", async (args) => {
  const { source, add } = project()
  add("timer", 'Set a countdown. See {{ GUIDE_REF("clock") }}.')
  add("clock", "Read the time.", "reference")
  const data = catalog(source)
  const expected = guidance(argAdapter(arg, "sample"), data)(args)
  expect(guidance(nativeAdapter("sample"), data)(args)).toBe(expected)

  const log = vi.spyOn(console, "log").mockImplementation(() => {})
  try {
    const cli = new Command("sample")
    guidance(commanderAdapter(cli), data)
    cli.parse(["docs", ...args], { from: "user" })
    expect(log).toHaveBeenLastCalledWith(expected)

    const cacCli = cac("sample")
    guidance(cacAdapter(cacCli), data)
    cacCli.parse(["node", "sample", "docs", ...args])
    expect(log).toHaveBeenLastCalledWith(expected)

    await runCommand(guidance(cittyAdapter("sample"), data), { rawArgs: args })
    expect(log).toHaveBeenLastCalledWith(expected)

    await cleye(
      { name: "sample", commands: [guidance(cleyeAdapter(cleyeCommand, "sample"), data)] },
      undefined,
      ["docs", ...args],
    )
    expect(log).toHaveBeenLastCalledWith(expected)

    const y = yargs(["docs", ...args])
      .scriptName("sample")
      .exitProcess(false)
      .fail((message, error) => {
        throw error ?? new Error(message)
      })
    guidance(yargsAdapter(y, "sample"), data)
    await y.parseAsync()
    expect(log).toHaveBeenLastCalledWith(expected)
  } finally {
    log.mockRestore()
  }
})

it("Should handle double-dash and invalid arguments consistently in standalone adapters", () => {
  const { source, add } = project()
  add("timer", 'Set a countdown. See {{ GUIDE_REF("clock") }}.')
  add("clock", "Read the time.", "reference")
  const data = catalog(source)
  const nativeDocs = guidance(nativeAdapter("sample"), data)
  const docs = guidance(argAdapter(arg, "sample"), data)

  for (const adapterDocs of [nativeDocs, docs]) {
    expect(adapterDocs(["retrieve", "timer"])).toContain("`sample docs retrieve clock`")
    expect(JSON.parse(adapterDocs(["list", "-c", "reference"]))).toStrictEqual([
      { id: "clock", description: "Build a clock" },
    ])
    expect(adapterDocs(["search", "--", "--flag", "countdown"])).toContain("timer")
    expect(() => adapterDocs(["list", "--category"])).toThrow("sample docs --help")
    expect(() => adapterDocs(["list", "--category="])).toThrow("--category")
    expect(() => adapterDocs(["list", "extra"])).toThrow("Unexpected argument")
    expect(() => adapterDocs(["search", "--categories"])).toThrow("sample docs --help")
    expect(() => adapterDocs(["other"])).toThrow('Unknown command "other".')
  }
})

it("Should keep sibling commands working in host CLIs using cleye, citty, and yargs", async () => {
  const { source, add } = project()
  add("timer", "Set a countdown.")
  const data = catalog(source)

  let cleyeRan = false
  const myCleye = cleyeCommand({ name: "greet", parameters: ["<name>"] }, (argv) => {
    cleyeRan = argv._.name === "Ivan"
  })
  await cleye(
    { name: "sample", commands: [guidance(cleyeAdapter(cleyeCommand, "sample"), data), myCleye] },
    undefined,
    ["greet", "Ivan"],
  )
  expect(cleyeRan).toBe(true)

  let cittyRan = false
  await runCommand(
    {
      meta: { name: "sample" },
      subCommands: {
        docs: guidance(cittyAdapter("sample"), data),
        greet: {
          meta: { name: "greet" },
          run() {
            cittyRan = true
          },
        },
      },
    },
    { rawArgs: ["greet"] },
  )
  expect(cittyRan).toBe(true)

  let yargsRan = false
  const y = yargs(["greet"]).scriptName("sample").exitProcess(false)
  guidance(yargsAdapter(y, "sample"), data)
  y.command(
    "greet",
    "Greet",
    () => {},
    () => {
      yargsRan = true
    },
  )
  await y.parseAsync()
  expect(yargsRan).toBe(true)
})

it("Should let a custom adapter choose its own command path and return type", () => {
  const { source, add } = project()
  add("timer", 'See {{ GUIDE_REF("clock") }}.')
  add("clock", "Read the time.")
  const read = guidance(
    { command: "tool manual", register: (commands) => (id) => commands.retrieve([id]) },
    catalog(source),
  )
  expect(read("timer")).toContain("`tool manual retrieve clock`")
})

it("Should use an open catalog with an adapter", () => {
  const { source, add } = project()
  add("timer", 'See {{ GUIDE_REF("clock") }}.')
  add("clock", "Time.")
  const guides = openGuides(catalog(source))
  const docs = guidance(argAdapter(arg, "tool"), guides)
  expect(docs(["retrieve", "timer"])).toContain("`tool docs retrieve clock`")
  expect(guides.retrieve("timer")).toContain("`docs retrieve clock`")
})

it("Should trim comma-separated category filters and reject empty comma lists", () => {
  const { source, add } = project()
  add("timer", "Set a countdown.", "recipes")
  add("clock", "Read the time.", "reference")
  const docs = guidance(nativeAdapter("sample"), catalog(source))

  expect(JSON.parse(docs(["list", "-c", "recipes, reference"]))).toStrictEqual([
    { id: "timer", description: "Build a timer" },
    { id: "clock", description: "Build a clock" },
  ])
  expect(() => docs(["list", "-c", ","])).toThrow("Expected a --category value.")
  expect(() => docs(["list", "--category= , "])).toThrow("Expected a --category value.")
})

it("Should count categories safely including prototype property names", () => {
  const { source, add } = project()
  add("init", "Build an instance.", "constructor")
  add("second", "Another one.", "constructor")
  add("timer", "Count down.", "recipes")
  const guides = openGuides(catalog(source))

  expect(guides.categories()).toStrictEqual({ constructor: 2, recipes: 1 })
})

it("Should accept any naming convention for guide IDs and categories and reject unsafe names", () => {
  const { source, add } = project()
  add("createField", 'See {{ GUIDE_REF("use_counter") }}.', "state")
  add("use_counter", "Count.", "MyHooks")
  add("Timer.svelte", "Tick.", "ui_kit")
  const guides = openGuides(catalog(source))

  expect(guides.retrieve("createField")).toContain("`docs retrieve use_counter`")
  expect(guides.search("createField")[0]?.id).toBe("createField")
  expect(guides.list(["MyHooks"])).toStrictEqual([
    { id: "use_counter", description: "Build a use_counter" },
  ])
  expect(guides.categories()).toStrictEqual({ state: 1, MyHooks: 1, ui_kit: 1 })

  for (const bad of ["", "a b", "a,b", "a#b", "a/b", "a\\b", 'a"b', ".hidden", ".."]) {
    const invalid = project()
    invalid.add(bad, "x")
    expect(() => catalog(invalid.source)).toThrow("Invalid name")
    const invalidCategory = project()
    invalidCategory.add("ok", "x", bad)
    expect(() => catalog(invalidCategory.source)).toThrow("Invalid name")
  }
})
