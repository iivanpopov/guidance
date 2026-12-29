// Adapted from GoogleChrome/modern-web-guidance-src (Apache-2.0). See NOTICE.
import { expect, it } from "vite-plus/test"

import { parseArguments, stripComments, withCodeSpansProtected } from "./macro-parsing"

const cleanComments = (content: string) => withCodeSpansProtected(content, stripComments)

it("Should parse macro arguments respecting quotes, escaped quotes, and commas", () => {
  expect(parseArguments("")).toStrictEqual([])
  expect(parseArguments(`"foo, bar", 'baz', "a\\"b", plain`)).toStrictEqual([
    "foo, bar",
    "baz",
    'a\\"b',
    "plain",
  ])
  expect(parseArguments("  'one' , \"it's\"  ")).toStrictEqual(["one", "it's"])
})

it("Should strip single-line, multi-line, padded, and empty inline comments", () => {
  expect(cleanComments("Before {# this is a comment #} after")).toBe("Before after")
  expect(cleanComments("Before {# line 1\nline 2\nline 3 #} after")).toBe("Before after")
  expect(cleanComments("Hello {#   some comment with spaces   #} world")).toBe("Hello world")
  expect(cleanComments("Hello {##} world")).toBe("Hello world")
})

it("Should strip standalone comment lines and paragraphs without leaving blank lines", () => {
  expect(cleanComments("Paragraph 1\n\n{# standalone comment #}\n\nParagraph 2")).toBe(
    "Paragraph 1\n\nParagraph 2",
  )
  expect(cleanComments("Paragraph 1\n{# standalone comment #}\nParagraph 2")).toBe(
    "Paragraph 1\nParagraph 2",
  )
  expect(cleanComments("Line 1\n{#\nMulti-line\ncomment\n#}\nLine 2")).toBe("Line 1\nLine 2")
})

it("Should normalize whitespace around comments at boundaries, punctuation, lists, and inline code", () => {
  expect(cleanComments("{# leading comment #} Start of text")).toBe("Start of text")
  expect(cleanComments("End of text {# trailing comment #}")).toBe("End of text")
  expect(cleanComments("Hello({# comment #}world)")).toBe("Hello(world)")
  expect(cleanComments("Word{# comment #}, next word")).toBe("Word, next word")
  expect(cleanComments("- Item 1\n- {# item comment #} Item 2\n- Item 3")).toBe(
    "- Item 1\n- Item 2\n- Item 3",
  )
  expect(cleanComments("Start {# comment 1 #} {# comment 2 #} end")).toBe("Start end")
  expect(cleanComments("Done. {# comment #}Next sentence.")).toBe("Done. Next sentence.")
  expect(cleanComments("`code` {# comment #}text")).toBe("`code` text")
  expect(cleanComments("the value {# comment #}. Next")).toBe("the value. Next")
})

it("Should preserve heading anchors, code spans, and unmatched backticks without leaking NUL sentinels", () => {
  expect(cleanComments("### Section Title {#my-heading}")).toBe("### Section Title {#my-heading}")
  expect(cleanComments("### Section Title {#stable-id}\n\nSome text {# note #} more.")).toBe(
    "### Section Title {#stable-id}\n\nSome text more.",
  )
  expect(cleanComments("`{# code #}`\n\n```\n{# fenced #}\n```\n\n{# drop #}")).toBe(
    "`{# code #}`\n\n```\n{# fenced #}\n```\n",
  )
  expect(
    cleanComments("A ` here.\n\n```\nfenced {# keep #}\n```\n\nAnd ` there. {# drop #} End."),
  ).toBe("A ` here.\n\n```\nfenced {# keep #}\n```\n\nAnd ` there. End.")
})
