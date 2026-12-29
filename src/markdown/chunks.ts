// Adapted from GoogleChrome/modern-web-guidance-src (Apache-2.0). See NOTICE.
const block = (text: string) => `${text}\n`
const cell = (text: string) => `${text} `

/** Mark only top-level headings. Quoted and nested examples stay in their section. */
const nested = (text: string) => `\n${text.replaceAll("\0", "")}\n`

export const chunkMarkdown = (markdown: string) => {
  // Reserve NUL for section boundaries, including when a code sample contains a NUL.
  const rendered = Bun.markdown.render(markdown.replaceAll("\0", "\uFFFD"), {
    heading: (text, { level }) => `\0${"#".repeat(level)} ${text}\n`,
    paragraph: block,
    hr: () => "---\n",
    codespan: (text) => `\`${text}\``,
    strong: (text) => `**${text}**`,
    emphasis: (text) => `*${text}*`,
    code: (text, meta) => `\`\`\`${meta?.language ?? ""}\n${text}\`\`\`\n`,
    blockquote: nested,
    listItem: nested,
    th: cell,
    td: cell,
    tr: block,
    link: (text, { href }) => `[${text}](${href ?? ""})`,
    image: (text, { src }) => `![${text}](${src ?? ""})`,
  })

  const [intro, ...sections] = rendered.split("\0")
  const chunks = intro.trim() ? [intro.trim()] : []
  let title: string | undefined
  let pending = ""
  for (const section of sections) {
    const end = section.indexOf("\n")
    if (section.startsWith("# ")) title ??= section.slice(2, end).trim()
    pending += section
    if (section.slice(end + 1).trim()) {
      chunks.push(pending.trim())
      pending = ""
    }
  }
  if (pending) chunks.push(pending.trim())
  return { title, chunks }
}
