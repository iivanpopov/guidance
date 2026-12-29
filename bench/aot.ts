import { mkdtempSync, rmSync, statSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"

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

const runBin = (bin: string, args: string[], runs: number) => {
  const times: number[] = []
  const rss: number[] = []
  for (let i = 0; i < runs; i++) {
    const start = performance.now()
    const res = Bun.spawnSync([bin, ...args], { stdout: "pipe", stderr: "pipe" })
    times.push(performance.now() - start)
    if (res.exitCode !== 0) {
      throw new Error(new TextDecoder().decode(res.stderr))
    }
    rss.push(Number(new TextDecoder().decode(res.stdout).trim()) / 1024 / 1024)
  }
  return { medianMs: median(times), p95Ms: p95(times), rssMB: median(rss) }
}

const tempDir = mkdtempSync(join(tmpdir(), "guidance-aot-bench-"))
const distEntry = join(process.cwd(), "dist/index.js")
const entryCode = `import { guidance, nativeAdapter } from ${JSON.stringify(distEntry)}
import data from "./guides.js"

const docs = guidance(nativeAdapter("acme"), data)
const [command, ...args] = process.argv.slice(2)
if (command === "docs") docs(args)
console.log(process.memoryUsage().rss)
`

try {
  const g100 = makeGuides(100)
  const g500 = makeGuides(500)
  const smallDict = makeSmallDictionary()
  const runs = 7

  const scenarios = [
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

  console.log(`## Bun ${Bun.version} AOT compiled executable (${runs} fresh runs per cell)\n`)
  console.log(
    "| Catalog | Binary size | `search` median / p95 | RSS (`search`) | `retrieve` median | `list` median |",
  )
  console.log("| --- | ---: | ---: | ---: | ---: | ---: |")

  for (let i = 0; i < scenarios.length; i++) {
    const { name, data } = scenarios[i]
    const entry = join(tempDir, `entry-${i}.mjs`)
    const outfile = join(tempDir, `acme-${i}`)
    writeFileSync(entry, entryCode)
    // oxlint-disable-next-line no-await-in-loop -- Compile each scenario sequentially to keep temp binaries isolated.
    const result = await Bun.build({
      entrypoints: [entry],
      files: { "./guides.js": `export default ${JSON.stringify(data)}\n` },
      minify: true,
      compile: {
        outfile,
        aot: true,
        trim: true,
        functionSource: false,
      },
    })
    if (!result.success) {
      throw new Error(`Build failed for ${name}: ${result.logs.map((l) => l.message).join("\n")}`)
    }
    const size = statSync(outfile).size
    const search = runBin(outfile, ["docs", "search", "timeout", "cancellation"], runs)
    const retrieve = runBin(outfile, ["docs", "retrieve", "guide-50"], runs)
    const list = runBin(outfile, ["docs", "list"], runs)
    console.log(
      `| ${name} | ${fmtSize(size)} | ${search.medianMs.toFixed(1)} / ${search.p95Ms.toFixed(1)} ms | ${search.rssMB.toFixed(1)} MB | ${retrieve.medianMs.toFixed(1)} ms | ${list.medianMs.toFixed(1)} ms |`,
    )
  }
} finally {
  rmSync(tempDir, { recursive: true, force: true })
}
