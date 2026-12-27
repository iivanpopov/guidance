import type { GuidanceAdapter } from "../commands"
import { descriptions, UsageError } from "../commands"

// Accept the host CLI without requiring cac in the public types.
interface CacOptions {
  categories?: boolean
  category?: string | boolean
  help?: boolean
  "--"?: string[]
}

interface CacCommand {
  option: (rawName: string, description: string) => this
  action: (callback: (args: string[], options: CacOptions) => void) => this
  outputHelp: () => void
}

interface CacCli {
  name: string
  command: (rawName: string, description?: string) => CacCommand
}

export const cacAdapter = (cli: CacCli): GuidanceAdapter<CacCommand> => {
  const command = `${cli.name} docs`
  const listOptions = `  -c, --category <names>  ${descriptions.category}
  --categories            ${descriptions.categories}`
  const helpFor = (action: string) => {
    const usage = `Usage: ${command}`
    if (action === "list") {
      return `${usage} list [options]\n\n${descriptions.list}\n\nOptions:\n${listOptions}`
    }
    const argument = action === "search" ? "query" : "id"
    const description = action === "search" ? descriptions.search : descriptions.retrieve
    return `${usage} ${action} <${argument}...>\n\n${description}`
  }

  return {
    command,
    register(commands) {
      const docs = cli
        .command("docs [...args]", descriptions.docs)
        .option("-c, --category <names>", descriptions.category)
        .option("--categories", descriptions.categories)

      docs.action((args, options) => {
        const [action, ...rest] = args[0] === "help" ? [...args.slice(1), "--help"] : args
        if (!action || action === "--help" || action === "-h") {
          docs.outputHelp()
          return
        }
        try {
          if (action !== "search" && action !== "retrieve" && action !== "list") {
            throw new UsageError(`Unknown command "${action}".`)
          }
          if (options.help || rest.includes("--help") || rest.includes("-h")) {
            console.log(helpFor(action))
            return
          }
          const positionals = [...rest, ...(options["--"] ?? [])]
          if (action === "search" || action === "retrieve") {
            if (options.categories) {
              throw new UsageError("unknown or unexpected option: --categories")
            }
            if (options.category !== undefined) {
              throw new UsageError("unknown or unexpected option: --category")
            }
            console.log(
              action === "search"
                ? commands.search(positionals.join(" "))
                : commands.retrieve(positionals),
            )
            return
          }
          if (positionals.length > 0) throw new UsageError("Unexpected argument for list.")
          if (typeof options.category === "boolean") {
            throw new UsageError("option requires argument: --category")
          }
          console.log(commands.list({ categories: options.categories, category: options.category }))
        } catch (error) {
          if (!(error instanceof UsageError)) throw error
          const extra = action === "list" ? `\n${listOptions}` : ""
          throw new Error(`${error.message}${extra}\nRun '${command} --help' for usage.`, {
            cause: error,
          })
        }
      })

      return docs
    },
  }
}
