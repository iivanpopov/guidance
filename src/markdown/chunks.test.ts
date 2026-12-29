// Adapted from GoogleChrome/modern-web-guidance-src (Apache-2.0). See NOTICE.
import { expect, it } from "vite-plus/test"

import { chunkMarkdown } from "./chunks"

it("Should chunk simple Markdown by headings", () => {
  const { title, chunks } = chunkMarkdown(
    "# Heading 1\n\nSome text here.\n\n## Heading 2\n\nMore text.",
  )
  expect(title).toBe("Heading 1")
  expect(chunks).toHaveLength(2)
  expect(chunks[0]).toContain("# Heading 1")
  expect(chunks[0]).toContain("Some text here.")
  expect(chunks[1]).toContain("## Heading 2")
  expect(chunks[1]).toContain("More text.")
})

it("Should skip whitespace-only and empty content", () => {
  expect(chunkMarkdown("").chunks).toStrictEqual([])
  expect(chunkMarkdown("\n  \n").chunks).toStrictEqual([])
})

it("Should keep paragraphs that appear before any heading", () => {
  const { title, chunks } = chunkMarkdown(
    "Intro text.\n\n# First heading\n\nText under first heading.",
  )
  expect(title).toBe("First heading")
  expect(chunks).toHaveLength(2)
  expect(chunks[0]).toContain("Intro text.")
  expect(chunks[1]).toContain("# First heading")
})

it("Should keep consecutive headings with their first paragraph", () => {
  const { chunks } = chunkMarkdown("# Guide\n\n## Start\n\nSetup.\n\n## Finish\n\nDone.")
  expect(chunks.map((part) => part.trim().split(/\n+/))).toStrictEqual([
    ["# Guide", "## Start", "Setup."],
    ["## Finish", "Done."],
  ])
})

it("Should keep trailing heading without body content as a pending chunk", () => {
  const { title, chunks } = chunkMarkdown("# Guide\n\nBody.\n\n## Trailing")
  expect(title).toBe("Guide")
  expect(chunks).toHaveLength(2)
  expect(chunks[1]).toBe("## Trailing")
})

it("Should keep the first H1 as title when multiple H1 headings appear", () => {
  const { title } = chunkMarkdown("# First\n\nOne.\n\n# Second\n\nTwo.")
  expect(title).toBe("First")
})

it("Should keep heading-like comments in fenced examples inside the current section", () => {
  const code = "```sh\n# Install packages\npnpm install\n```"
  const { chunks } = chunkMarkdown(`# Setup\n\nFollow these steps.\n\n${code}`)
  expect(chunks).toHaveLength(1)
  expect(chunks[0]).toContain(code)
})

it("Should keep nested headings and fenced comments out of the guide title", () => {
  const { title, chunks } = chunkMarkdown("> # Quote\n\n- # Item\n\n~~~sh\n# Comment\n~~~")
  expect(title).toBeUndefined()
  expect(chunks).toHaveLength(1)
})

it("Should preserve inline formatting, horizontal rules, links, and images", () => {
  const { chunks } = chunkMarkdown(
    "# Guide\n\nUse **bold**, *italic*, `code`, [link](https://example.com), and ![alt](img.png).\n\n---",
  )
  expect(chunks[0]).toContain("**bold**")
  expect(chunks[0]).toContain("*italic*")
  expect(chunks[0]).toContain("`code`")
  expect(chunks[0]).toContain("[link](https://example.com)")
  expect(chunks[0]).toContain("![alt](img.png)")
  expect(chunks[0]).toContain("---")
})

it("Should separate terms in nested lists and adjacent table cells", () => {
  const { title, chunks } = chunkMarkdown(
    "Guide\n=====\n\n- parent\n  - child\n\n| Key | Value |\n| --- | --- |\n| count | total |",
  )
  expect(title).toBe("Guide")
  expect(chunks[0]).toMatch(/parent\s+child/)
  expect(chunks[0]).toMatch(/count\s+total/)
})

it("Should sanitize NUL bytes so section boundaries are never corrupted", () => {
  const { title, chunks } = chunkMarkdown("# Title\n\nBefore \0## Fake\n\nAfter.")
  expect(title).toBe("Title")
  expect(chunks).toHaveLength(1)
  expect(chunks[0]).toContain("\uFFFD")
})
