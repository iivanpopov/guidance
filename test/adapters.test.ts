import {
  cacAdapter,
  catalog,
  cittyAdapter,
  cleyeAdapter,
  commanderAdapter,
  guidance,
  nativeAdapter,
  yargsAdapter,
} from "@iivanpopov/guidance"
import { cac } from "cac"
import { runCommand } from "citty"
import { cli as cleye, command as cleyeCommand } from "cleye"
import { Command } from "commander"
import { expect, it, vi } from "vite-plus/test"
import yargs from "yargs"

interface SourceGuide {
  id: string
  category: string
  markdown: string
}

const project = () => {
  const source: SourceGuide[] = []
  const add = (id: string, content: string, category = "recipes") => {
    source.push({
      id,
      category,
      markdown: `---\nname: ${id}\ndescription: Build a ${id}\n---\n# ${id}\n\n${content}`,
    })
  }
  return { add, source }
}

;[
  ["search", "set", "countdown"],
  ["retrieve", "clock,timer", "clock"],
  ["list"],
  ["list", "--categories"],
  ["list", "-c", "reference"],
  ["list", "--category=recipes,reference"],
].forEach((args) => {
  it(`Should return the same output across all 6 adapters for ${args.join(" ")}`, async () => {
    const { source, add } = project()
    add("timer", 'Set a countdown. See {{ GUIDE_REF("clock") }}.')
    add("clock", "Read the time.", "reference")
    const data = catalog(source)

    const expected = guidance(nativeAdapter("sample"), data)(args)

    const log = vi.spyOn(console, "log").mockImplementation(() => {})
    try {
      const cli = new Command("sample")
      guidance(commanderAdapter(cli), data)
      cli.parse(["docs", ...args], { from: "user" })
      expect(log).toHaveBeenLastCalledWith(expected)

      const cacCli = cac("sample")
      guidance(cacAdapter(cacCli), data)
      cacCli.parse(["node", "sample", "docs", ...args])
      expect(log).toHaveBeenLastCalledWith(expected)

      await runCommand(guidance(cittyAdapter("sample"), data), { rawArgs: args })
      expect(log).toHaveBeenLastCalledWith(expected)

      await cleye(
        { name: "sample", commands: [guidance(cleyeAdapter(cleyeCommand, "sample"), data)] },
        undefined,
        ["docs", ...args],
      )
      expect(log).toHaveBeenLastCalledWith(expected)

      const y = yargs(["docs", ...args])
        .scriptName("sample")
        .exitProcess(false)
        .fail((message, error) => {
          throw error ?? new Error(message)
        })
      guidance(yargsAdapter(y, "sample"), data)
      await y.parseAsync()
      expect(log).toHaveBeenLastCalledWith(expected)
    } finally {
      log.mockRestore()
    }
  })
})

it("Should keep sibling commands working in host CLIs using commander, cleye, citty, and yargs", async () => {
  const { source, add } = project()
  add("timer", "Set a countdown.")
  const data = catalog(source)

  const cli = new Command("sample")
  const sibling = vi.fn<() => void>()
  cli.command("other").action(sibling)
  guidance(commanderAdapter(cli), data)
  await cli.parseAsync(["other"], { from: "user" })
  expect(sibling).toHaveBeenCalledOnce()

  let cleyeRan = false
  const myCleye = cleyeCommand({ name: "greet", parameters: ["<name>"] }, (argv) => {
    cleyeRan = argv._.name === "Ivan"
  })
  await cleye(
    { name: "sample", commands: [guidance(cleyeAdapter(cleyeCommand, "sample"), data), myCleye] },
    undefined,
    ["greet", "Ivan"],
  )
  expect(cleyeRan).toBe(true)

  let cittyRan = false
  await runCommand(
    {
      meta: { name: "sample" },
      subCommands: {
        docs: guidance(cittyAdapter("sample"), data),
        greet: {
          meta: { name: "greet" },
          run() {
            cittyRan = true
          },
        },
      },
    },
    { rawArgs: ["greet"] },
  )
  expect(cittyRan).toBe(true)

  let yargsRan = false
  const y = yargs(["greet"]).scriptName("sample").exitProcess(false)
  guidance(yargsAdapter(y, "sample"), data)
  y.command(
    "greet",
    "Greet",
    () => {},
    () => {
      yargsRan = true
    },
  )
  await y.parseAsync()
  expect(yargsRan).toBe(true)
})
