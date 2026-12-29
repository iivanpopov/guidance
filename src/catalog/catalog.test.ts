import { expect, it } from "vite-plus/test"

import { renderReferences, retrieveCommand } from "./catalog"

it("Should format retrieve command strings", () => {
  expect(retrieveCommand("docs", "timer")).toBe("`docs retrieve timer`")
  expect(retrieveCommand("acme manual", "set-timeout")).toBe("`acme manual retrieve set-timeout`")
})

it("Should replace GUIDE_REF calls in prose using the provided link builder", () => {
  const body = 'See {{ GUIDE_REF("alpha") }} and {{ GUIDE_REF("beta") }}.'
  expect(renderReferences(body, (id) => retrieveCommand("tool docs", id), "start")).toBe(
    "See `tool docs retrieve alpha` and `tool docs retrieve beta`.",
  )
})

it("Should preserve GUIDE_REF examples inside inline code and fenced blocks", () => {
  const body = 'Use `{{ GUIDE_REF("missing") }}`.\n\n```md\n{{ GUIDE_REF("missing") }}\n```'
  expect(renderReferences(body, (id) => retrieveCommand("docs", id), "start")).toBe(body)
})

it("Should reject malformed GUIDE_REF syntax in prose", () => {
  ;["{{ GUIDE_REF(unquoted) }}", "{{ GUIDE_REF() }}", '{{ GUIDE_REF("a" }}'].forEach((bad) => {
    expect(() => renderReferences(bad, (id) => id, "intro")).toThrow("Malformed GUIDE_REF in intro")
  })
})
