import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"

import { expect, it } from "vite-plus/test"

import { buildGuides, catalog } from "./build"
import { openGuides } from "./guides"

const guide = (id: string, body: string) => ({
  id,
  category: "tools",
  markdown: `---\nname: ${id}\ndescription: Use ${id}.\n---\n# ${id}\n\n${body}`,
})

it("Should include a section with its children and resolve references at retrieval", () => {
  const data = catalog([
    guide("start", '{{ INCLUDE("field#input-validation") }}'),
    guide(
      "field",
      [
        "## Input **validation**",
        "Check one input.",
        "### Example",
        "```md\n## Literal heading\n```",
        '{{ INCLUDE("../shared/guide.md#details") }}',
        "## Next",
        "Outside the section.",
      ].join("\n\n"),
    ),
    guide("shared", '## More {#details}\n\nSee {{ GUIDE_REF("field") }}.'),
  ])
  const docs = openGuides(structuredClone(data), { command: "test docs" })
  expect(docs.retrieve("start")).toBe(
    "# start\n\nCheck one input.\n\n### Example\n\n```md\n## Literal heading\n```\n\nSee `test docs retrieve field`.",
  )
  expect(docs.search("validation input").map((hit) => hit.id)).toContain("start")
})

it("Should preserve original Markdown and ignore quoted and nested heading boundaries", () => {
  const section = [
    "> ## Quoted",
    "- Example\n  ## Nested",
    "~~`literal`~~ and [link](./path?a=1&b=2)",
    "~~~ts\n## In code\n~~~",
    "### Child\n\nMore.",
  ].join("\n\n")
  const data = catalog([
    guide("first", '{{ INCLUDE("second#read-input") }}'),
    guide("second", `## Read **input**\n\n${section}\n\n## End\n\nDone.`),
  ])
  expect(data.guides[0].body).toBe(`# first\n\n${section}`)
})

it("Should remove author comments before indexing and preserve literal examples", () => {
  const code = [
    '`{# note #} {{ INCLUDE("nope") }}`',
    '~~~md\n{{ GUIDE_REF("missing") }}\n~~~',
    "```svelte\n{#if ok}{# comment #}{/if}\n```",
  ].join("\n\n")
  const data = catalog([
    guide(
      "intro",
      [
        '{# privateword {{ GUIDE_REF("draft") }} #}',
        "Use {# privateword #} this.",
        "## Details {#anchor}",
        code,
      ].join("\n\n"),
    ),
  ])
  expect(JSON.stringify(data)).not.toContain("privateword")
  expect(openGuides(data).retrieve("intro")).toBe(
    `# intro\n\nUse this.\n\n## Details {#anchor}\n\n${code}`,
  )
})

it("Should scope handlers and parsed includes to one build and index their results", async () => {
  const source = [guide("a", '{{ FORMAT("foo, bar", "a") }}'), guide("b", "Original.")]
  const data = await buildGuides({
    source,
    macros: {
      FORMAT: ([text, name], { id, file }) =>
        `${text} ${name} ${id} ${file} uniqueword\n\n{{ INCLUDE("b") }}`,
    },
  })
  const docs = openGuides(data)
  expect(docs.retrieve("a")).toBe("# a\n\nfoo, bar a a tools/a/guide.md uniqueword\n\nOriginal.")
  expect(docs.search("uniqueword")[0].id).toBe("a")
  expect(openGuides(catalog(source)).retrieve("a")).toContain("{{ FORMAT(")
  expect(catalog([guide("a", '{{ INCLUDE("b") }}'), guide("b", "Fresh.")]).guides[0].body).toBe(
    "# a\n\nFresh.",
  )
})

it("Should reject invalid targets, recursive macros and reserved handlers", () => {
  for (const target of ["unknown", "b#missing", "../secret.md", "/tmp/private.md"]) {
    expect(() => catalog([guide("a", `{{ INCLUDE("${target}") }}`), guide("b", "Title")])).toThrow(
      /INCLUDE/,
    )
  }
  expect(() =>
    catalog([guide("a", '{{ INCLUDE("b") }}'), guide("b", '{{ INCLUDE("a") }}')]),
  ).toThrow(/Recursive/)
  expect(() =>
    catalog([guide("a", "{{ LOOP() }}")], { macros: { LOOP: () => "{{ LOOP() }}" } }),
  ).toThrow(/Recursive/)
  expect(() => catalog([], { macros: { GUIDE_REF: () => "" } })).toThrow(/reserved/)
})

it("Should resolve nested Markdown files within the catalog root only", ({ onTestFinished }) => {
  const base = mkdtempSync(join(tmpdir(), "includes-"))
  onTestFinished(() => rmSync(base, { recursive: true, force: true }))
  const root = join(base, "guides")
  const dir = join(root, "tools", "a")
  mkdirSync(dir, { recursive: true })
  const entry = join(dir, "guide.md")
  writeFileSync(entry, guide("a", '{{ INCLUDE("tools/shared.md") }}').markdown)
  writeFileSync(
    join(root, "tools/shared.md"),
    '---\nprivate: true\n---\n# Shared\n\n{{ INCLUDE("./detail.md#use") }}',
  )
  writeFileSync(join(root, "tools/detail.md"), "## Use\n\nRun once.")
  expect(catalog(root).guides[0].body).toBe("# a\n\nRun once.")
  writeFileSync(join(base, "outside.md"), "Outside.")
  symlinkSync(join(base, "outside.md"), join(root, "outside.md"))
  writeFileSync(entry, guide("a", '{{ INCLUDE("outside.md") }}').markdown)
  expect(() => catalog(root)).toThrow(/Invalid include path/)
})
