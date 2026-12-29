import type { GuidanceAdapter, ListOptions } from "../commands"
import { descriptions } from "../commands"

// Accept the host CLI without requiring Commander in the public types.
interface CliOption {
  conflicts: (name: string) => this
}

interface CliCommand<O extends CliOption> {
  name: () => string
  command: (signature: string) => CliCommand<O>
  description: (text: string) => this
  helpCommand: (enabled: boolean) => this
  showHelpAfterError: (message: string) => this
  outputHelp: () => void
  action: (handler: ((args: string[]) => void) | ((options: ListOptions) => void)) => this
  option: (flags: string, description: string) => this
  createOption: (flags: string, description: string) => O
  addOption: (option: O) => this
}

export const commanderAdapter = <O extends CliOption>(
  cli: CliCommand<O>,
): GuidanceAdapter<CliCommand<O>> => {
  const command = `${cli.name()} docs`
  return {
    command,
    register(commands) {
      const docs = cli
        .command("docs")
        .description(descriptions.docs)
        .helpCommand(true)
        .showHelpAfterError(`Run '${command} --help' for usage.`)
        .action(() => docs.outputHelp())

      docs
        .command("search <query...>")
        .description(descriptions.search)
        .action((query: string[]) => console.log(commands.search(query.join(" "))))

      docs
        .command("retrieve <id...>")
        .description(descriptions.retrieve)
        .action((ids: string[]) => console.log(commands.retrieve(ids)))

      docs
        .command("list")
        .description(descriptions.list)
        .option("-c, --category <names>", descriptions.category)
        .addOption(docs.createOption("--categories", descriptions.categories).conflicts("category"))
        .action((options: ListOptions) => console.log(commands.list(options)))

      return docs
    },
  }
}
