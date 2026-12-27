import type { GuidanceAdapter } from "../commands"
import { descriptions, UsageError } from "../commands"

type ParseArgs = (
  flags: Record<string, StringConstructor | BooleanConstructor | string>,
  options: { argv: string[] },
) => {
  _: string[]
  "--help"?: boolean
  "--category"?: string
  "--categories"?: boolean
}

const helpFlags = { "--help": Boolean, "-h": "--help" }
const listFlags = {
  ...helpFlags,
  "--categories": Boolean,
  "--category": String,
  "-c": "--category",
}

export const argAdapter = (
  parse: ParseArgs,
  name: string,
): GuidanceAdapter<(args: string[]) => string> => {
  const command = `${name} docs`
  const usage = `Usage: ${command}`
  const listOptions = `  -c, --category <names>  ${descriptions.category}
  --categories            ${descriptions.categories}`
  const help = `${usage} [command]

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
        const flags = parse(action === "list" ? listFlags : helpFlags, { argv: rest })
        if (flags["--help"]) {
          if (action === "list") {
            return `${usage} list [options]\n\n${descriptions.list}\n\nOptions:\n${listOptions}`
          }
          const argument = action === "search" ? "query" : "id"
          return `${usage} ${action} <${argument}...>\n\n${descriptions[action]}`
        }
        if (action === "search") return commands.search(flags._.join(" "))
        if (action === "retrieve") return commands.retrieve(flags._)
        if (flags._.length > 0) throw new UsageError("Unexpected argument for list.")
        return commands.list({ categories: flags["--categories"], category: flags["--category"] })
      } catch (error) {
        if (
          !(error instanceof UsageError) &&
          !(error instanceof Error && error.name === "ArgError")
        ) {
          throw error
        }
        const options = action === "list" ? `\n${listOptions}` : ""
        throw new Error(`${error.message}${options}\nRun '${command} --help' for usage.`, {
          cause: error,
        })
      }
    },
  }
}
