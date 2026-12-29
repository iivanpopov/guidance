import { expect, it, vi } from "vite-plus/test"
import yargs from "yargs"

import type { GuideCommands } from "../commands"
import { UsageError } from "../commands"
import { yargsAdapter } from "./yargs"

const createCommands = (): GuideCommands => ({
  search: vi.fn<GuideCommands["search"]>((query) => `search:${query}`),
  retrieve: vi.fn<GuideCommands["retrieve"]>((ids) => `retrieve:${ids.join(",")}`),
  list: vi.fn<GuideCommands["list"]>((options = {}) => JSON.stringify(options)),
})

const makeYargs = (args: string[], commands: GuideCommands, explicitName?: string) => {
  const y = yargs(args)
    .scriptName("sample")
    .exitProcess(false)
    .fail((message, error) => {
      throw error ?? new Error(message)
    })
  const adapter = explicitName ? yargsAdapter(y, explicitName) : yargsAdapter(y)
  adapter.register(commands)
  return { y, adapter }
}

it("Should default command name to cli.$0 and throw when no command name is available", () => {
  const { adapter } = makeYargs(["docs", "list"], createCommands())
  expect(adapter.command).toBe("sample docs")
  expect(() =>
    yargsAdapter({
      command: () => {
        throw new Error("unused")
      },
      positional: () => {
        throw new Error("unused")
      },
      option: () => {
        throw new Error("unused")
      },
      conflicts: () => {
        throw new Error("unused")
      },
      demandCommand: () => {
        throw new Error("unused")
      },
      strict: () => {
        throw new Error("unused")
      },
    }),
  ).toThrow(/Pass a command name/)
})

it("Should wrap UsageError across search, retrieve, and list", () => {
  const commands = createCommands()

  vi.mocked(commands.search).mockImplementationOnce(() => {
    throw new UsageError("Expected a search query.")
  })
  const s = makeYargs(["docs", "search", "q"], commands)
  expect(() => s.y.parseSync()).toThrow(
    "Expected a search query.\nRun 'sample docs --help' for usage.",
  )

  vi.mocked(commands.retrieve).mockImplementationOnce(() => {
    throw new UsageError("Expected a guide ID.")
  })
  const r = makeYargs(["docs", "retrieve", "a"], commands)
  expect(() => r.y.parseSync()).toThrow("Expected a guide ID.\nRun 'sample docs --help' for usage.")

  vi.mocked(commands.list).mockImplementationOnce(() => {
    throw new UsageError("Expected a --category value.")
  })
  const l = makeYargs(["docs", "list", "-c", ","], commands)
  expect(() => l.y.parseSync()).toThrow(/-c, --category <names>/)
})

it("Should enforce demandCommand, strict flags, and conflicting list options", () => {
  const commands = createCommands()
  expect(() => makeYargs(["docs"], commands).y.parseSync()).toThrow(
    /Not enough non-option arguments/,
  )
  expect(() => makeYargs(["docs", "search", "q", "--unknown"], commands).y.parseSync()).toThrow(
    /Unknown argument/,
  )
  expect(() =>
    makeYargs(["docs", "list", "--categories", "-c", "core"], commands).y.parseSync(),
  ).toThrow(/mutually exclusive/)
})
