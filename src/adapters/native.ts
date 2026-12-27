import type { GuidanceAdapter } from "../commands"
import { descriptions, UsageError } from "../commands"

type Action = "search" | "retrieve" | "list"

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

const helpFor = (command: string, action: Action, listOptions: string) => {
  const usage = `Usage: ${command}`
  if (action === "list") {
    return `${usage} list [options]\n\n${descriptions.list}\n\nOptions:\n${listOptions}`
  }
  const argument = action === "search" ? "query" : "id"
  const description = action === "search" ? descriptions.search : descriptions.retrieve
  return `${usage} ${action} <${argument}...>\n\n${description}`
}

export const nativeAdapter = (name: string): GuidanceAdapter<(args: string[]) => string> => {
  const command = `${name} docs`
  const listOptions = `  -c, --category <names>  ${descriptions.category}
  --categories            ${descriptions.categories}`
  const help = `Usage: ${command} [command]

${descriptions.docs}

Commands:
  search <query...>  ${descriptions.search}
  retrieve <id...>   ${descriptions.retrieve}
  list [options]     ${descriptions.list}

Run '${command} <command> --help' for usage.`

  return {
    command,
    register: (commands) => (args) => {
      const [action, ...rest] = args[0] === "help" ? [...args.slice(1), "--help"] : args
      if (!action || action === "--help" || action === "-h") return help
      try {
        if (action !== "search" && action !== "retrieve" && action !== "list") {
          throw new UsageError(`Unknown command "${action}".`)
        }
        const flags = parseAction(action, rest)
        if (flags.showHelp) return helpFor(command, action, listOptions)
        if (action === "search") return commands.search(flags.positionals.join(" "))
        if (action === "retrieve") return commands.retrieve(flags.positionals)
        if (flags.positionals.length > 0) throw new UsageError("Unexpected argument for list.")
        return commands.list({ categories: flags.categories, category: flags.category })
      } catch (error) {
        if (!(error instanceof UsageError)) throw error
        const options = action === "list" ? `\n${listOptions}` : ""
        throw new Error(`${error.message}${options}\nRun '${command} --help' for usage.`, {
          cause: error,
        })
      }
    },
  }
}
