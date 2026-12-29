import type { GuidanceAdapter } from "../commands"
import { descriptions } from "../commands"
import { wrapUsage } from "./shared"

// Accept the host yargs instance without requiring yargs in public types.
interface YargsArgs {
  _: Array<string | number>
  query?: string[]
  id?: string[]
  category?: string
  categories?: boolean
}

interface YargsInstance {
  $0?: string
  command: (
    command: string,
    description: string,
    builder?: (yargs: YargsInstance) => YargsInstance,
    handler?: (args: YargsArgs) => void,
  ) => YargsInstance
  positional: (
    key: string,
    options: { type: "string"; array?: boolean; description?: string },
  ) => YargsInstance
  option: (
    key: string,
    options: { alias?: string; type: "string" | "boolean"; description: string },
  ) => YargsInstance
  conflicts: (key: string, value: string) => YargsInstance
  demandCommand: (min: number) => YargsInstance
  strict: () => YargsInstance
}

export const yargsAdapter = <Cli extends YargsInstance>(
  cli: Cli,
  name = cli.$0,
): GuidanceAdapter<Cli> => {
  if (!name) throw new TypeError("Pass a command name to yargsAdapter().")
  const command = `${name} docs`

  return {
    command,
    register(commands) {
      cli.command("docs", descriptions.docs, (docs) =>
        docs
          .command(
            "search <query...>",
            descriptions.search,
            (search) => search.positional("query", { type: "string", array: true }).strict(),
            (args) => {
              try {
                console.log(commands.search((args.query ?? []).join(" ")))
              } catch (error) {
                wrapUsage(error, command)
              }
            },
          )
          .command(
            "retrieve <id...>",
            descriptions.retrieve,
            (retrieve) => retrieve.positional("id", { type: "string", array: true }).strict(),
            (args) => {
              try {
                console.log(commands.retrieve(args.id ?? []))
              } catch (error) {
                wrapUsage(error, command)
              }
            },
          )
          .command(
            "list",
            descriptions.list,
            (list) =>
              list
                .option("category", {
                  alias: "c",
                  type: "string",
                  description: descriptions.category,
                })
                .option("categories", {
                  type: "boolean",
                  description: descriptions.categories,
                })
                .conflicts("categories", "category")
                .strict(),
            (args) => {
              try {
                console.log(commands.list({ categories: args.categories, category: args.category }))
              } catch (error) {
                wrapUsage(error, command, true)
              }
            },
          )
          .demandCommand(1),
      )

      return cli
    },
  }
}
