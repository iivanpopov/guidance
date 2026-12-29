import { existsSync, readFileSync, readdirSync } from "node:fs"
import { join } from "node:path"

import type { MacroRegistry } from "../markdown/macros"
import type { Catalog, Guide, Dictionary } from "./catalog"
import { chunkMarkdown } from "../markdown/chunks"
import { createRenderer } from "../markdown/macros"
import { buildBm25Index } from "../rag/bm25"
import {
  assertTableByteLengths,
  quantizeVectors,
  STATIC_DIMS,
  truncateAndNormalize256,
} from "../rag/quantize"
import { createStaticEmbedderFromTables } from "../rag/static-embedder"
import { renderReferences, retrieveCommand } from "./catalog"

export interface GuideSource {
  id: string
  category: string
  markdown: string
}

type Source = string | readonly GuideSource[]

export interface CatalogOptions {
  macros?: MacroRegistry
}

export interface DictionaryInput {
  words: readonly string[]
  table: Int8Array
  scales: Float32Array
}

export interface BuildOptions extends CatalogOptions {
  source?: Source
  minSimilarity?: number
  embedDocuments?:
    | "static"
    | { dictionary: string | DictionaryInput }
    | ((chunks: string[]) => Promise<Array<number[] | Float32Array>>)
}

const isValidName = (value: string) =>
  value.length > 0 && !value.startsWith(".") && !value.includes("..") && !/[\s,#/\\"]/.test(value)
const directories = (path: string) =>
  readdirSync(path, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && !entry.name.startsWith("."))
    .map((entry) => entry.name)
    .toSorted()

const readSource = (source: string) =>
  directories(source).flatMap((category) =>
    directories(join(source, category)).map((id) => ({
      id,
      category,
      markdown: readFileSync(join(source, category, id, "guide.md"), "utf8"),
    })),
  )

const parseGuide = ({ id, category, markdown }: GuideSource) => {
  const file = `${category}/${id}/guide.md`
  if (!isValidName(category) || !isValidName(id)) throw new Error(`Invalid name in ${file}`)
  const text = markdown.replaceAll("\r\n", "\n")
  const match = /^---\n([\s\S]*?)\n---\n([\s\S]*)$/.exec(text)
  if (!match) throw new Error(`Missing YAML frontmatter in ${file}`)
  const meta = Bun.YAML.parse(match[1]) as Record<string, unknown> | null
  if (meta?.draft === "stub") return
  if (meta?.name !== id || typeof meta.description !== "string" || !meta.description.trim()) {
    throw new Error(`Expected name: ${id} and a description in ${file}`)
  }
  const keywords = meta.keywords ?? []
  if (!Array.isArray(keywords) || !keywords.every((term) => typeof term === "string")) {
    throw new Error(`Expected a list of keywords in ${file}`)
  }
  return {
    id,
    category,
    description: meta.description.trim(),
    file,
    body: match[2].trim(),
    keywords,
  }
}

const prepare = (source?: Source, { macros }: CatalogOptions = {}) => {
  const entries = new Map<string, NonNullable<ReturnType<typeof parseGuide>>>()
  const input = source ?? (existsSync("guides") ? "guides" : [])
  for (const item of typeof input === "string" ? readSource(input) : input) {
    const guide = parseGuide(item)
    if (!guide) continue
    if (entries.has(guide.id)) throw new Error(`Duplicate guide ID: ${guide.id}`)
    entries.set(guide.id, guide)
  }
  if (entries.size === 0 && typeof input === "string") throw new Error(`No guides in ${input}`)

  const render = createRenderer(entries, typeof input === "string" ? input : undefined, macros)
  const guides: Guide[] = []
  const chunks = [...entries.values()].flatMap(({ file, keywords, ...guide }) => {
    const { id, category, description } = guide
    guide.body = render({ ...guide, file })
    const markdown = renderReferences(
      guide.body,
      (target) => {
        if (!entries.has(target)) throw new Error(`${id}: unknown guide ${target}`)
        return retrieveCommand("docs", target)
      },
      id,
    )
    const { title, chunks: sections } = chunkMarkdown(markdown)
    if (!title) throw new Error(`Missing H1 in ${file}`)
    guides.push(guide)
    const header = [title, id, category, ...keywords].join(" ")
    return [...sections, `# ${title}\n\n${description}`].map((part) => ({
      id,
      description,
      content: `${header}\n\n${part}`,
      label: [title, ...keywords, part.split("\n", 1)[0], description].join(" "),
    }))
  })
  const index =
    chunks.length > 0
      ? buildBm25Index(
          chunks.map(({ id, description, content }) => ({
            id,
            text: `${description}\n\n${content}`,
          })),
        )
      : null
  return { data: { guides, index }, chunks }
}

export const catalog = (source?: Source, options?: CatalogOptions): Catalog =>
  prepare(source, options).data

const toBase64 = (view: ArrayBufferView) =>
  new Uint8Array(view.buffer, view.byteOffset, view.byteLength).toBase64()

const assertDictionaryWords = (words: unknown): string[] => {
  if (
    !Array.isArray(words) ||
    !words.every((word, i) => typeof word === "string" && (i === 0 || words[i - 1] < word))
  ) {
    throw new Error("Expected dictionary words to be unique strings in sorted order")
  }
  return words
}

const readDictionary = (source?: string) => {
  const model = source ? undefined : new URL("../../model/", import.meta.url)
  const read = (name: string) =>
    source ? readFileSync(join(source, name)) : readFileSync(new URL(name, model))
  const words = assertDictionaryWords(JSON.parse(read("query-words.json").toString("utf8")))
  const tableBytes = read("query-words.i8")
  const scaleBytes = read("query-words.scale.f32")
  assertTableByteLengths(tableBytes.byteLength, scaleBytes.byteLength, words.length)
  const table = new Int8Array(
    tableBytes.buffer.slice(tableBytes.byteOffset, tableBytes.byteOffset + tableBytes.byteLength),
  )
  const scales = new Float32Array(
    scaleBytes.buffer.slice(scaleBytes.byteOffset, scaleBytes.byteOffset + scaleBytes.byteLength),
  )
  return {
    words,
    table,
    scales,
    dictionary: {
      words,
      table: toBase64(table),
      scales: toBase64(scales),
    },
  }
}

const loadDictionary = (input?: string | DictionaryInput) => {
  if (!input || typeof input === "string") return readDictionary(input)
  const words = assertDictionaryWords(input.words)
  assertTableByteLengths(input.table.byteLength, input.scales.byteLength, words.length)
  return {
    words,
    table: input.table,
    scales: input.scales,
    dictionary: {
      words,
      table: toBase64(input.table),
      scales: toBase64(input.scales),
    },
  }
}

export const buildGuides = async ({
  source,
  macros,
  embedDocuments,
  minSimilarity = typeof embedDocuments === "function" ? 0.3 : 0.82,
}: BuildOptions = {}): Promise<Catalog> => {
  if (!Number.isFinite(minSimilarity) || minSimilarity < 0 || minSimilarity > 1) {
    throw new RangeError("minSimilarity must be between 0 and 1")
  }
  const { data, chunks } = prepare(source, { macros })
  if (!embedDocuments || !data.index) return data

  let dictionary: Dictionary | undefined
  let vectors: Array<number[] | Float32Array>
  if (typeof embedDocuments === "function") {
    vectors = await embedDocuments(chunks.map((chunk) => chunk.content))
  } else {
    const loaded = loadDictionary(
      typeof embedDocuments === "object" ? embedDocuments.dictionary : undefined,
    )
    dictionary = loaded.dictionary
    const embed = createStaticEmbedderFromTables(loaded.words, loaded.table, loaded.scales)
    vectors = chunks.map((chunk) => embed(chunk.label))
  }
  if (
    vectors.length !== chunks.length ||
    vectors.some((v) => v.length < STATIC_DIMS || !v.every(Number.isFinite))
  ) {
    throw new Error("Expected a finite embedding of at least 256 dimensions for each chunk")
  }
  const { qTable, scales } = quantizeVectors(vectors.map(truncateAndNormalize256))
  return {
    ...data,
    semantic: {
      minSimilarity,
      dictionary,
      table: toBase64(qTable),
      scales: toBase64(scales),
    },
  }
}
