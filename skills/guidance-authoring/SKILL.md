---
name: guidance-authoring
description: Write or review guide.md in projects using @iivanpopov/guidance. Use when adding a guide, updating guidance after an API change, or investigating a missed search result.
---

# Authoring and reviewing guidance for a use case

## What a coding agent sees

Search returns IDs and descriptions. Retrieval returns the Markdown body without its YAML frontmatter. Treat that body as the reader's entire context. Keep the decision, prerequisites, example and essential caveats together in one `guide.md` for people and agents.

Read the host's authoring instructions, catalog builder and a neighboring guide. Trace the task to its implementation, public types and tests. For an update, identify every affected example and incoming reference. For a search miss, reproduce the query against a fresh build and retrieve by ID to distinguish an absent guide from a poor match.

## Authoring guide.md

### 1. YAML frontmatter schema

Identify the source layout before choosing a path.

- **Directory catalog** — resolve the configured root from the build's working directory (default `guides/`). Write `<category>/<id>/guide.md`. Follow the host's naming convention (any non-empty name without whitespace, commas, `#`, quotes, path separators, or leading/double dots).
- **Custom loader** — trace how it constructs `{ id, category, markdown }`. Follow the host's conventions for placement, category, title and source links.

```yaml
---
name: cancel-request
description: Abort an in-flight request when the user cancels a search.
keywords: [fetch, AbortController, signal]
---
```

Match `name` to the unique catalog ID. Preserve it across API renames. Write a description that distinguishes this task from adjacent results. Add optional `keywords` for terms a reader would search for. Use `draft: stub` to exclude an unfinished guide where the host supports drafts.

### 2. Tone and formatting

Start with an H1 and a short explanation of when to choose this approach. If two APIs are easy to confuse, give the deciding condition before the first example. Use the host's required H1 when it maps to an export.

Write concise American English. Use headings that name the task or failure a reader might search for. Put the reason beside each surprising instruction. Reserve strong directives for requirements that affect correctness. Label optional improvements and explain when they help.

### 3. Code snippets

Show the smallest working example with imports, setup and necessary cleanup. Use the project's public API and the correct fence language. For JavaScript and TypeScript, use ES modules.

Explain non-obvious choices where readers will copy them. Mark tunable example values and distinguish them from library defaults. If the host registers a signature macro, use it for API declarations so public types follow the implementation. Keep runnable usage examples inline. Check every snippet against the current implementation and its intended execution environment.

### 4. Implementation steps

Order the steps as the reader will perform them. State the observable outcome of the working path. Prefer existing platform or library behavior when it meets the need.

When alternatives matter, explain which constraint selects each one. For a common mistake, connect the action to its symptom and show the correction. For example, creating a debouncer on every input event gives each event its own timer. Create it once and reuse it across events.

### 5. Fallback strategies

When a required capability may be unavailable, separate the fallback from the main path. State the triggering condition, how to detect it, what still works and what the user loses. Cover relevant differences such as server rendering, permissions or input devices. Verify both paths. If a fallback loses the core behavior, recommend an alternative that preserves it.

### 6. Build-time macros

Use `{{ GUIDE_REF("target-id") }}` for an optional next task. The catalog checks that the target is published and retrieval renders the host's command. If the host converts relative Markdown links, write those links in the source.

Use `{{ INCLUDE("target-id#cleanup") }}` when the reader needs a shared section inline. It inserts the contents under `## Cleanup`, including subheadings. Omit the fragment to insert the body without its YAML and leading H1. Check the expanded headings in the receiving guide. Avoid circular includes.

Keep author notes inside `{# ... #}`. The builder removes them from prose before indexing. Put instructions a reader needs in visible text. Macros and comments in inline or fenced code stay literal. Inspect the host's `macros` option in `catalog(source, options)` or `buildGuides(options)` for project-specific handlers. Check each invocation against its handler. An unregistered name stays literal.

Place links that help choose between sibling APIs before the first snippet. Keep the current task complete even if the reader follows no links. Check references after moving, renaming or withholding a guide.

### 7. Reusing guidance

Keep one source for each task. When several guides share a prerequisite, include the minimum needed to complete each task independently. Put the longer explanation in the guide that owns that decision. Reuse the same Markdown for every output the host generates.

## Self-validation

For a linked Guidance checkout, rebuild the linked package after editing its source so the host loads the current exports. Run the host's example checks and rebuild the catalog. Check each affected published guide through the host CLI or the corresponding methods on `openGuides(data)`.

1. `docs search "<task>"` returns the intended ID for a reader's query. Retry the original query when fixing a miss.
2. `docs retrieve <id>` gives enough context to implement the task without opening another file. Check the examples, fallback conditions and rendered references.
3. `docs list -c <category>` includes the guide. Verify that intentional stubs are absent.
4. If the build generates a handbook, follow its links and compare the examples and generated signatures with the retrieved guide. Check both outputs for unexpanded macros and leaked author notes.

For a review, report each discrepancy with its source location, the incorrect outcome and the smallest correction. Identify any checks you could not run.
