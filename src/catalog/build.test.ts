import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"

import { expect, it } from "vite-plus/test"

import { quantizeVectors, STATIC_DIMS } from "../rag/quantize"
import { buildGuides, catalog } from "./build"
import { openGuides } from "./guides"

const makeGuide = (id: string, markdown: string, category = "core") => ({
  id,
  category,
  markdown,
})

it("Should omit semantic tables when embedDocuments is not set", async () => {
  const source = [makeGuide("a", "---\nname: a\ndescription: Desc a\n---\n# A\n\nBody.")]
  const built = await buildGuides({ source })
  expect(built).toStrictEqual(catalog(source))
  expect(built).not.toHaveProperty("semantic")
})

it("Should use default minSimilarity 0.3 for custom embedders and 0.82 for static dictionary", async () => {
  const source = [makeGuide("a", "---\nname: a\ndescription: Desc a\n---\n# A\n\nBody.")]
  const custom = await buildGuides({
    source,
    embedDocuments: (chunks) =>
      Promise.resolve(chunks.map(() => new Float32Array(STATIC_DIMS).fill(0.1))),
  })
  const staticCat = await buildGuides({ source, embedDocuments: "static" })
  expect(custom.semantic?.minSimilarity).toBe(0.3)
  expect(staticCat.semantic?.minSimilarity).toBe(0.82)
})

it("Should return an empty catalog when source is empty or default guides folder is missing", async () => {
  const data = await buildGuides({ source: [], embedDocuments: "static" })
  expect(data).toStrictEqual({ guides: [], index: null })
  expect(openGuides(data).search("anything")).toStrictEqual([])

  const prev = process.cwd()
  const temp = mkdtempSync(join(tmpdir(), "no-guides-"))
  try {
    process.chdir(temp)
    expect(catalog()).toStrictEqual({ guides: [], index: null })
  } finally {
    process.chdir(prev)
    rmSync(temp, { recursive: true, force: true })
  }
})

it("Should index YAML keywords, ignore draft stubs, and keep original Markdown", () => {
  const body = "# Set a timer\n\nUse **seconds** or `ms`.\n\n~~~sh\n# Example\n~~~"
  const source = [
    makeGuide(
      "timer",
      `---\nname: timer\ndescription: >-\n  Configure a\n  timer.\nkeywords: [deadline, timeout]\n---\n${body}`,
    ),
    makeGuide("draft", "---\ndraft: stub\n---\n"),
  ]
  const guides = openGuides(catalog(source))
  expect(guides.list()).toStrictEqual([{ id: "timer", description: "Configure a timer." }])
  expect(guides.search("deadline")).toStrictEqual([
    { id: "timer", description: "Configure a timer." },
  ])
  expect(guides.retrieve("timer")).toBe(body)
  expect(() => guides.retrieve("draft")).toThrow("Unknown guide")
})

it("Should accept any safe naming convention for IDs and categories and skip hidden directories", ({
  onTestFinished,
}) => {
  const safe = catalog([
    makeGuide(
      "createField",
      '---\nname: createField\ndescription: Field\n---\n# Field\n\nSee {{ GUIDE_REF("use_counter") }}.',
      "state",
    ),
    makeGuide(
      "use_counter",
      "---\nname: use_counter\ndescription: Counter\n---\n# Counter\n\nTick.",
      "MyHooks",
    ),
    makeGuide(
      "Timer.svelte",
      "---\nname: Timer.svelte\ndescription: Timer\n---\n# Timer\n\nTick.",
      "ui_kit",
    ),
  ])
  const guides = openGuides(safe)
  expect(guides.retrieve("createField")).toContain("`docs retrieve use_counter`")
  expect(guides.list(["MyHooks"])).toStrictEqual([{ id: "use_counter", description: "Counter" }])
  expect(guides.categories()).toStrictEqual({ state: 1, MyHooks: 1, ui_kit: 1 })

  const root = mkdtempSync(join(tmpdir(), "guides-hidden-"))
  onTestFinished(() => rmSync(root, { recursive: true, force: true }))
  mkdirSync(join(root, ".hidden", "x"), { recursive: true })
  mkdirSync(join(root, "core", ".draft"), { recursive: true })
  mkdirSync(join(root, "core", "valid"), { recursive: true })
  writeFileSync(
    join(root, "core", "valid", "guide.md"),
    "---\nname: valid\ndescription: Valid.\n---\n# Valid\n\nBody.",
  )
  expect(catalog(root).guides.map((g) => g.id)).toStrictEqual(["valid"])
})

it("Should reject unsafe guide IDs and category names", () => {
  ;["", "a b", "a,b", "a#b", "a/b", "a\\b", 'a"b', ".hidden", ".."].forEach((bad) => {
    expect(() =>
      catalog([makeGuide(bad, `---\nname: ${bad}\ndescription: Desc\n---\n# H\n\nBody.`)]),
    ).toThrow("Invalid name")
    expect(() =>
      catalog([makeGuide("ok", "---\nname: ok\ndescription: Desc\n---\n# H\n\nBody.", bad)]),
    ).toThrow("Invalid name")
  })
})

it("Should reject invalid frontmatter, duplicate IDs, unresolved references, and missing H1", async () => {
  expect(() => catalog([makeGuide("a", "# No frontmatter")])).toThrow(/Missing YAML frontmatter/)
  expect(() =>
    catalog([makeGuide("a", "---\nname: wrong\ndescription: Desc\n---\n# A\n\nBody.")]),
  ).toThrow(/Expected name: a and a description/)
  expect(() =>
    catalog([makeGuide("a", "---\nname: a\ndescription: '   '\n---\n# A\n\nBody.")]),
  ).toThrow(/Expected name: a and a description/)
  expect(() =>
    catalog([makeGuide("a", "---\nname: a\ndescription: Ok\nkeywords: bad\n---\n# A\n\nBody.")]),
  ).toThrow(/Expected a list of keywords/)
  expect(() =>
    catalog([makeGuide("a", "---\nname: a\ndescription: Ok\nkeywords: [1]\n---\n# A\n\nBody.")]),
  ).toThrow(/Expected a list of keywords/)
  expect(() =>
    catalog([
      makeGuide("a", "---\nname: a\ndescription: First\n---\n# A\n\nOne.", "one"),
      makeGuide("a", "---\nname: a\ndescription: Second\n---\n# A\n\nTwo.", "two"),
    ]),
  ).toThrow("Duplicate guide ID")
  expect(() =>
    catalog([makeGuide("a", "---\nname: a\ndescription: Desc\n---\n~~~sh\n# Comment\n~~~")]),
  ).toThrow("Missing H1")
  await expect(
    buildGuides({
      source: [
        makeGuide("a", '---\nname: a\ndescription: Desc\n---\n# A\n\n{{ GUIDE_REF("missing") }}'),
      ],
    }),
  ).rejects.toThrow("unknown guide missing")
})

const makeCustomDictionary = () => {
  const postgres = new Float32Array(STATIC_DIMS)
  postgres[0] = 1
  const database = new Float32Array(STATIC_DIMS)
  database[0] = 1
  const words = ["database", "postgres"]
  const { qTable, scales } = quantizeVectors([database, postgres], STATIC_DIMS)
  return { words, table: qTable, scales }
}

it("Should build static semantic catalogs using a custom dictionary object or directory", async ({
  onTestFinished,
}) => {
  const dictionary = makeCustomDictionary()
  const source = [
    makeGuide("pg", "---\nname: pg\ndescription: Connect to Postgres\n---\n# Postgres\n\nSetup."),
  ]

  const fromObject = await buildGuides({
    source,
    embedDocuments: { dictionary },
    minSimilarity: 0.5,
  })
  expect(fromObject.semantic?.dictionary?.words).toStrictEqual(dictionary.words)
  expect(openGuides(fromObject).search("database")[0]?.id).toBe("pg")

  const dir = mkdtempSync(join(tmpdir(), "custom-dict-"))
  onTestFinished(() => rmSync(dir, { recursive: true, force: true }))
  writeFileSync(join(dir, "query-words.json"), JSON.stringify(dictionary.words))
  writeFileSync(
    join(dir, "query-words.i8"),
    new Uint8Array(
      dictionary.table.buffer,
      dictionary.table.byteOffset,
      dictionary.table.byteLength,
    ),
  )
  writeFileSync(
    join(dir, "query-words.scale.f32"),
    new Uint8Array(
      dictionary.scales.buffer,
      dictionary.scales.byteOffset,
      dictionary.scales.byteLength,
    ),
  )
  const fromDir = await buildGuides({
    source,
    embedDocuments: { dictionary: dir },
    minSimilarity: 0.5,
  })
  expect(openGuides(fromDir).search("database")[0]?.id).toBe("pg")
})

it("Should reject unsorted dictionary words, duplicate words, and mismatched table lengths", async () => {
  const dictionary = makeCustomDictionary()
  const source = [makeGuide("a", "---\nname: a\ndescription: Desc\n---\n# A\n\nBody.")]

  await expect(
    buildGuides({
      source,
      embedDocuments: { dictionary: { ...dictionary, words: ["postgres", "database"] } },
    }),
  ).rejects.toThrow(/unique strings in sorted order/)
  await expect(
    buildGuides({
      source,
      embedDocuments: { dictionary: { ...dictionary, words: ["alpha", "alpha"] } },
    }),
  ).rejects.toThrow(/unique strings in sorted order/)
  await expect(
    buildGuides({
      source,
      embedDocuments: { dictionary: { ...dictionary, table: new Int8Array(10) } },
    }),
  ).rejects.toThrow(`Expected 2 vectors of ${STATIC_DIMS} dimensions`)
})

it("Should reject invalid minSimilarity, bad embeddings, and propagate embedder failures", async () => {
  await Promise.all(
    [-0.1, 1.1, Number.NaN, Number.POSITIVE_INFINITY].map((minSimilarity) =>
      expect(buildGuides({ source: [], minSimilarity })).rejects.toThrow(RangeError),
    ),
  )

  const source = [makeGuide("a", "---\nname: a\ndescription: Desc a\n---\n# A\n\nBody.")]
  await expect(buildGuides({ source, embedDocuments: () => Promise.resolve([]) })).rejects.toThrow(
    /at least 256 dimensions/,
  )
  await expect(
    buildGuides({ source, embedDocuments: () => Promise.resolve([[0]]) }),
  ).rejects.toThrow(/at least 256 dimensions/)
  await Promise.all(
    [Number.NaN, Number.POSITIVE_INFINITY].map((bad) =>
      expect(
        buildGuides({
          source,
          embedDocuments: (chunks) =>
            Promise.resolve(
              chunks.map(() => {
                const v = new Float32Array(STATIC_DIMS)
                v[0] = bad
                return v
              }),
            ),
        }),
      ).rejects.toThrow(/finite embedding/),
    ),
  )

  const failure = new Error("Document model unavailable")
  await expect(buildGuides({ source, embedDocuments: () => Promise.reject(failure) })).rejects.toBe(
    failure,
  )
})

it("Should reject malformed GUIDE_REF in prose while leaving inline code intact", () => {
  expect(() =>
    catalog([
      makeGuide("a", "---\nname: a\ndescription: Desc\n---\n# A\n\nSee {{ GUIDE_REF(unquoted) }}."),
    ]),
  ).toThrow(/Malformed GUIDE_REF in a/)

  const data = catalog([
    makeGuide(
      "a",
      '---\nname: a\ndescription: Desc\n---\n# A\n\nLiteral `{{ GUIDE_REF("missing") }}`.',
    ),
  ])
  expect(openGuides(data).retrieve("a", "custom docs")).toContain('`{{ GUIDE_REF("missing") }}`')
})
