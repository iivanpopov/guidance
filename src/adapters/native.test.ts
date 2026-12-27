import { describe, expect, it, vi } from "vite-plus/test"

import type { GuideCommands } from "../commands"
import { descriptions, UsageError } from "../commands"
import { nativeAdapter } from "./native"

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

describe("nativeAdapter", () => {
  it("Should expose the command path and return root help for empty and help arguments", () => {
    const adapter = nativeAdapter("sample")
    const commands = createCommands()
    const run = adapter.register(commands)
    const expected = `Usage: sample docs [command]

${descriptions.docs}

Commands:
  search <query...>  ${descriptions.search}
  retrieve <id...>   ${descriptions.retrieve}
  list [options]     ${descriptions.list}

Run 'sample docs <command> --help' for usage.`

    expect(adapter.command).toBe("sample docs")
    ;[[], ["--help"], ["-h"], ["help"], ["help", "--help"], ["help", "-h"]].forEach((args) => {
      expect(run(args)).toBe(expected)
    })
    expect(commands.search).not.toHaveBeenCalled()
    expect(commands.retrieve).not.toHaveBeenCalled()
    expect(commands.list).not.toHaveBeenCalled()
  })

  it("Should return targeted help for search, retrieve, and list", () => {
    const commands = createCommands()
    const run = nativeAdapter("sample").register(commands)

    const searchHelp = `Usage: sample docs search <query...>\n\n${descriptions.search}`
    const retrieveHelp = `Usage: sample docs retrieve <id...>\n\n${descriptions.retrieve}`
    const listHelp = `Usage: sample docs list [options]\n\n${descriptions.list}\n\nOptions:\n  -c, --category <names>  ${descriptions.category}\n  --categories            ${descriptions.categories}`

    ;[
      ["search", "--help"],
      ["search", "-h"],
      ["help", "search"],
    ].forEach((args) => {
      expect(run(args)).toBe(searchHelp)
    })
    ;[
      ["retrieve", "--help"],
      ["retrieve", "-h"],
      ["help", "retrieve"],
    ].forEach((args) => {
      expect(run(args)).toBe(retrieveHelp)
    })
    ;[
      ["list", "--help"],
      ["list", "-h"],
      ["help", "list"],
    ].forEach((args) => {
      expect(run(args)).toBe(listHelp)
    })
  })

  it("Should forward search queries, retrieve IDs, and list options to commands", () => {
    const commands = createCommands()
    const run = nativeAdapter("sample").register(commands)

    expect(run(["search", "request", "timeout"])).toBe("search:request timeout")
    expect(commands.search).toHaveBeenLastCalledWith("request timeout")

    expect(run(["retrieve", "a,b", "c"])).toBe("retrieve:a,b,c")
    expect(commands.retrieve).toHaveBeenLastCalledWith(["a,b", "c"])

    expect(run(["list"])).toBe("{}")
    expect(commands.list).toHaveBeenLastCalledWith({ categories: undefined, category: undefined })

    expect(run(["list", "--categories"])).toBe('{"categories":true}')
    expect(run(["list", "-c", "cli"])).toBe('{"category":"cli"}')
    expect(run(["list", "--category", "cli"])).toBe('{"category":"cli"}')
    expect(run(["list", "--category=cli,auth"])).toBe('{"category":"cli,auth"}')
    expect(run(["list", "-c", "first", "--category", "second"])).toBe('{"category":"second"}')
  })

  it("Should treat single hyphen and tokens after double hyphen as positional arguments", () => {
    const commands = createCommands()
    const run = nativeAdapter("sample").register(commands)

    expect(run(["search", "-"])).toBe("search:-")
    expect(run(["search", "--", "--help", "-h", "--unknown"])).toBe("search:--help -h --unknown")
    expect(run(["retrieve", "--", "-h"])).toBe("retrieve:-h")
  })

  it("Should reject unknown commands and invalid options with usage hints", () => {
    const commands = createCommands()
    const run = nativeAdapter("sample").register(commands)

    ;[["other"], ["help", "other"]].forEach((args) => {
      expect(() => run(args)).toThrow(
        "Unknown command \"other\".\nRun 'sample docs --help' for usage.",
      )
    })
    ;[
      ["search", "--categories"],
      ["retrieve", "-c"],
      ["list", "--unknown"],
      ["list", "-c=cli"],
    ].forEach((args) => {
      expect(() => run(args)).toThrow("unknown or unexpected option:")
    })

    const missingValueCases: Array<[string[], string]> = [
      [["list", "-c"], "option requires argument: -c (alias for --category)"],
      [["list", "--category"], "option requires argument: --category"],
      [["list", "-c", "--categories"], "option requires argument: -c (alias for --category)"],
      [["list", "--category", "--"], "option requires argument: --category"],
    ]
    missingValueCases.forEach(([args, message]) => {
      expect(() => run(args)).toThrow(message)
    })
  })

  it("Should include list options only for list usage errors and preserve cause", () => {
    const commands = createCommands()
    const run = nativeAdapter("sample").register(commands)

    const listError = captureError(() => run(["list", "--", "extra"]))
    expect(listError).toBeInstanceOf(Error)
    const listErr = listError as Error
    expect(listErr.message).toContain("Unexpected argument for list.")
    expect(listErr.message).toContain("--categories")
    expect(listErr.message).toContain("Run 'sample docs --help' for usage.")
    expect(listErr.cause).toBeInstanceOf(UsageError)

    vi.mocked(commands.search).mockImplementationOnce(() => {
      throw new UsageError("Expected a search query.")
    })
    const searchError = captureError(() => run(["search"]))
    expect(searchError).toBeInstanceOf(Error)
    const searchErr = searchError as Error
    expect(searchErr.message).toBe("Expected a search query.\nRun 'sample docs --help' for usage.")
    expect(searchErr.message).not.toContain("--categories")
    expect(searchErr.cause).toBeInstanceOf(UsageError)
  })

  it("Should rethrow non-usage errors without wrapping", () => {
    const commands = createCommands()
    const failure = new Error('Unknown guide "missing".')
    vi.mocked(commands.retrieve).mockImplementationOnce(() => {
      throw failure
    })
    const run = nativeAdapter("sample").register(commands)

    expect(captureError(() => run(["retrieve", "missing"]))).toBe(failure)
  })
})
