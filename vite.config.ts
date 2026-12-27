import { oxfmt } from "@iivanpopov/oxfmt"
import { oxlint } from "@iivanpopov/oxlint"
import { defineConfig } from "vite-plus"

export default defineConfig({
  pack: {
    entry: ["src/index.ts"],
    unbundle: true,
    format: "esm",
    dts: true,
    clean: true,
    platform: "node",
    fixedExtension: false,
  },
  test: {
    include: ["src/**/*.test.ts", "test/**/*.test.mjs"],
  },
  fmt: oxfmt({ ignorePatterns: ["model/query-words.json"] }),
  lint: oxlint({ vitePlus: true, vitest: true }),
})
