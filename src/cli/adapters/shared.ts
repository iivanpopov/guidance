import { descriptions, UsageError } from "../commands"

export type Action = "search" | "retrieve" | "list"

export const isAction = (value: string): value is Action =>
  value === "search" || value === "retrieve" || value === "list"

export const listOptions = `  -c, --category <names>  ${descriptions.category}
  --categories            ${descriptions.categories}`

export const rootHelp = (command: string) => `Usage: ${command} [command]

${descriptions.docs}

Commands:
  search <query...>  ${descriptions.search}
  retrieve <id...>   ${descriptions.retrieve}
  list [options]     ${descriptions.list}

Run '${command} <command> --help' for usage.`

export const helpFor = (command: string, action: Action) => {
  const usage = `Usage: ${command}`
  if (action === "list") {
    return `${usage} list [options]\n\n${descriptions.list}\n\nOptions:\n${listOptions}`
  }
  const argument = action === "search" ? "query" : "id"
  return `${usage} ${action} <${argument}...>\n\n${descriptions[action]}`
}

export const splitHelpArgs = (args: string[]) =>
  args[0] === "help" ? [...args.slice(1), "--help"] : args

export const wrapUsage = (
  error: unknown,
  command: string,
  isList = false,
  isExtraUsageError?: (error: unknown) => boolean,
): never => {
  if (!(error instanceof UsageError) && !isExtraUsageError?.(error)) {
    throw error
  }
  const extra = isList ? `\n${listOptions}` : ""
  throw new Error(`${(error as Error).message}${extra}\nRun '${command} --help' for usage.`, {
    cause: error,
  })
}
