# @iivanpopov/guidance

AI-first offline documentation CLI for coding agents and LLMs.
Build Markdown guides into an in-memory catalog with Bun 1.5 or later and ship zero runtime dependencies.

An agent searches by task, reads compact JSON results with IDs and descriptions, and retrieves full Markdown only for the guides it needs.

## Install

Install the package with Bun or pnpm.

```sh
bun add -d @iivanpopov/guidance
```

```sh
pnpm add -D @iivanpopov/guidance
```

Catalog builds require Bun 1.5 or later. Compiled executables run without Bun or the source files.

## Guide structure

Place each guide at `guides/<category>/<id>/guide.md`.

```text
guides/
├── configuration/
│   ├── set-timeout/
│   │   └── guide.md
│   └── retry-policy/
│       └── guide.md
└── forms/
    └── validation/
        └── guide.md
```

Use any non-empty name for `<category>` and `<id>` without whitespace, commas, `#`, quotes, path separators, or leading/double dots.
Choose a unique `<id>` across all categories.
The directory loader indexes each published `guide.md`. Other Markdown files contribute only through explicit includes.

### Guide format

Start each `guide.md` file with YAML frontmatter and a level-one heading.

```md
---
name: set-timeout
description: Limit how long a request can wait for a response.
keywords: [timeout, deadline]
---

# Set a request timeout

1. Set the timeout to 500 milliseconds.
2. Send a request to an endpoint that waits one second before it responds.
3. Check that the request ends with a timeout error.
```

| Field         | Required | Purpose                                                |
| ------------- | -------- | ------------------------------------------------------ |
| `name`        | Yes      | Must match the `<id>` directory name.                  |
| `description` | Yes      | Appears in search and list results.                    |
| `keywords`    | No       | Adds extra search terms such as `[timeout, deadline]`. |
| `draft: stub` | No       | Excludes an unfinished guide from the catalog.         |

### Writing a guide

For agent-assisted authoring, use [guidance-authoring](./skills/guidance-authoring/SKILL.md) to write or review guides, update them after API changes, or investigate missed search results.

Write one self-contained guide per task or public API. Start with the decision a reader needs to make.
Put the smallest working example close to the top. Include the imports and explain any constraints that would surprise someone copying it.

The catalog indexes content by heading. Use [task-specific headings](./skills/guidance-authoring/SKILL.md#2-tone-and-formatting) so readers can find a working example or diagnose a likely mistake.

For example, a timeout guide might explain that racing a request against a timer leaves the request running. Show how to pass an abort signal to the request when cancellation matters.
Keep this explanation in the guide so a search for cancellation can find it.

When publishing for people and coding agents, use the same Markdown for both outputs.
Keep type signatures in the source language. Test the examples and observable behavior with the project's existing tools.
Before publishing, search for the task in the built CLI and retrieve the guide by ID to check that it works on its own.

### Link related guides

Reference another guide with `{{ GUIDE_REF("<id>") }}`.

```md
For timeout setup, see {{ GUIDE_REF("set-timeout") }}.
```

The builder checks every target ID during the build. A missing ID stops the build.
At runtime, the link renders as `` `<command> retrieve set-timeout` ``.

### Reuse Markdown at build time

Use `{{ INCLUDE("set-timeout") }}` for a guide body without the YAML header and leading H1.
Use `{{ INCLUDE("set-timeout#cleanup") }}` for the contents of `## Cleanup`, including nested sections.
The section ends at the next heading of equal or higher rank. Use hash headings and append `{#cleanup}` to give a section a stable ID.

Both forms work with directory and in-memory catalogs. Paths like `../set-timeout/guide.md` resolve from the current file in the catalog. Directory builds can also include Markdown fragments inside the catalog root, such as `{{ INCLUDE("./shared.md") }}`. A bare file path starts at the catalog root. Missing or empty targets and recursive includes fail the build.

Put maintainer notes in `{# ... #}`. Guidance removes them before indexing and publishing the body. Inline code and fenced examples preserve literal macros and comments.

### Register a macro

Pass synchronous handlers to `catalog(source, { macros })` or `buildGuides({ source, macros })`. A handler receives its arguments and the current catalog ID and file. It returns Markdown for the builder to expand and index.

```ts
import { catalog } from "@iivanpopov/guidance"

const data = catalog("guides", {
  macros: {
    PACKAGE: () => "@acme/ui",
    EDIT: (_, { file }) => `[Edit](https://github.com/acme/ui/edit/main/guides/${file})`,
  },
})
```

Call these handlers in prose with `{{ PACKAGE() }}` or `{{ EDIT() }}`. The registry belongs to this build. `INCLUDE` and `GUIDE_REF` are reserved. Unknown macro names stay literal.

## Quick start

Pass Markdown strings to `catalog()` to test search without files.

```js
import { catalog, openGuides } from "@iivanpopov/guidance"

const markdown = `---
name: set-timeout
description: Limit request duration.
---

# Set a timeout`

const data = catalog([{ category: "configuration", id: "set-timeout", markdown }])

console.log(openGuides(data).search("request timeout"))
```

## Bundle a standalone CLI

Embed the catalog in a compiled Bun executable as a virtual JavaScript module.

1. Save the build script as `build.mjs`.

   ```js
   import { catalog } from "@iivanpopov/guidance"

   const files = { "./guides.js": `export default ${JSON.stringify(catalog())}\n` }
   const compile = { outfile: "./acme", aot: true, trim: true, functionSource: false }

   await Bun.build({ entrypoints: ["./acme.mjs"], files, compile })
   ```

2. Save the CLI entry point as `acme.mjs`.

   ```js
   import { guidance, nativeAdapter } from "@iivanpopov/guidance"

   import data from "./guides.js"

   const docs = guidance(nativeAdapter("acme"), data)
   const [command, ...args] = process.argv.slice(2)
   if (command === "docs") console.log(docs(args))
   ```

3. Run `bun build.mjs`.
4. Run `./acme docs search "request timeout"`. Expect the ID `set-timeout`.

| Command                              | Output                               |
| ------------------------------------ | ------------------------------------ |
| `acme docs search "request timeout"` | Guide IDs and descriptions in JSON   |
| `acme docs retrieve set-timeout`     | Markdown body without YAML metadata  |
| `acme docs list --categories`        | Guide counts by category in JSON     |
| `acme docs list -c configuration`    | Guides in the configuration category |

Call `catalog()` to read `guides/` under the current working directory.
If `guides/` does not exist, `catalog()` returns an empty catalog.
Call `catalog("./guides")` to require the directory. An existing directory must contain at least one complete guide.

For agent instructions in `AGENTS.md`, add one line for your CLI.

> For Acme tasks, search with `acme docs search "<short English task>"`. If you know the ID, run `acme docs retrieve <id>`.

## CLI adapters

Call `guidance(adapter, data)` with an adapter and a catalog. You can also pass the return value of `openGuides()`.

### nativeAdapter

Pass the executable name to `nativeAdapter(name)` to use the built-in zero-dependency parser and command router.
`docs(args)` receives the arguments after `acme docs` and returns the output string.
This adapter avoids `node:util` and `Bun.argv` so Bun AOT `--trim` keeps the executable small.

### cacAdapter

Install `cac` with `pnpm add cac`. Pass your `cac` instance to `cacAdapter(cli)` before you call `cli.parse()`.

```js
import { cacAdapter, guidance } from "@iivanpopov/guidance"
import { cac } from "cac"

import data from "./guides.js"

const cli = cac("acme")
guidance(cacAdapter(cli), data)
cli.help()
cli.parse()
```

### cleyeAdapter

Install `cleye` with `pnpm add cleye`. Pass `command` and the executable name to `cleyeAdapter(command, "acme")`.
Add the returned command to your `commands` array in `cli()`.

```js
import { cleyeAdapter, guidance } from "@iivanpopov/guidance"
import { cli, command } from "cleye"

import data from "./guides.js"

const docs = guidance(cleyeAdapter(command, "acme"), data)
cli({ name: "acme", commands: [docs] })
```

### cittyAdapter

Install `citty` with `pnpm add citty`. Pass the executable name to `cittyAdapter("acme")`.
Mount the returned command under `subCommands.docs` in `defineCommand()`.

```js
import { cittyAdapter, guidance } from "@iivanpopov/guidance"
import { defineCommand, runMain } from "citty"

import data from "./guides.js"

const main = defineCommand({
  meta: { name: "acme" },
  subCommands: {
    docs: guidance(cittyAdapter("acme"), data),
  },
})

runMain(main)
```

### yargsAdapter

Install `yargs` with `pnpm add yargs`. Pass your `yargs` instance to `yargsAdapter(cli, "acme")` before you call `cli.parse()`.

```js
import { guidance, yargsAdapter } from "@iivanpopov/guidance"
import yargs from "yargs"
import { hideBin } from "yargs/helpers"

import data from "./guides.js"

const cli = yargs(hideBin(process.argv)).scriptName("acme")
guidance(yargsAdapter(cli, "acme"), data)
cli.parse()
```

### commanderAdapter

Install `commander` with `pnpm add commander`. Register the `docs` subcommand before you call `cli.parse()`.

```js
import { commanderAdapter, guidance } from "@iivanpopov/guidance"
import { Command } from "commander"

import data from "./guides.js"

const cli = new Command("acme")
guidance(commanderAdapter(cli), data)
cli.parse()
```

### Custom adapter

Implement `GuidanceAdapter<Result>` for another parser.
Set `command` to the command path used in rendered guide links.
In `register`, connect your parser to `search(query)`, `retrieve(ids)`, and `list(options)`.

```ts
import type { GuidanceAdapter, GuideCommands } from "@iivanpopov/guidance"
import { guidance } from "@iivanpopov/guidance"

import data from "./guides.js"

const adapter: GuidanceAdapter<GuideCommands> = {
  command: "acme manual",
  register: (commands) => commands,
}

const manual = guidance(adapter, data)
console.log(manual.retrieve(["set-timeout"]))
```

### Direct access

Call `openGuides(data, { command: "acme docs" })` to use `list(categories?)`, `categories()`, `search(query)`, and `retrieve(id)`.
Call `runGuidance(data, "acme docs", args)` to run raw arguments without an adapter.

## Search

The default catalog stores the guide text and a BM25 index.
BM25 ranks each guide by its best matching section and returns up to ten results.
The default build omits embeddings and the static dictionary.

### Semantic search

Use `buildGuides()` to add hybrid search with document vectors.

```js
import { buildGuides } from "@iivanpopov/guidance"

const data = await buildGuides({ source: "guides", embedDocuments: "static" })
const files = { "./guides.js": `export default ${JSON.stringify(data)}\n` }
```

The first search decodes the vectors in memory. Listing and reading guides skip vector decoding.

Pass `{ dictionary: "./my-model" }` as `embedDocuments` to use a custom directory with `query-words.json`, `query-words.i8`, and `query-words.scale.f32`.
You can also pass `{ dictionary: { words, table, scales } }` with `Int8Array` and `Float32Array` values from memory (`DictionaryInput`).
The builder checks that `words` contains unique strings in sorted order and that the table and scale byte lengths match `words.length`.

For custom embeddings, pass a function as `embedDocuments` and pass a matching `embedQuery` to `openGuides(data, { embedQuery })`.
Return one vector per chunk in input order with at least 256 finite numbers per vector.
The builder normalizes the first 256 values and stores them as 8-bit signed integers.
Without `embedQuery`, a catalog with custom vectors uses BM25.

The default `minSimilarity` is `0.82` for the static dictionary and `0.3` for custom vectors.
When the best cosine score meets `minSimilarity`, reciprocal rank fusion combines both rankings.
Below that threshold, search returns BM25 results.

## Development

Use the tool versions in [mise.toml](mise.toml). Run these commands from the package root.

| Command          | Purpose                                     |
| ---------------- | ------------------------------------------- |
| `pnpm install`   | Install dependencies and enable Lefthook.   |
| `pnpm check`     | Check formatting and lint rules.            |
| `pnpm typecheck` | Check TypeScript types.                     |
| `pnpm test`      | Build the package and run Vitest under Bun. |
| `pnpm changeset` | Add a changeset for a pull request.         |

## Dictionary

The [model/](model) directory contains 29,165 English terms and their 256-dimensional vectors.
Keep the vocabulary, vectors, and scales together because each row shares the same index across all three files.
Pass a custom dictionary folder or `DictionaryInput` through `embedDocuments: { dictionary }` when your guides use a different domain.

## License

This package includes code and query tables from [Modern Web Guidance](https://github.com/GoogleChrome/modern-web-guidance-src/tree/c51a67c728c91a5ae30a541af1c99cfc36ed8673).
See [LICENSE](LICENSE) and [NOTICE](NOTICE) for Apache 2.0 terms and attribution.
