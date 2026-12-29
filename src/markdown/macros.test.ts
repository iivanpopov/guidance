// Adapted from GoogleChrome/modern-web-guidance-src (Apache-2.0). See NOTICE.
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"

import { expect, it } from "vite-plus/test"

import { buildGuides, catalog } from "../catalog/build"
import { openGuides } from "../catalog/guides"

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

it("Should normalize consecutive macro and GUIDE_REF spacing to double newlines", () => {
  const macros = {
    FIRST: () => "first block",
    SECOND: () => "second block",
    THIRD: () => "third block",
  }
  ;[
    "{{ FIRST() }}\n{{ SECOND() }}",
    "{{ FIRST() }}\n\n{{ SECOND() }}",
    "{{ FIRST() }}\n\n\n{{ SECOND() }}",
    "{{ FIRST() }}\n\n\n\n{{ SECOND() }}",
    "{{ FIRST() }}  \n  \t  \n  {{ SECOND() }}",
    "{{ FIRST() }}\r\n{{ SECOND() }}",
  ].forEach((input) => {
    expect(catalog([guide("a", input)], { macros }).guides[0].body).toBe(
      "# a\n\nfirst block\n\nsecond block",
    )
  })

  expect(
    catalog([guide("a", "{{ FIRST() }}\n{{ SECOND() }}\n\n\n{{ THIRD() }}")], { macros }).guides[0]
      .body,
  ).toBe("# a\n\nfirst block\n\nsecond block\n\nthird block")

  const docs = openGuides(
    catalog([
      guide("a", '{{ GUIDE_REF("b") }}\n{{ GUIDE_REF("c") }}'),
      guide("b", "B."),
      guide("c", "C."),
    ]),
  )
  expect(docs.retrieve("a")).toBe("# a\n\n`docs retrieve b`\n\n`docs retrieve c`")
})

it("Should preserve spacing around isolated, separated, and inline macros", () => {
  const macros = { FIRST: () => "first block", SECOND: () => "second block" }
  expect(catalog([guide("a", "Before\n{{ FIRST() }}\nAfter")], { macros }).guides[0].body).toBe(
    "# a\n\nBefore\nfirst block\nAfter",
  )
  expect(catalog([guide("a", "Before\n\n{{ FIRST() }}\n\nAfter")], { macros }).guides[0].body).toBe(
    "# a\n\nBefore\n\nfirst block\n\nAfter",
  )
  expect(
    catalog([guide("a", "{{ FIRST() }}\n\nMiddle paragraph\n\n{{ SECOND() }}")], { macros })
      .guides[0].body,
  ).toBe("# a\n\nfirst block\n\nMiddle paragraph\n\nsecond block")
  expect(
    catalog([guide("a", "See {{ FIRST() }} and {{ SECOND() }} inline.")], { macros }).guides[0]
      .body,
  ).toBe("# a\n\nSee first block and second block inline.")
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

it("Should trim included content for inline embedding and strip comments from included guides", () => {
  const data = catalog([
    guide("a", '* prelude {{ INCLUDE("b") }} postlude'),
    guide("b", "Before {# secret #} after."),
  ])
  expect(data.guides[0].body).toBe("# a\n\n* prelude Before after. postlude")
})

it("Should handle repeated whole-file and section includes consistently", () => {
  const data = catalog([
    guide("a", '{{ INCLUDE("b#first") }}\n---\n{{ INCLUDE("b#first") }}\n===\n{{ INCLUDE("b") }}'),
    guide("b", "## First\n\nOne.\n\n## Second\n\nTwo."),
  ])
  expect(data.guides[0].body).toBe(
    "# a\n\nOne.\n---\nOne.\n===\n## First\n\nOne.\n\n## Second\n\nTwo.",
  )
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

it("Should reject invalid targets, empty sections, recursive macros, non-string handlers, and reserved names", () => {
  ;["unknown", "b#missing", "../secret.md", "/tmp/private.md"].forEach((target) => {
    expect(() => catalog([guide("a", `{{ INCLUDE("${target}") }}`), guide("b", "Title")])).toThrow(
      /INCLUDE/,
    )
  })
  expect(() => catalog([guide("a", "{{ INCLUDE() }}")])).toThrow(/expected one INCLUDE target/)
  expect(() =>
    catalog([guide("a", '{{ INCLUDE("b", "c") }}'), guide("b", "B"), guide("c", "C")]),
  ).toThrow(/expected one INCLUDE target/)
  expect(() =>
    catalog([guide("a", '{{ INCLUDE("b#empty") }}'), guide("b", "## Empty\n\n## Next\n\nText.")]),
  ).toThrow(/missing or empty INCLUDE/)
  expect(() =>
    catalog([guide("a", '{{ INCLUDE("b") }}'), guide("b", '{{ INCLUDE("a") }}')]),
  ).toThrow(/Recursive/)
  expect(() =>
    catalog([guide("a", "{{ LOOP() }}")], { macros: { LOOP: () => "{{ LOOP() }}" } }),
  ).toThrow(/Recursive/)
  let n = 0
  expect(() =>
    catalog([guide("a", "{{ DEEP() }}")], {
      macros: { DEEP: () => `level ${++n} {{ DEEP() }}` },
    }),
  ).toThrow(/Recursive/)
  expect(() =>
    catalog([guide("a", "{{ BAD() }}")], {
      macros: { BAD: () => 42 as unknown as string },
    }),
  ).toThrow(TypeError)
  ;["GUIDE_REF", "INCLUDE", "lower", "BAD-NAME"].forEach((name) => {
    expect(() => catalog([], { macros: { [name]: () => "" } })).toThrow(/Invalid or reserved/)
  })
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

  ;["tools/b/guide.md", "tools/file.txt", "tools\\\\detail.md"].forEach((bad) => {
    writeFileSync(entry, guide("a", `{{ INCLUDE("${bad}") }}`).markdown)
    expect(() => catalog(root)).toThrow(/invalid or unknown INCLUDE target/)
  })

  writeFileSync(join(base, "outside.md"), "Outside.")
  symlinkSync(join(base, "outside.md"), join(root, "outside.md"))
  writeFileSync(entry, guide("a", '{{ INCLUDE("outside.md") }}').markdown)
  expect(() => catalog(root)).toThrow(/Invalid include path/)
})
