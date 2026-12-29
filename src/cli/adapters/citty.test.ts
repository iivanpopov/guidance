import { expect, it, vi } from "vite-plus/test"

import type { GuideCommands } from "../commands"
import { UsageError } from "../commands"
import { cittyAdapter } from "./citty"

const createCommands = (): GuideCommands => ({
  search: vi.fn<GuideCommands["search"]>((query) => `search:${query}`),
  retrieve: vi.fn<GuideCommands["retrieve"]>((ids) => `retrieve:${ids.join(",")}`),
  list: vi.fn<GuideCommands["list"]>((options = {}) => JSON.stringify(options)),
})

const captureError = (fn: () => unknown) => {
  try {
    fn()
  } catch (error) {
    return error
  }
}

it("Should wrap UsageError across search, retrieve, and list subcommands", () => {
  const commands = createCommands()
  const def = cittyAdapter("sample").register(commands)
  const subs = def.subCommands!

  vi.mocked(commands.search).mockImplementationOnce(() => {
    throw new UsageError("Expected a search query.")
  })
  const searchErr = captureError(() => subs.search.run!({ args: { _: [] } })) as Error
  expect(searchErr.message).toBe("Expected a search query.\nRun 'sample docs --help' for usage.")
  expect(searchErr.cause).toBeInstanceOf(UsageError)

  vi.mocked(commands.retrieve).mockImplementationOnce(() => {
    throw new UsageError("Expected a guide ID.")
  })
  const retrieveErr = captureError(() => subs.retrieve.run!({ args: { _: [] } })) as Error
  expect(retrieveErr.message).toBe("Expected a guide ID.\nRun 'sample docs --help' for usage.")
  expect(retrieveErr.cause).toBeInstanceOf(UsageError)

  const listErr = captureError(() => subs.list.run!({ args: { _: ["extra"] } })) as Error
  expect(listErr.message).toContain("Unexpected argument for list.")
  expect(listErr.message).toContain("-c, --category <names>")
  expect(listErr.cause).toBeInstanceOf(UsageError)
})

it("Should rethrow non-UsageError errors without wrapping", () => {
  const commands = createCommands()
  const failure = new Error('Unknown guide "missing".')
  vi.mocked(commands.retrieve).mockImplementationOnce(() => {
    throw failure
  })
  const def = cittyAdapter("sample").register(commands)
  expect(captureError(() => def.subCommands!.retrieve.run!({ args: { _: ["missing"] } }))).toBe(
    failure,
  )
})
