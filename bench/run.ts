import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { gzipSync } from "node:zlib"

import { buildGuides, catalog } from "@iivanpopov/guidance"

import { makeGuides, makeSmallDictionary } from "./fixtures"

const fmtSize = (bytes: number) =>
  bytes >= 1024 * 1024
    ? `${(bytes / 1024 / 1024).toFixed(2)} MB`
    : `${(bytes / 1024).toFixed(1)} KB`

const median = (values: number[]) => {
  const sorted = values.toSorted((a, b) => a - b)
  return sorted[Math.floor(sorted.length / 2)]
}

const p95 = (values: number[]) => {
  const sorted = values.toSorted((a, b) => a - b)
  return sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95))]
}

const tempDir = mkdtempSync(join(tmpdir(), "guidance-bench-"))
mkdirSync(tempDir, { recursive: true })
const workerPath = join(tempDir, "worker.mjs")
const distEntry = join(process.cwd(), "dist/index.js")

// Each CLI call runs in a fresh isolated process: read JSON, execute one command, print RSS.
writeFileSync(
  workerPath,
  `import { readFileSync } from "node:fs"
import { runGuidance } from ${JSON.stringify(distEntry)}

const [file, ...args] = process.argv.slice(2)
const data = JSON.parse(readFileSync(file, "utf8"))
runGuidance(data, "acme docs", args)
console.log(JSON.stringify({ rss: process.memoryUsage().rss }))
`,
)

const runIsolated = (file: string, args: string[], runs: number) => {
  const times: number[] = []
  const rssList: number[] = []
  for (let i = 0; i < runs; i++) {
    const start = performance.now()
    const res = Bun.spawnSync(["bun", workerPath, file, ...args], {
      stdout: "pipe",
      stderr: "pipe",
    })
    times.push(performance.now() - start)
    if (res.exitCode !== 0) {
      throw new Error(new TextDecoder().decode(res.stderr))
    }
    const { rss } = JSON.parse(new TextDecoder().decode(res.stdout).trim()) as { rss: number }
    rssList.push(rss / 1024 / 1024)
  }
  return { medianMs: median(times), p95Ms: p95(times), rssMB: median(rssList) }
}

try {
  const g100 = makeGuides(100)
  const g500 = makeGuides(500)
  const smallDict = makeSmallDictionary()

  const catalogs = [
    { name: "100 guides / BM25 only", data: catalog(g100) },
    {
      name: "100 guides / small custom dict (215 words)",
      data: await buildGuides({
        source: g100,
        embedDocuments: { dictionary: smallDict },
        minSimilarity: 0.5,
      }),
    },
    {
      name: "100 guides / built-in model/ (29,165 words)",
      data: await buildGuides({ source: g100, embedDocuments: "static" }),
    },
    { name: "500 guides / BM25 only", data: catalog(g500) },
    {
      name: "500 guides / built-in model/ (29,165 words)",
      data: await buildGuides({ source: g500, embedDocuments: "static" }),
    },
  ]

  const runs = 7
  const files = catalogs.map((entry, idx) => {
    const file = join(tempDir, `cat-${idx}.json`)
    const json = JSON.stringify(entry.data)
    writeFileSync(file, json)
    return {
      name: entry.name,
      file,
      json: fmtSize(json.length),
      gzip: fmtSize(gzipSync(json).length),
    }
  })

  console.log(
    `## Single-shot CLI benchmark (Bun ${Bun.version}, ${runs} fresh processes per cell)\n`,
  )
  console.log(
    "| Catalog | JSON | gzip | `search` median / p95 | RSS (search) | `retrieve` median | `list` median |",
  )
  console.log("| --- | ---: | ---: | ---: | ---: | ---: | ---: |")
  for (const item of files) {
    const search = runIsolated(item.file, ["search", "timeout", "cancellation"], runs)
    const retrieve = runIsolated(item.file, ["retrieve", "guide-50"], runs)
    const list = runIsolated(item.file, ["list"], runs)
    console.log(
      `| ${item.name} | ${item.json} | ${item.gzip} | ${search.medianMs.toFixed(0)} / ${search.p95Ms.toFixed(0)} ms | ${search.rssMB.toFixed(1)} MB | ${retrieve.medianMs.toFixed(0)} ms | ${list.medianMs.toFixed(0)} ms |`,
    )
  }
} finally {
  rmSync(tempDir, { recursive: true, force: true })
}
