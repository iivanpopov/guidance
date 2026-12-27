import { expect, it } from "vite-plus/test"

import { chunkMarkdown } from "./chunks"

it("Should keep consecutive headings with their first paragraph", () => {
  const { chunks } = chunkMarkdown("# Guide\n\n## Start\n\nSetup.\n\n## Finish\n\nDone.")
  expect(chunks.map((part) => part.trim().split(/\n+/))).toStrictEqual([
    ["# Guide", "## Start", "Setup."],
    ["## Finish", "Done."],
  ])
})

it("Should keep heading-like comments in fenced examples inside the current section", () => {
  const code = "```sh\n# Install packages\npnpm install\n```"
  const { chunks } = chunkMarkdown(`# Setup\n\nFollow these steps.\n\n${code}`)
  expect(chunks).toHaveLength(1)
  expect(chunks[0]).toContain(code)
})

it("Should skip whitespace-only content", () => {
  expect(chunkMarkdown("\n  \n").chunks).toStrictEqual([])
})

it("Should keep nested headings and fenced comments out of the guide title", () => {
  const { title, chunks } = chunkMarkdown("> # Quote\n\n- # Item\n\n~~~sh\n# Comment\n~~~")
  expect(title).toBeUndefined()
  expect(chunks).toHaveLength(1)
})

it("Should separate terms in nested lists and adjacent table cells", () => {
  const { title, chunks } = chunkMarkdown(
    "Guide\n=====\n\n- parent\n  - child\n\n| Key | Value |\n| --- | --- |\n| count | total |",
  )
  expect(title).toBe("Guide")
  expect(chunks[0]).toMatch(/parent\s+child/)
  expect(chunks[0]).toMatch(/count\s+total/)
})
