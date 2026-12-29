import { cac } from "cac"
import { expect, it, vi } from "vite-plus/test"

import type { GuideCommands } from "../commands"
import { descriptions, UsageError } from "../commands"
import { cacAdapter } from "./cac"

const createCommands = (): GuideCommands => ({
  search: vi.fn<GuideCommands["search"]>((query) => `search:${query}`),
  retrieve: vi.fn<GuideCommands["retrieve"]>((ids) => `retrieve:${ids.join(",")}`),
  list: vi.fn<GuideCommands["list"]>((options = {}) => JSON.stringify(options)),
})

const createCli = (commands: GuideCommands) => {
  const cli = cac("sample")
  cacAdapter(cli).register(commands)
  return cli
}

const captureError = (fn: () => unknown) => {
  try {
    fn()
  } catch (error) {
    return error
  }
}

it("Should expose the command path and print help when no subcommand or help is passed", (context) => {
  const cli = cac("sample")
  const adapter = cacAdapter(cli)
  const commands = createCommands()
  const docs = adapter.register(commands)
  const outputHelp = vi.spyOn(docs, "outputHelp").mockImplementation(() => {})
  context.onTestFinished(() => outputHelp.mockRestore())

  expect(adapter.command).toBe("sample docs")
  ;[[], ["help"]].forEach((args) => {
    cli.parse(["node", "sample", "docs", ...args])
  })
  expect(outputHelp).toHaveBeenCalledTimes(2)
  expect(commands.search).not.toHaveBeenCalled()
  expect(commands.retrieve).not.toHaveBeenCalled()
  expect(commands.list).not.toHaveBeenCalled()
})

it("Should print targeted help via help <command>", (context) => {
  const commands = createCommands()
  const log = vi.spyOn(console, "log").mockImplementation(() => {})
  context.onTestFinished(() => log.mockRestore())

  createCli(commands).parse(["node", "sample", "docs", "help", "search"])
  expect(log).toHaveBeenLastCalledWith(
    `Usage: sample docs search <query...>\n\n${descriptions.search}`,
  )

  createCli(commands).parse(["node", "sample", "docs", "help", "retrieve"])
  expect(log).toHaveBeenLastCalledWith(
    `Usage: sample docs retrieve <id...>\n\n${descriptions.retrieve}`,
  )

  createCli(commands).parse(["node", "sample", "docs", "help", "list"])
  expect(log).toHaveBeenLastCalledWith(
    `Usage: sample docs list [options]\n\n${descriptions.list}\n\nOptions:\n  -c, --category <names>  ${descriptions.category}\n  --categories            ${descriptions.categories}`,
  )
})

it("Should forward search, retrieve, and list commands including double-dash tokens", (context) => {
  const commands = createCommands()
  const log = vi.spyOn(console, "log").mockImplementation(() => {})
  context.onTestFinished(() => log.mockRestore())

  createCli(commands).parse(["node", "sample", "docs", "search", "request", "timeout"])
  expect(commands.search).toHaveBeenLastCalledWith("request timeout")
  expect(log).toHaveBeenLastCalledWith("search:request timeout")

  createCli(commands).parse(["node", "sample", "docs", "search", "--", "--flag", "countdown"])
  expect(commands.search).toHaveBeenLastCalledWith("--flag countdown")

  createCli(commands).parse(["node", "sample", "docs", "search", "--", "--help"])
  expect(log).toHaveBeenLastCalledWith("search:--help")

  createCli(commands).parse(["node", "sample", "docs", "retrieve", "a,b", "c"])
  expect(commands.retrieve).toHaveBeenLastCalledWith(["a,b", "c"])
  expect(log).toHaveBeenLastCalledWith("retrieve:a,b,c")

  createCli(commands).parse(["node", "sample", "docs", "retrieve", "--", "--id"])
  expect(commands.retrieve).toHaveBeenLastCalledWith(["--id"])

  createCli(commands).parse(["node", "sample", "docs", "list"])
  expect(commands.list).toHaveBeenLastCalledWith({ categories: undefined, category: undefined })
  expect(log).toHaveBeenLastCalledWith("{}")

  createCli(commands).parse(["node", "sample", "docs", "list", "--categories"])
  expect(log).toHaveBeenLastCalledWith('{"categories":true}')

  createCli(commands).parse(["node", "sample", "docs", "list", "-c", "cli"])
  expect(log).toHaveBeenLastCalledWith('{"category":"cli"}')

  createCli(commands).parse(["node", "sample", "docs", "list", "--category=cli,auth"])
  expect(log).toHaveBeenLastCalledWith('{"category":"cli,auth"}')
})

it("Should reject unknown commands, misplaced flags, missing -c value, and extra list arguments", () => {
  const commands = createCommands()

  const invalidCases: Array<[string[], string]> = [
    [["docs", "other"], 'Unknown command "other".'],
    [["docs", "search", "--categories"], "unknown or unexpected option: --categories"],
    [["docs", "search", "-c", "cli"], "unknown or unexpected option: --category"],
    [["docs", "retrieve", "--categories"], "unknown or unexpected option: --categories"],
    [["docs", "retrieve", "-c", "cli"], "unknown or unexpected option: --category"],
  ]
  invalidCases.forEach(([args, message]) => {
    const err = captureError(() => createCli(commands).parse(["node", "sample", ...args])) as Error
    expect(err.message).toContain(message)
    expect(err.message).toContain("Run 'sample docs --help' for usage.")
    expect(err.cause).toBeInstanceOf(UsageError)
  })

  // cac throws CACError before invoking our action callback when -c has no value.
  const missingCat = captureError(() =>
    createCli(commands).parse(["node", "sample", "docs", "list", "-c"]),
  ) as Error
  expect(missingCat.message).toContain("value is missing")

  const listErr = captureError(() =>
    createCli(commands).parse(["node", "sample", "docs", "list", "extra"]),
  ) as Error
  expect(listErr.message).toContain("Unexpected argument for list.")
  expect(listErr.message).toContain("-c, --category <names>")
  expect(listErr.cause).toBeInstanceOf(UsageError)
})

it("Should rethrow non-usage errors without wrapping", () => {
  const commands = createCommands()
  const failure = new Error('Unknown guide "missing".')
  vi.mocked(commands.retrieve).mockImplementationOnce(() => {
    throw failure
  })

  expect(
    captureError(() => createCli(commands).parse(["node", "sample", "docs", "retrieve", "x"])),
  ).toBe(failure)
})
