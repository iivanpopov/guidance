import type { GuidanceAdapter } from "../commands"
import { descriptions, UsageError } from "../commands"
import { helpFor, isAction, splitHelpArgs, wrapUsage } from "./shared"

// Accept the host CLI without requiring cac in the public types.
interface CacOptions {
  categories?: boolean
  category?: string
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

  return {
    command,
    register(commands) {
      const docs = cli
        .command("docs [...args]", descriptions.docs)
        .option("-c, --category <names>", descriptions.category)
        .option("--categories", descriptions.categories)

      docs.action((args, options) => {
        const [action, ...rest] = splitHelpArgs(args)
        if (!action || action === "--help" || action === "-h") {
          docs.outputHelp()
          return
        }
        try {
          if (!isAction(action)) throw new UsageError(`Unknown command "${action}".`)
          if (options.help || rest.includes("--help") || rest.includes("-h")) {
            console.log(helpFor(command, action))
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
          console.log(commands.list({ categories: options.categories, category: options.category }))
        } catch (error) {
          wrapUsage(error, command, action === "list")
        }
      })

      return docs
    },
  }
}
