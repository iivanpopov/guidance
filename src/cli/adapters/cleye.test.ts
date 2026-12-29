import { command as cleyeCommand } from "cleye"
import { expect, it, vi } from "vite-plus/test"

import type { GuideCommands } from "../commands"
import { descriptions, UsageError } from "../commands"
import { cleyeAdapter } from "./cleye"

const createCommands = (): GuideCommands => ({
  search: vi.fn<GuideCommands["search"]>((query) => `search:${query}`),
  retrieve: vi.fn<GuideCommands["retrieve"]>((ids) => `retrieve:${ids.join(",")}`),
  list: vi.fn<GuideCommands["list"]>((options = {}) => JSON.stringify(options)),
})

const register = (commands: GuideCommands) => {
  let handler!: (parsed: {
    _: string[]
    flags: { category?: string; categories?: boolean; help?: boolean }
    unknownFlags: Record<string, unknown>
    showHelp: () => void
  }) => void
  const adapter = cleyeAdapter((config, cb) => {
    handler = cb
    return config
  }, "sample")
  adapter.register(commands)
  return handler
}

const captureError = (fn: () => unknown) => {
  try {
    fn()
  } catch (error) {
    return error
  }
}

it("Should delegate root help to showHelp and print targeted help", (context) => {
  const commands = createCommands()
  const handler = register(commands)
  const showHelp = vi.fn<() => void>()
  const log = vi.spyOn(console, "log").mockImplementation(() => {})
  context.onTestFinished(() => log.mockRestore())

  ;[[], ["--help"], ["-h"], ["help"]].forEach((args) => {
    handler({ _: args, flags: {}, unknownFlags: {}, showHelp })
  })
  expect(showHelp).toHaveBeenCalledTimes(4)

  handler({ _: ["help", "search"], flags: {}, unknownFlags: {}, showHelp })
  expect(log).toHaveBeenLastCalledWith(
    `Usage: sample docs search <query...>\n\n${descriptions.search}`,
  )

  handler({ _: ["list"], flags: { help: true }, unknownFlags: {}, showHelp })
  expect(log).toHaveBeenLastCalledWith(
    `Usage: sample docs list [options]\n\n${descriptions.list}\n\nOptions:\n  -c, --category <names>  ${descriptions.category}\n  --categories            ${descriptions.categories}`,
  )
})

it("Should reject unknown commands, unknown flags, misplaced list flags, and extra list arguments", () => {
  const commands = createCommands()
  const handler = register(commands)
  const showHelp = vi.fn<() => void>()

  const cases: Array<[Parameters<typeof handler>[0], string, boolean]> = [
    [{ _: ["other"], flags: {}, unknownFlags: {}, showHelp }, 'Unknown command "other".', false],
    [
      { _: ["search", "q"], flags: {}, unknownFlags: { foo: true }, showHelp },
      "unknown or unexpected option: --foo",
      false,
    ],
    [
      { _: ["search", "q"], flags: { categories: true }, unknownFlags: {}, showHelp },
      "unknown or unexpected option: --categories",
      false,
    ],
    [
      { _: ["retrieve", "a"], flags: { category: "c" }, unknownFlags: {}, showHelp },
      "unknown or unexpected option: --category",
      false,
    ],
    [
      { _: ["list", "extra"], flags: {}, unknownFlags: {}, showHelp },
      "Unexpected argument for list.",
      true,
    ],
  ]
  cases.forEach(([parsed, message, hasListOptions]) => {
    const err = captureError(() => handler(parsed)) as Error
    expect(err.message).toContain(message)
    expect(err.message).toContain("Run 'sample docs --help' for usage.")
    expect(err.message.includes("-c, --category <names>")).toBe(hasListOptions)
    expect(err.cause).toBeInstanceOf(UsageError)
  })
})

it("Should rethrow non-UsageError errors and integrate with cleye command helper", () => {
  const commands = createCommands()
  const failure = new Error('Unknown guide "missing".')
  vi.mocked(commands.retrieve).mockImplementationOnce(() => {
    throw failure
  })
  const handler = register(commands)
  expect(
    captureError(() =>
      handler({ _: ["retrieve", "x"], flags: {}, unknownFlags: {}, showHelp: vi.fn<() => void>() }),
    ),
  ).toBe(failure)

  const built = cleyeAdapter(cleyeCommand, "sample").register(commands)
  expect(built.options.name).toBe("docs")
})
