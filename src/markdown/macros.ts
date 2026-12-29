// Adapted from GoogleChrome/modern-web-guidance-src (Apache-2.0). See NOTICE.
import { readFileSync, realpathSync } from "node:fs"
import { basename, isAbsolute, posix, relative, resolve } from "node:path"

import { extractSection, parseFile } from "./include"
import {
  CONSECUTIVE_MACRO_PATTERN,
  MACRO_PATTERN,
  parseArguments,
  stripComments,
  withCodeSpansProtected,
} from "./macro-parsing"

export interface MacroContext {
  id: string
  file: string
}

export type MacroHandler = (args: string[], context: MacroContext) => string
export type MacroRegistry = Readonly<Record<string, MacroHandler>>

interface Document extends MacroContext {
  body: string
}

const clean = (body: string) => withCodeSpansProtected(body, stripComments).trim()

const readFragment = (root: string | undefined, file: string, caller: string) => {
  if (
    !root ||
    !file.endsWith(".md") ||
    file.startsWith("../") ||
    isAbsolute(file) ||
    file.includes("\\") ||
    posix.basename(file) === "guide.md"
  ) {
    throw new Error(`${caller}: invalid or unknown INCLUDE target "${file}"`)
  }
  const base = realpathSync(root)
  const path = realpathSync(resolve(base, file))
  const local = relative(base, path)
  if (
    isAbsolute(local) ||
    local.startsWith("..") ||
    !path.endsWith(".md") ||
    basename(path) === "guide.md"
  ) {
    throw new Error(`Invalid include path: ${file}`)
  }
  return readFileSync(path, "utf8")
    .replaceAll("\r\n", "\n")
    .replace(/^---\n[\s\S]*?\n---\n/, "")
}

export const createRenderer = (
  entries: ReadonlyMap<string, Document>,
  root?: string,
  macros: MacroRegistry = {},
) => {
  const files = new Map([...entries.values()].map((entry) => [entry.file, entry]))
  const parsed = new Map<string, ReturnType<typeof parseFile>>()
  const handlers = new Map(Object.entries(macros))
  for (const name of handlers.keys()) {
    if (!/^[A-Z_]+$/.test(name) || name === "INCLUDE" || name === "GUIDE_REF") {
      throw new Error(`Invalid or reserved macro name: ${name}`)
    }
  }

  const include = (target: string, caller: MacroContext) => {
    const [path, section] = target.split("#")
    const file =
      entries.get(path)?.file ??
      posix.normalize(
        path.startsWith("./") || path.startsWith("../")
          ? posix.join(posix.dirname(caller.file), path)
          : path,
      )
    const guide = files.get(file)
    let source = parsed.get(file)
    if (!source) {
      const markdown = guide?.body ?? readFragment(root, file, caller.file)
      source = parseFile(clean(markdown))
      parsed.set(file, source)
    }
    const body = section ? extractSection(source, section) : source.body
    if (!body) throw new Error(`${caller.file}: missing or empty INCLUDE target "${target}"`)
    return { id: guide?.id ?? caller.id, file, body }
  }

  const render = ({ id, file, body }: Document, stack: string[]): string =>
    withCodeSpansProtected(body, (masked) => {
      const normalized = masked.replace(CONSECUTIVE_MACRO_PATTERN, "$1\n\n")
      return normalized.replace(MACRO_PATTERN, (match, name: string, raw: string) => {
        const handler = handlers.get(name)
        if (name !== "INCLUDE" && !handler) return match
        const args = parseArguments(raw)
        const key = `${file}: ${match}`
        if (stack.includes(key) || stack.length >= 64) {
          throw new Error(`Recursive macro expansion: ${[...stack, key].join(" -> ")}`)
        }
        const context = { id, file }
        if (handler) {
          const result = handler(args, context)
          if (typeof result !== "string") throw new TypeError(`${key} must return Markdown`)
          return render({ id, file, body: clean(result) }, [...stack, key])
        }
        if (args.length !== 1 || !args[0]) throw new Error(`${file}: expected one INCLUDE target`)
        return render(include(args[0], context), [...stack, key])
      })
    })

  return (guide: Document) => render({ ...guide, body: clean(guide.body) }, []).trim()
}
