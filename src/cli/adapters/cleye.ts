import type { GuidanceAdapter } from "../commands"
import { descriptions, UsageError } from "../commands"
import { helpFor, isAction, splitHelpArgs, wrapUsage } from "./shared"

// Accept the host cleye `command` helper without requiring cleye in public types.
interface CleyeFlags {
  category?: string
  categories?: boolean
  help?: boolean
}

interface CleyeParsed {
  _: string[]
  flags: CleyeFlags
  unknownFlags: Record<string, unknown>
  showHelp: () => void
}

interface CleyeCommandConfig {
  name: string
  parameters: string[]
  flags: {
    category: { type: StringConstructor; alias: string; description: string }
    categories: { type: BooleanConstructor; description: string }
  }
  help: { description: string }
}

type CleyeCommandFactory<Result> = (
  options: CleyeCommandConfig,
  callback: (parsed: CleyeParsed) => void,
) => Result

export const cleyeAdapter = <Result>(
  createCommand: CleyeCommandFactory<Result>,
  name: string,
): GuidanceAdapter<Result> => {
  const command = `${name} docs`

  return {
    command,
    register: (commands) =>
      createCommand(
        {
          name: "docs",
          parameters: ["[args...]"],
          flags: {
            category: { type: String, alias: "c", description: descriptions.category },
            categories: { type: Boolean, description: descriptions.categories },
          },
          help: { description: descriptions.docs },
        },
        (parsed) => {
          const [action, ...rest] = splitHelpArgs(parsed._)
          if (!action || action === "--help" || action === "-h") {
            parsed.showHelp()
            return
          }
          try {
            if (!isAction(action)) throw new UsageError(`Unknown command "${action}".`)
            if (parsed.flags.help || rest.includes("--help") || rest.includes("-h")) {
              console.log(helpFor(command, action))
              return
            }
            const unknown = Object.keys(parsed.unknownFlags)
            if (unknown.length > 0) {
              throw new UsageError(`unknown or unexpected option: --${unknown[0]}`)
            }
            if (action === "search" || action === "retrieve") {
              if (parsed.flags.categories) {
                throw new UsageError("unknown or unexpected option: --categories")
              }
              if (parsed.flags.category !== undefined) {
                throw new UsageError("unknown or unexpected option: --category")
              }
              console.log(
                action === "search" ? commands.search(rest.join(" ")) : commands.retrieve(rest),
              )
              return
            }
            if (rest.length > 0) throw new UsageError("Unexpected argument for list.")
            console.log(
              commands.list({
                categories: parsed.flags.categories,
                category: parsed.flags.category,
              }),
            )
          } catch (error) {
            wrapUsage(error, command, action === "list")
          }
        },
      ),
  }
}
