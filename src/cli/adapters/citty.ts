import type { GuidanceAdapter } from "../commands"
import { descriptions, UsageError } from "../commands"
import { wrapUsage } from "./shared"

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
              wrapUsage(error, command)
            }
          },
        },
        retrieve: {
          meta: { name: "retrieve", description: descriptions.retrieve },
          run(context) {
            try {
              console.log(commands.retrieve(context.args._))
            } catch (error) {
              wrapUsage(error, command)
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
              wrapUsage(error, command, true)
            }
          },
        },
      },
    }),
  }
}
