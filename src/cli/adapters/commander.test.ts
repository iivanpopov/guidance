import { Command } from "commander"
import { expect, it, vi } from "vite-plus/test"

import type { GuideCommands } from "../commands"
import { commanderAdapter } from "./commander"

const createCommands = (): GuideCommands => ({
  search: vi.fn<GuideCommands["search"]>((query) => `search:${query}`),
  retrieve: vi.fn<GuideCommands["retrieve"]>((ids) => `retrieve:${ids.join(",")}`),
  list: vi.fn<GuideCommands["list"]>((options = {}) => JSON.stringify(options)),
})

it("Should print help when docs is invoked without a subcommand", (context) => {
  const cli = new Command("sample")
  const docs = commanderAdapter(cli).register(createCommands())
  const outputHelp = vi.spyOn(docs, "outputHelp").mockImplementation(() => {})
  context.onTestFinished(() => outputHelp.mockRestore())

  cli.parse(["docs"], { from: "user" })
  expect(outputHelp).toHaveBeenCalledOnce()
})

it("Should reject conflicting --categories and --category flags", () => {
  const cli = new Command("sample").exitOverride().configureOutput({
    writeErr: () => {},
    writeOut: () => {},
  })
  commanderAdapter(cli).register(createCommands())

  expect(() =>
    cli.parse(["docs", "list", "--categories", "--category", "core"], { from: "user" }),
  ).toThrow(/cannot be used with/)
})
