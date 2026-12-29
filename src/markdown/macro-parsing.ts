// Adapted from GoogleChrome/modern-web-guidance-src (Apache-2.0). See NOTICE.
// Matches {{ NAME(ARGS) }} where NAME is uppercase and ARGS can be anything
export const MACRO_PATTERN = /{{\s*([A-Z_]+)\((.*?)\)\s*}}/g

// Matches consecutive macros separated by whitespace that contains at least one newline
export const CONSECUTIVE_MACRO_PATTERN =
  /({{\s*[A-Z_]+\(.*?\)\s*}})[ \t]*\r?\n\s*(?={{\s*[A-Z_]+\(.*?\)\s*}})/g

// Matches comment macros: {# ... #}, disambiguated from heading anchors like {#id}
const COMMENT_PATTERN = /\{#(?![\w-]+\s*\})[\s\S]*?#\}/g

const COMMENT_SOURCE = COMMENT_PATTERN.source
const PARAGRAPH_COMMENT_PATTERN = new RegExp(
  `(?:\\r?\\n){2,}[ \\t]*${COMMENT_SOURCE}[ \\t]*(?=\\r?\\n\\r?\\n)`,
  "g",
)
const LINE_COMMENT_PATTERN = new RegExp(
  `(?:^[ \\t]*${COMMENT_SOURCE}[ \\t]*(?:\\r?\\n|$))|(?:\\r?\\n[ \\t]*${COMMENT_SOURCE}[ \\t]*(?=\\r?\\n|$))`,
  "g",
)
const INLINE_COMMENT_PATTERN = new RegExp(
  `([ \\t]*)${COMMENT_SOURCE}(?:[ \\t]*${COMMENT_SOURCE})*([ \\t]*)`,
  "g",
)
const CODE_BLOCK_PATTERN = /(```[\s\S]*?```|~~~[\s\S]*?~~~)/g
const INLINE_CODE_PATTERN = /(`+)([\s\S]*?)\1/g

// oxlint-disable-next-line no-control-regex -- NUL delimits temporary code placeholders.
const RESTORE_CODE_PATTERN = /\u0000CODE_(\d+)\u0000/g

/**
 * Runs `transform` on content with fenced code blocks (``` or ~~~) and inline code spans
 * temporarily replaced by placeholders, so comment-like syntax inside code is left untouched.
 */
export const withCodeSpansProtected = (
  content: string,
  transform: (masked: string) => string,
): string => {
  const codeSpans: string[] = []
  const maskCode = (match: string): string => {
    codeSpans.push(match)
    return `\u0000CODE_${codeSpans.length - 1}\u0000`
  }

  let masked = content.replaceAll("\0", "\uFFFD").replaceAll(CODE_BLOCK_PATTERN, maskCode)
  masked = masked.replaceAll(INLINE_CODE_PATTERN, maskCode)

  let result = transform(masked)

  // Restore protected code spans (bounded to avoid infinite loops on invalid input)
  let iterations = 0
  const maxIterations = codeSpans.length + 1
  while (result.includes("\u0000CODE_") && iterations++ < maxIterations) {
    RESTORE_CODE_PATTERN.lastIndex = 0
    result = result.replaceAll(RESTORE_CODE_PATTERN, (_, idx) => codeSpans[Number(idx)])
  }
  return result
}

/**
 * Strips {# ... #} comments from content and cleanly handles surrounding whitespace: Run inside
 * withCodeSpansProtected so examples stay intact.
 *
 * - Heading anchors like `{#stable-id}` are ignored and never treated as comment openers.
 * - Standalone comments on their own lines are completely removed along with trailing newlines.
 * - Inline comments surrounded by spaces on both sides collapse to a single space.
 * - Comments at line/string boundaries or adjacent to punctuation have extra spacing trimmed.
 */
export const stripComments = (masked: string): string => {
  // 1. Strip standalone comment paragraphs (surrounded by blank lines)
  let result = masked.replaceAll(PARAGRAPH_COMMENT_PATTERN, "")

  // 2. Strip standalone comment lines (at beginning of text, between single newlines, or at end of text)
  result = result.replaceAll(LINE_COMMENT_PATTERN, "")

  // 3. Strip inline comments and normalize adjacent whitespace
  return result.replaceAll(INLINE_COMMENT_PATTERN, (_match, leading, trailing, offset, fullStr) => {
    const prevChar = offset > 0 ? fullStr[offset - 1] : ""
    const nextChar = offset + _match.length < fullStr.length ? fullStr[offset + _match.length] : ""

    const atStartOfLine = !prevChar || prevChar === "\n" || prevChar === "\r"
    const atEndOfLine = !nextChar || nextChar === "\n" || nextChar === "\r"
    if (atStartOfLine || atEndOfLine) {
      return ""
    }

    if (leading.length > 0 && trailing.length > 0) {
      return " "
    }

    if (leading.length > 0 || trailing.length > 0) {
      // If opening or closing brackets/parens, or followed by punctuation like , ; : . ! ?
      if (/[([{]/.test(prevChar) || /[)\]},;:!?.]/.test(nextChar)) {
        return ""
      }
      return " "
    }

    return ""
  })
}

/**
 * Parses macro arguments, respecting quotes and handling commas. Robust against varied whitespace
 * and different quote types.
 */
export const parseArguments = (argsString: string): string[] => {
  const args: string[] = []
  let current = ""
  let inQuotes: string | null = null

  for (let i = 0; i < argsString.length; i++) {
    const char = argsString[i]

    if ((char === "'" || char === '"') && (i === 0 || argsString[i - 1] !== "\\")) {
      if (inQuotes === char) {
        inQuotes = null
      } else if (inQuotes) {
        current += char
      } else {
        inQuotes = char
      }
    } else if (char === "," && !inQuotes) {
      args.push(current.trim().replaceAll(/^['"]|['"]$/g, ""))
      current = ""
    } else {
      current += char
    }
  }

  if (current.trim()) {
    args.push(current.trim().replaceAll(/^['"]|['"]$/g, ""))
  }

  return args
}
