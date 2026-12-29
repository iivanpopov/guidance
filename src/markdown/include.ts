// Adapted from GoogleChrome/modern-web-guidance-src (Apache-2.0). See NOTICE.

export const slugify = (text: string) =>
  text
    .toLowerCase()
    .replaceAll(/[^\w\s-]/g, "")
    .trim()
    .replaceAll(/\s+/g, "-")

const HEADING_ID = /\s*\{\s*#([\w-]+)\s*\}\s*$/
const ATX_HEADING = /^ {0,3}#{1,6}(?=[ \t]|$)/
const SETEXT_UNDERLINE = /^ {0,3}(=+|-+)[ \t]*$/
const FENCE_OPEN = /^ {0,3}(`{3,}|~{3,})/

// Strip inline HTML tags while preserving code span contents wrapped in \u0001.
// oxlint-disable-next-line no-control-regex -- \u0001 delimits temporary codespan text.
const STRIP_INLINE_HTML = /\u0001([^\u0001]*)\u0001|<\/?[a-zA-Z][^>]*>/g

const tagHeadings = (body: string) => {
  const lines = body.split("\n")
  const offsets: number[] = []
  let pos = 0
  for (const line of lines) {
    offsets.push(pos)
    pos += line.length + 1
  }

  const inserts: Array<{ at: number; text: string }> = []
  let fenceChar: string | null = null
  let fenceLen = 0

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]
    if (fenceChar) {
      const close = new RegExp(`^ {0,3}${fenceChar}{${fenceLen},}[ \\t]*$`)
      if (close.test(line)) fenceChar = null
      continue
    }
    const fence = FENCE_OPEN.exec(line)
    if (fence) {
      fenceChar = fence[1][0]
      fenceLen = fence[1].length
      continue
    }

    const atx = ATX_HEADING.exec(line)
    if (atx) {
      const offset = offsets[i]
      const bodyStart = Math.min(offset + line.length + 1, body.length)
      inserts.push({ at: offset + atx[0].length, text: ` @${offset},${bodyStart}:` })
      continue
    }

    if (i > 0 && SETEXT_UNDERLINE.test(line) && lines[i - 1].trim().length > 0) {
      let start = i - 1
      if (ATX_HEADING.test(lines[start])) continue
      while (start > 0 && lines[start - 1].trim().length > 0) {
        if (ATX_HEADING.test(lines[start - 1]) || FENCE_OPEN.test(lines[start - 1])) break
        start--
      }
      const offset = offsets[start]
      const bodyStart = Math.min(offsets[i] + line.length + 1, body.length)
      inserts.push({ at: offset, text: `@${offset},${bodyStart}:` })
    }
  }

  // Apply insertions from end to start so earlier offsets remain valid.
  let out = body
  for (let i = inserts.length - 1; i >= 0; i--) {
    const { at, text } = inserts[i]
    out = out.slice(0, at) + text + out.slice(at)
  }
  return out
}

const stripInlineHtml = (text: string) =>
  text.replaceAll(STRIP_INLINE_HTML, (_match, code: string | undefined) => code ?? "")

export const parseFile = (markdown: string) => {
  const body = markdown
    .replaceAll("\0", "\uFFFD")
    .trim()
    .replace(/^#[ \t]+[^\n]*\n?/, "")
    .trim()

  // Bun reports heading text and depth. Tag candidate ATX and setext headings with
  // their source offsets and body start offsets so we can slice the original Markdown
  // after Bun rejects code, quoted, and nested headings.
  const tagged = tagHeadings(body)
  const rendered = Bun.markdown.render(tagged, {
    heading: (text, { level }) => `\0${level} ${text}\0`,
    codespan: (text) => `\u0001${text}\u0001`,
    blockquote: () => "",
    list: () => "",
    html: () => "",
  })
  const headings = []
  for (const [index, line] of rendered.split("\0").entries()) {
    if (index % 2 === 0) continue
    const match = /^(\d) @(\d+),(\d+):([\s\S]*)$/.exec(line)
    if (!match) continue
    const [, depth, offset, bodyStart, rawTitle] = match
    const title = stripInlineHtml(rawTitle)
    const anchor = HEADING_ID.exec(title)
    headings.push({
      depth: Number(depth),
      offset: Number(offset),
      bodyStart: Number(bodyStart),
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
  return body.slice(start.bodyStart, end?.offset).trim()
}
