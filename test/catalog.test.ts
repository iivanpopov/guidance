import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"

import { buildGuides, catalog, openGuides, runGuidance } from "@iivanpopov/guidance"
import { expect, it } from "vite-plus/test"

it("Should build from disk, keep working after deleting sources, and resolve static semantic search after a JSON round trip", async (context) => {
  const root = mkdtempSync(join(tmpdir(), "guides-"))
  context.onTestFinished(() => rmSync(root, { recursive: true, force: true }))
  const path = join(root, "guides")
  expect(() => catalog(path)).toThrow("ENOENT")
  mkdirSync(path)
  expect(() => catalog(path)).toThrow("No guides")

  const jsDir = join(path, "recipes/javascript")
  const colorDir = join(path, "recipes/color")
  mkdirSync(jsDir, { recursive: true })
  mkdirSync(colorDir, { recursive: true })
  writeFileSync(
    join(jsDir, "guide.md"),
    '---\nname: javascript\ndescription: Write JavaScript\n---\n# JavaScript\n\nSee {{ GUIDE_REF("color") }}.',
  )
  writeFileSync(join(jsDir, "expectations.md"), "zzprivategrader")
  writeFileSync(
    join(colorDir, "guide.md"),
    "---\nname: color\ndescription: Pick a shade\n---\n# Color\n\nPick a shade.",
  )

  const built = await buildGuides({ source: path, embedDocuments: "static", minSimilarity: 0.6 })
  const json = JSON.stringify(built)
  const data = JSON.parse(json)
  rmSync(root, { recursive: true, force: true })

  const guides = openGuides(data)
  expect(guides.search("js")[0]?.id).toBe("javascript")
  expect(guides.search("colour")[0]?.id).toBe("color")
  expect(guides.search("zzprivategrader")).toStrictEqual([])
  expect(runGuidance(data, "sample docs", ["retrieve", "javascript"])).toContain(
    "`sample docs retrieve color`",
  )
})
