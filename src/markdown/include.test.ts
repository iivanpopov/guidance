// Adapted from GoogleChrome/modern-web-guidance-src (Apache-2.0). See NOTICE.
import { expect, it } from "vite-plus/test"

import { extractSection, parseFile, slugify } from "./include"

it("Should slugify heading text by lowercasing, trimming, stripping punctuation, and preserving hyphens", () => {
  expect(slugify("Fallback strategies")).toBe("fallback-strategies")
  expect(slugify("  Foo Bar  ")).toBe("foo-bar")
  expect(slugify("Hello, World!")).toBe("hello-world")
  expect(slugify("multi-word section")).toBe("multi-word-section")
})

it("Should strip the leading H1 heading when parsing a file", () => {
  const parsed = parseFile("# Title\n\nBody content.")
  expect(parsed.body).toBe("Body content.")
  expect(parsed.headings).toStrictEqual([])
})

it("Should extract headings with inline HTML, links, code, setext hard breaks, and spaced anchors", () => {
  const parsed = parseFile(
    [
      "# Formatted Headings",
      "### Foo **bar** <em>baz</em>",
      "UNIQUE_BOLD_HTML",
      "### A [link](https://example.com) here",
      "UNIQUE_LINK",
      "### `code` in heading",
      "UNIQUE_CODE",
      "### `<tag>` literal in code",
      "UNIQUE_CODE_TAG",
      "### *Italic* heading { #renamed }",
      "UNIQUE_RENAMED",
      "Setext Foo  \nBar\n----------",
      "UNIQUE_BR",
      "```md\nFake setext\n---\n```",
      "## After fence",
      "UNIQUE_AFTER",
    ].join("\n\n"),
  )

  expect(extractSection(parsed, "foo-bar-baz")).toBe("UNIQUE_BOLD_HTML")
  expect(extractSection(parsed, "a-link-here")).toBe("UNIQUE_LINK")
  expect(extractSection(parsed, "code-in-heading")).toBe("UNIQUE_CODE")
  expect(extractSection(parsed, "tag-literal-in-code")).toBe("UNIQUE_CODE_TAG")
  expect(extractSection(parsed, "renamed")).toBe("UNIQUE_RENAMED")
  expect(extractSection(parsed, "italic-heading")).toBe("UNIQUE_RENAMED")
  expect(extractSection(parsed, "setext-foo-bar")).toBe("UNIQUE_BR\n\n```md\nFake setext\n---\n```")
  expect(extractSection(parsed, "after-fence")).toBe("UNIQUE_AFTER")
})

it("Should stop at the next heading of equal or shallower depth and return undefined for missing sections", () => {
  const parsed = parseFile(
    [
      "# Doc",
      "## First",
      "First text.",
      "### Child",
      "Child text.",
      "## Second",
      "Second text.",
    ].join("\n\n"),
  )
  expect(extractSection(parsed, "first")).toBe("First text.\n\n### Child\n\nChild text.")
  expect(extractSection(parsed, "missing")).toBeUndefined()
})

it("Should ignore quoted, nested, and fenced heading-like lines", () => {
  const parsed = parseFile(
    [
      "# Doc",
      "## Valid",
      "> ## Quoted",
      "- Item\n  ## Nested",
      "~~~md\n## In code\n~~~",
      "## End",
    ].join("\n\n"),
  )
  expect(parsed.headings.map((h) => h.slug)).toStrictEqual(["valid", "end"])
})

it("Should sanitize NUL bytes before parsing headings", () => {
  const parsed = parseFile("# Doc\n\n## Alpha \0 Beta\n\nText.")
  expect(parsed.body).toContain("\uFFFD")
  expect(parsed.headings).toHaveLength(1)
})
