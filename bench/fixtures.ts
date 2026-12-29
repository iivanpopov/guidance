import type { DictionaryInput, GuideSource } from "@iivanpopov/guidance"

const CATEGORIES = ["forms", "layout", "performance", "security", "storage"]
const TOPICS = [
  "timeout",
  "validation",
  "cache",
  "dialog",
  "popover",
  "scroll",
  "color",
  "image",
  "fetch",
  "worker",
]

export const makeGuides = (count: number): GuideSource[] =>
  Array.from({ length: count }, (_, i) => {
    const id = `guide-${i}`
    const nextId = `guide-${(i + 1) % count}`
    const category = CATEGORIES[i % CATEGORIES.length]
    const topic = TOPICS[i % TOPICS.length]
    return {
      id,
      category,
      markdown: [
        "---",
        `name: ${id}`,
        `description: Configure ${topic} behavior for scenario ${i}.`,
        `keywords: [${topic}, ${category}, scenario-${i % 20}]`,
        "---",
        `# Handle ${topic} scenario ${i}`,
        "",
        `Use this guide when configuring ${topic} in ${category} modules. See {{ GUIDE_REF("${nextId}") }}.`,
        "",
        "## Setup",
        "",
        "```ts",
        `export const option${i} = { topic: "${topic}", retries: ${(i % 5) + 1} }`,
        "```",
        "",
        "## Common mistakes",
        "",
        `Do not ignore ${topic} cancellation or stale ${category} state after an async update.`,
      ].join("\n"),
    }
  })

export const makeSmallDictionary = (wordCount = 200): DictionaryInput => {
  const words = [
    ...new Set([
      ...TOPICS,
      ...CATEGORIES,
      ...Array.from({ length: wordCount }, (_, i) => `term${String(i).padStart(4, "0")}`),
    ]),
  ].toSorted()
  const dims = 256
  const table = new Int8Array(words.length * dims)
  const scales = new Float32Array(words.length)
  for (let i = 0; i < words.length; i++) {
    table[i * dims + (i % dims)] = 127
    table[i * dims + ((i * 7 + 3) % dims)] = 64
    scales[i] = 1 / 127
  }
  return { words, table, scales }
}
