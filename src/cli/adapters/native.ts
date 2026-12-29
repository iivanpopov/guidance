import type { Catalog } from "../../catalog/catalog"
import type { OpenGuidesOptions } from "../../catalog/guides"
import type { GuidanceAdapter, GuideCommands } from "../commands"
import type { Action } from "./shared"
import { openGuides } from "../../catalog/guides"
import { createCommands, UsageError } from "../commands"
import { helpFor, isAction, rootHelp, splitHelpArgs, wrapUsage } from "./shared"

const parseAction = (action: Action, args: string[]) => {
  let showHelp = false
  let categories: boolean | undefined
  let category: string | undefined
  const positionals: string[] = []

  for (let i = 0; i < args.length; i++) {
    const token = args[i]
    if (token === "--") {
      positionals.push(...args.slice(i + 1))
      break
    }
    if (token === "--help" || token === "-h") {
      showHelp = true
      continue
    }
    if (action === "list") {
      if (token === "--categories") {
        categories = true
        continue
      }
      if (token === "--category" || token === "-c") {
        const next = args[i + 1]
        if (next === undefined || (next.length > 1 && next[0] === "-")) {
          const alias = token === "-c" ? " (alias for --category)" : ""
          throw new UsageError(`option requires argument: ${token}${alias}`)
        }
        category = next
        i++
        continue
      }
      if (token.startsWith("--category=")) {
        category = token.slice("--category=".length)
        continue
      }
    }
    if (token.length > 1 && token[0] === "-") {
      throw new UsageError(`unknown or unexpected option: ${token}`)
    }
    positionals.push(token)
  }

  return { showHelp, categories, category, positionals }
}

export const runNativeCommand = (commands: GuideCommands, command: string, args: string[]) => {
  const [action, ...rest] = splitHelpArgs(args)
  if (!action || action === "--help" || action === "-h") return rootHelp(command)
  try {
    if (!isAction(action)) throw new UsageError(`Unknown command "${action}".`)
    const flags = parseAction(action, rest)
    if (flags.showHelp) return helpFor(command, action)
    if (action === "search") return commands.search(flags.positionals.join(" "))
    if (action === "retrieve") return commands.retrieve(flags.positionals)
    if (flags.positionals.length > 0) throw new UsageError("Unexpected argument for list.")
    return commands.list({ categories: flags.categories, category: flags.category })
  } catch (error) {
    return wrapUsage(error, command, action === "list")
  }
}

export const nativeAdapter = (name: string): GuidanceAdapter<(args: string[]) => string> => {
  const command = `${name} docs`
  return {
    command,
    register: (commands) => (args) => runNativeCommand(commands, command, args),
  }
}

/** Return plain output so any library can mount these commands below its own CLI. */
export const runGuidance = (
  source: Catalog,
  command: string,
  args: string[],
  options?: OpenGuidesOptions,
) => runNativeCommand(createCommands(openGuides(source, options), command), command, args)
