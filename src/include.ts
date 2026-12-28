// Adapted from GoogleChrome/modern-web-guidance-src (Apache-2.0). See NOTICE.

const slugify = (text: string) =>
  text
    .toLowerCase()
    .replaceAll(/[^\w\s-]/g, "")
    .trim()
    .replaceAll(/\s+/g, "-")

const HEADING_ID = /\s*\{#([\w-]+)\}\s*$/

export const parseFile = (markdown: string) => {
  const body = markdown
    .trim()
    .replace(/^#[ \t]+[^\n]*\n?/, "")
    .trim()

  // Bun reports heading text and depth. Tag candidate headings with their source
  // offsets so we can slice the original Markdown after Bun rejects code and nested headings.
  const tagged = body.replaceAll(
    /^ {0,3}#{1,6}(?=[ \t]|$)/gm,
    (prefix, offset) => `${prefix} @${offset}:`,
  )
  const rendered = Bun.markdown.render(tagged, {
    heading: (text, { level }) => `\0${level} ${text}\0`,
    blockquote: () => "",
    list: () => "",
    html: () => "",
  })
  const headings = []
  for (const [index, line] of rendered.split("\0").entries()) {
    if (index % 2 === 0) continue
    const match = /^(\d) @(\d+):(.*)$/.exec(line)
    if (!match) continue
    const [, depth, offset, title] = match
    const anchor = HEADING_ID.exec(title)
    headings.push({
      depth: Number(depth),
      offset: Number(offset),
      slug: slugify(title.slice(0, anchor?.index)),
      id: anchor?.[1],
    })
  }
  return { body, headings }
}

export const extractSection = ({ body, headings }: ReturnType<typeof parseFile>, id: string) => {
  const start = headings.find((h) => h.depth > 1 && (h.id === id || h.slug === id))
  if (!start) return
  const end = headings.find((h) => h.offset > start.offset && h.depth <= start.depth)
  const newline = body.indexOf("\n", start.offset)
  return newline === -1 ? "" : body.slice(newline + 1, end?.offset).trim()
}
