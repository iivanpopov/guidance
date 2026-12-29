import { existsSync, readFileSync, readdirSync } from "node:fs"
import { join } from "node:path"

import type { Catalog, Guide, Dictionary } from "./catalog"
import type { MacroRegistry } from "./macros"
import { renderReferences, retrieveCommand } from "./catalog"
import { chunkMarkdown } from "./chunks"
import { createRenderer } from "./macros"
import { buildBm25Index } from "./rag/bm25"
import { quantizeVectors, STATIC_DIMS, truncateAndNormalize256 } from "./rag/quantize"
import { createStaticEmbedder } from "./rag/static-embedder"

export interface GuideSource {
  id: string
  category: string
  markdown: string
}

type Source = string | readonly GuideSource[]

export interface CatalogOptions {
  macros?: MacroRegistry
}

export interface BuildOptions extends CatalogOptions {
  source?: Source
  minSimilarity?: number
  embedDocuments?: "static" | ((chunks: string[]) => Promise<Array<number[] | Float32Array>>)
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
  const keywords = meta.keywords ?? meta["web-feature-ids"] ?? []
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

const readDictionary = () => {
  const model = new URL("../model/", import.meta.url)
  const words: string[] = JSON.parse(readFileSync(new URL("query-words.json", model), "utf8"))
  return {
    words,
    table: readFileSync(new URL("query-words.i8", model)).toString("base64"),
    scales: readFileSync(new URL("query-words.scale.f32", model)).toString("base64"),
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
    dictionary = readDictionary()
    const embed = createStaticEmbedder(dictionary)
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
      table: new Uint8Array(qTable.buffer).toBase64(),
      scales: new Uint8Array(scales.buffer).toBase64(),
    },
  }
}
