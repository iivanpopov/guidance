// Adapted from GoogleChrome/modern-web-guidance-src (Apache-2.0). See NOTICE.
import { expect, it } from "vite-plus/test"

import {
  buildBm25Index,
  rankBm25,
  reciprocalRankFusion,
  stemEnglishMinimal,
  tokenize,
} from "./bm25"

const bm25Index = buildBm25Index([
  {
    id: "validation",
    text: "Use :user-invalid to show validation errors after interaction. user-invalid styling.",
  },
  { id: "images", text: "Optimize LCP images with fetchpriority high." },
  { id: "dialogs", text: "Native dialog element with showModal and light dismiss." },
])

it("Should lowercase, keep inner hyphens, drop stopwords, and drop single characters", () => {
  expect(tokenize("Style the :user-invalid state of a Form")).toStrictEqual([
    "style",
    "user-invalid",
    "state",
    "form",
  ])
})

it("Should leave compound terms and plural endings unstemmed for static embedder compatibility", () => {
  expect(tokenize("overscroll-behavior queries backdrops")).toStrictEqual([
    "overscroll-behavior",
    "queries",
    "backdrops",
  ])
})

// Ported from Apache Lucene org.apache.lucene.analysis.en.TestEnglishMinimalStemFilter
it("Should match Lucene TestEnglishMinimalStemFilter test vectors", () => {
  expect(stemEnglishMinimal("queries")).toBe("query")
  expect(stemEnglishMinimal("phrases")).toBe("phrase")
  expect(stemEnglishMinimal("corpus")).toBe("corpus")
  expect(stemEnglishMinimal("stress")).toBe("stress")
  expect(stemEnglishMinimal("kings")).toBe("king")
  expect(stemEnglishMinimal("panels")).toBe("panel")
  expect(stemEnglishMinimal("aerodynamics")).toBe("aerodynamic")
  expect(stemEnglishMinimal("congress")).toBe("congress")
  expect(stemEnglishMinimal("serious")).toBe("serious")
})

it("Should leave words shorter than 3 characters or not ending in s untouched", () => {
  ;["", "a", "is", "as", "us", "js", "dialog"].forEach((word) => {
    expect(stemEnglishMinimal(word)).toBe(word)
  })
})

it("Should handle -es fallthrough and guarded vowel cases", () => {
  ;["trees", "shoes", "alaes", "ies", "aies", "eies"].forEach((word) => {
    expect(stemEnglishMinimal(word)).toBe(word)
  })
  expect(stemEnglishMinimal("styles")).toBe("style")
  expect(stemEnglishMinimal("axes")).toBe("axe")
})

it("Should rank documents with rare literal terms first and omit non-matching documents", () => {
  expect(rankBm25(bm25Index, "form validation user-invalid").map((r) => r.id)).toStrictEqual([
    "validation",
  ])
})

it("Should return an empty list when no query term occurs in the corpus", () => {
  expect(rankBm25(bm25Index, "kubernetes autoscaling")).toStrictEqual([])
})

it("Should return an empty list for empty, stopword-only, or zero-length corpora without NaN", () => {
  expect(rankBm25(bm25Index, "")).toStrictEqual([])
  expect(rankBm25(bm25Index, "the and of to")).toStrictEqual([])
  const stopwordCorpus = buildBm25Index([{ id: "empty", text: "the and of" }])
  expect(rankBm25(stopwordCorpus, "validation")).toStrictEqual([])
})

it("Should respect custom k1 and b parameters", () => {
  const customIndex = buildBm25Index([
    { id: "short", text: "timeout" },
    { id: "long", text: "timeout timeout alpha beta gamma delta epsilon zeta" },
  ])
  expect(rankBm25(customIndex, "timeout", 2, 0)[0].id).toBe("long")
  expect(rankBm25(customIndex, "timeout", 0.5, 1)).toHaveLength(2)
})

it("Should max-pool per id when multiple chunks share a guide id", () => {
  const chunkedIndex = buildBm25Index([
    { id: "scattered", text: "query alpha beta" },
    { id: "scattered", text: "terms gamma delta" },
    { id: "focused", text: "query terms epsilon zeta" },
    { id: "focused", text: "unrelated extra chunk" },
  ])

  const results = rankBm25(chunkedIndex, "query terms")
  expect(results.map((r) => r.id)).toStrictEqual(["focused", "scattered"])
  expect(results[0].score).toBeGreaterThan(results[1].score)
})

it("Should match singular and plural queries in both directions", () => {
  const pluralIndex = buildBm25Index([
    {
      id: "popover-doc",
      text: "Native popover element supports light dismiss and backdrop styling.",
    },
    { id: "dialog-doc", text: "Manage modal dialogs with multiple backdrops." },
  ])

  expect(rankBm25(pluralIndex, "popovers").map((r) => r.id)).toStrictEqual(["popover-doc"])
  expect(rankBm25(pluralIndex, "dialog").map((r) => r.id)).toStrictEqual(["dialog-doc"])

  const pluralResults = rankBm25(pluralIndex, "backdrops").map((r) => r.id)
  expect(pluralResults).toContain("popover-doc")
  expect(pluralResults).toContain("dialog-doc")
  expect(pluralResults).toHaveLength(2)

  const singularResults = rankBm25(pluralIndex, "backdrop").map((r) => r.id)
  expect(singularResults).toContain("popover-doc")
  expect(singularResults).toContain("dialog-doc")
  expect(singularResults).toHaveLength(2)
})

it("Should handle prototype property names safely", () => {
  const protoIndex = buildBm25Index([
    { id: "proto", text: "constructor toString valueOf" },
    { id: "other", text: "plain document" },
  ])
  expect(rankBm25(protoIndex, "constructor toString").map((r) => r.id)).toStrictEqual(["proto"])
  expect(rankBm25(protoIndex, "hasOwnProperty")).toStrictEqual([])
})

it("Should reward documents ranked well in both lists over a single-list winner", () => {
  const fused = reciprocalRankFusion([
    ["a", "b", "c"],
    ["b", "d", "a"],
  ]).map((r) => r.id)
  expect(fused.slice(0, 2)).toStrictEqual(["b", "a"])
  expect([...fused].toSorted()).toStrictEqual(["a", "b", "c", "d"])
})

it("Should support empty rankings and custom k in reciprocalRankFusion", () => {
  expect(reciprocalRankFusion([[], []])).toStrictEqual([])
  const fused = reciprocalRankFusion([["a", "b"]], 1)
  expect(fused[0].score).toBe(0.5)
  expect(fused[1].score).toBe(1 / 3)
})

it("Should throw on an empty corpus", () => {
  expect(() => buildBm25Index([])).toThrow(/no documents/)
})
