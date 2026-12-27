import type { GuidanceAdapter } from "../commands"
import { descriptions, UsageError } from "../commands"

interface CittyRunContext {
  args: {
    _: string[]
    category?: string
    categories?: boolean
  }
}

interface CittyCommandDef {
  meta: {
    name: string
    description: string
  }
  args?: Record<string, { type: "string" | "boolean"; alias?: string; description: string }>
  subCommands?: Record<string, CittyCommandDef>
  run?: (context: CittyRunContext) => void
}

export const cittyAdapter = (name: string): GuidanceAdapter<CittyCommandDef> => {
  const command = `${name} docs`
  const listOptions = `  -c, --category <names>  ${descriptions.category}
  --categories            ${descriptions.categories}`

  const wrapUsage = (error: unknown, isList = false) => {
    if (!(error instanceof UsageError)) throw error
    const extra = isList ? `\n${listOptions}` : ""
    throw new Error(`${error.message}${extra}\nRun '${command} --help' for usage.`, {
      cause: error,
    })
  }

  return {
    command,
    register: (commands) => ({
      meta: { name: "docs", description: descriptions.docs },
      subCommands: {
        search: {
          meta: { name: "search", description: descriptions.search },
          run(context) {
            try {
              console.log(commands.search(context.args._.join(" ")))
            } catch (error) {
              wrapUsage(error)
            }
          },
        },
        retrieve: {
          meta: { name: "retrieve", description: descriptions.retrieve },
          run(context) {
            try {
              console.log(commands.retrieve(context.args._))
            } catch (error) {
              wrapUsage(error)
            }
          },
        },
        list: {
          meta: { name: "list", description: descriptions.list },
          args: {
            category: { type: "string", alias: "c", description: descriptions.category },
            categories: { type: "boolean", description: descriptions.categories },
          },
          run(context) {
            try {
              if (context.args._.length > 0) throw new UsageError("Unexpected argument for list.")
              console.log(
                commands.list({
                  categories: context.args.categories,
                  category: context.args.category,
                }),
              )
            } catch (error) {
              wrapUsage(error, true)
            }
          },
        },
      },
    }),
  }
}
