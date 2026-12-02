
/**
 * Message Composer / Rich Response Helpers
 * GrenXKontlV2
 *
 * Features:
 * - Text / Markdown
 * - Hyperlink / Citation / Inline LaTeX
 * - Table / List
 * - Code block / Syntax highlighting
 * - Image / Grid image
 * - LaTeX / LaTeX image
 * - Dynamic / Map / Content items adapters
 * - HTML / Unified response
 * - Universal submessage converter
 * - Unknown type fallback
 *
 * No top-level await.
 */

import { randomUUID, createHash } from 'crypto'
import { join } from 'path'
import { tmpdir } from 'os'
import { promises as fs } from 'fs'

import {
  generateMessageID,
  generateMessageIDV2
} from './generics.js'

import {
  getUrlFromDirectPath
} from './messages-media.js'

// ============================================================
// MATHJAX LAZY LOADER
// ============================================================

export let convertLatexToSvg = null
export let renderLatexToPng = null
export let convertLatexToPng = null

let mathjaxLoaded = false
let mathjaxPromise = null

export async function loadMathjax() {
  if (mathjaxLoaded) return true

  if (mathjaxPromise) {
    return mathjaxPromise
  }

  mathjaxPromise = (async () => {
    try {
      const m = await import('./mathjax.js')

      convertLatexToSvg =
        m.convertLatexToSvg || null

      renderLatexToPng =
        m.renderLatexToPng || null

      convertLatexToPng =
        m.convertLatexToPng || null

      mathjaxLoaded = true
      return true
    } catch (error) {
      mathjaxLoaded = false
      convertLatexToSvg = null
      renderLatexToPng = null
      convertLatexToPng = null

      throw new Error(
        `Gagal memuat MathJax: ${error.message}`
      )
    } finally {
      mathjaxPromise = null
    }
  })()

  return mathjaxPromise
}

// ============================================================
// ID GENERATOR
// ============================================================

export const genId = () => {
  try {
    if (typeof generateMessageIDV2 === 'function') {
      return generateMessageIDV2()
    }

    if (typeof generateMessageID === 'function') {
      return generateMessageID()
    }
  } catch {}

  return randomUUID()
}

// ============================================================
// KEYWORDS
// ============================================================

export const JS_KEYWORDS = new Set([
  'import', 'export', 'from', 'default', 'as',
  'const', 'let', 'var',
  'function', 'class', 'extends',
  'new', 'return',
  'if', 'else',
  'for', 'while', 'do',
  'switch', 'case', 'break', 'continue',
  'try', 'catch', 'finally', 'throw',
  'async', 'await', 'yield',
  'typeof', 'instanceof', 'in', 'of',
  'delete', 'void',
  'true', 'false', 'null', 'undefined',
  'NaN', 'Infinity',
  'this', 'super', 'static', 'get', 'set',
  'debugger', 'with'
])

export const PYTHON_KEYWORDS = new Set([
  'import', 'from', 'as',
  'def', 'class', 'return',
  'if', 'elif', 'else',
  'for', 'while', 'break', 'continue',
  'try', 'except', 'finally', 'raise',
  'with', 'yield', 'lambda', 'pass',
  'del', 'global', 'nonlocal', 'assert',
  'True', 'False', 'None',
  'and', 'or', 'not', 'in', 'is',
  'async', 'await', 'self', 'print'
])

export const LANGUAGE_KEYWORDS = {
  javascript: JS_KEYWORDS,
  typescript: JS_KEYWORDS,
  js: JS_KEYWORDS,
  ts: JS_KEYWORDS,
  python: PYTHON_KEYWORDS,
  py: PYTHON_KEYWORDS
}

// ============================================================
// ENUMS
// ============================================================

export const CodeHighlightType = {
  DEFAULT: 0,
  KEYWORD: 1,
  METHOD: 2,
  STRING: 3,
  NUMBER: 4,
  COMMENT: 5
}

CodeHighlightType[0] = 'DEFAULT'
CodeHighlightType[1] = 'KEYWORD'
CodeHighlightType[2] = 'METHOD'
CodeHighlightType[3] = 'STRING'
CodeHighlightType[4] = 'NUMBER'
CodeHighlightType[5] = 'COMMENT'

export const RichSubMessageType = {
  UNKNOWN: 0,
  GRID_IMAGE: 1,
  TEXT: 2,
  INLINE_IMAGE: 3,
  TABLE: 4,
  CODE: 5,
  DYNAMIC: 6,
  MAP: 7,
  LATEX: 8,
  CONTENT_ITEMS: 9
}

// ============================================================
// GENERAL HELPERS
// ============================================================

const isObject = value =>
  value !== null &&
  typeof value === 'object' &&
  !Array.isArray(value)

const safeStringify = value => {
  try {
    return JSON.stringify(
      value,
      (key, val) => {
        if (typeof val === 'bigint') {
          return val.toString()
        }

        if (Buffer.isBuffer(val)) {
          return `[Buffer ${val.length} bytes]`
        }

        return val
      },
      2
    )
  } catch {
    return String(value)
  }
}

const getSubmessageType = sm => {
  if (!isObject(sm)) return 0

  return Number(
    sm.messageType ??
    sm.type ??
    RichSubMessageType.UNKNOWN
  )
}

const createViewModel = primitive => ({
  view_model: {
    primitive,
    __typename: 'GenAISingleLayoutViewModel'
  }
})

const getImageUrl = metadata => {
  if (!metadata) return null

  return (
    metadata.imageUrl?.imageHighResUrl ||
    metadata.imageUrl?.imagePreviewUrl ||
    metadata.imageUrl?.url ||
    metadata.imageUrl ||
    metadata.url ||
    metadata.media?.url ||
    null
  )
}

// ============================================================
// CODE TOKENIZER
// ============================================================

export const tokenizeCode = (
  codeStr,
  language = 'javascript'
) => {
  codeStr = String(codeStr ?? '')

  const normalizedLanguage =
    String(language).toLowerCase()

  const keywords =
    LANGUAGE_KEYWORDS[normalizedLanguage] ||
    JS_KEYWORDS

  const blocks = []
  const lines = codeStr.split('\n')

  const regex =
    /(\/\/.*|#.*)|("(?:[^"\\]|\\.)*")|('(?:[^'\\]|\\.)*')|(`(?:[^`\\]|\\.)*`)|(\b\d+(?:\.\d+)?\b)|([a-zA-Z_$][\w$]*)|([^\s\w$"'`]+)|(\s+)/g

  for (let li = 0; li < lines.length; li++) {
    const line = lines[li]
    const nl = li === lines.length - 1 ? '' : '\n'

    if (!line.trim()) {
      blocks.push({
        highlightType: CodeHighlightType.DEFAULT,
        codeContent: line + nl
      })
      continue
    }

    const tokens = []
    let match

    regex.lastIndex = 0

    while ((match = regex.exec(line)) !== null) {
      const val = match[0]

      if (match[1]) {
        tokens.push({
          highlightType: CodeHighlightType.COMMENT,
          codeContent: val
        })
      } else if (match[2] || match[3] || match[4]) {
        tokens.push({
          highlightType: CodeHighlightType.STRING,
          codeContent: val
        })
      } else if (match[5]) {
        tokens.push({
          highlightType: CodeHighlightType.NUMBER,
          codeContent: val
        })
      } else if (match[6]) {
        if (keywords.has(val)) {
          tokens.push({
            highlightType: CodeHighlightType.KEYWORD,
            codeContent: val
          })
        } else {
          const after =
            line.slice(regex.lastIndex).trimStart()

          tokens.push({
            highlightType: after.startsWith('(')
              ? CodeHighlightType.METHOD
              : CodeHighlightType.DEFAULT,
            codeContent: val
          })
        }
      } else {
        tokens.push({
          highlightType: CodeHighlightType.DEFAULT,
          codeContent: val
        })
      }
    }

    if (!tokens.length) {
      blocks.push({
        highlightType: CodeHighlightType.DEFAULT,
        codeContent: line + nl
      })
      continue
    }

    const merged = []

    for (const token of tokens) {
      const previous = merged[merged.length - 1]

      if (
        previous &&
        previous.highlightType === token.highlightType
      ) {
        previous.codeContent += token.codeContent
      } else {
        merged.push({ ...token })
      }
    }

    if (merged.length) {
      merged[merged.length - 1].codeContent += nl
    }

    blocks.push(...merged)
  }

  return blocks
}

// ============================================================
// CONTEXT INFO
// ============================================================

export const buildRichContextInfo = (
  quoted,
  options = {}
) => {
  const ctxInfo = {
    forwardingScore: 1,
    isForwarded: true,

    forwardedAiBotMessageInfo: {
      botJid:
        options.botJid ||
        '867051314767696@bot'
    },

    forwardOrigin: 4,

    ...(Array.isArray(options.mentions)
      ? { mentionedJid: options.mentions }
      : {})
  }

  if (quoted?.key) {
    ctxInfo.stanzaId = quoted.key.id

    ctxInfo.participant =
      quoted.key.participant ||
      quoted.sender ||
      quoted.key.remoteJid

    if (quoted.message) {
      ctxInfo.quotedMessage = quoted.message
    }
  }

  return ctxInfo
}

// ============================================================
// BOT FORWARDED MESSAGE
// ============================================================

export const buildBotForwardedMessage = (
  submessages,
  contextInfo,
  unifiedResponse
) => {
  const richResponse = {
    messageType: 1,
    submessages,
    contextInfo
  }

  if (unifiedResponse) {
    richResponse.unifiedResponse = unifiedResponse
  }

  return {
    botForwardedMessage: {
      message: {
        richResponseMessage: richResponse
      }
    }
  }
}

// ============================================================
// TABLE GENERATOR
// ============================================================

export const generateTableContent = (
  title,
  headers = [],
  rows = [],
  quoted,
  options = {}
) => {
  const { footer, headerText } = options

  const tableRows = [
    {
      items: headers.map(String),
      isHeading: true
    },

    ...rows.map(row => ({
      items: row.map(value => String(value ?? ''))
    }))
  ]

  const submessages = []

  if (headerText) {
    submessages.push({
      messageType: 2,
      messageText: headerText
    })
  }

  submessages.push({
    messageType: 4,
    tableMetadata: {
      title,
      rows: tableRows
    }
  })

  if (footer) {
    submessages.push({
      messageType: 2,
      messageText: footer
    })
  }

  return {
    message: buildBotForwardedMessage(
      submessages,
      buildRichContextInfo(quoted, options)
    ),
    messageId: genId()
  }
}

// ============================================================
// LIST GENERATOR
// ============================================================

export const generateListContent = (
  title,
  items = [],
  quoted,
  options = {}
) => {
  const { footer, headerText } = options

  const tableRows = items.map(item => ({
    items: Array.isArray(item)
      ? item.map(value => String(value ?? ''))
      : [String(item ?? '')]
  }))

  const submessages = []

  if (headerText) {
    submessages.push({
      messageType: 2,
      messageText: headerText
    })
  }

  submessages.push({
    messageType: 4,
    tableMetadata: {
      title,
      rows: tableRows
    }
  })

  if (footer) {
    submessages.push({
      messageType: 2,
      messageText: footer
    })
  }

  return {
    message: buildBotForwardedMessage(
      submessages,
      buildRichContextInfo(quoted, options)
    ),
    messageId: genId()
  }
}

// ============================================================
// CODE BLOCK GENERATOR
// ============================================================

export const generateCodeBlockContent = (
  code,
  quoted,
  options = {}
) => {
  const {
    title,
    footer,
    language = 'javascript'
  } = options

  const submessages = []

  if (title) {
    submessages.push({
      messageType: 2,
      messageText: title
    })
  }

  submessages.push({
    messageType: 5,
    codeMetadata: {
      codeLanguage: language,
      codeBlocks: tokenizeCode(code, language)
    }
  })

  if (footer) {
    submessages.push({
      messageType: 2,
      messageText: footer
    })
  }

  return {
    message: buildBotForwardedMessage(
      submessages,
      buildRichContextInfo(quoted, options)
    ),
    messageId: genId()
  }
}

// ============================================================
// LATEX GENERATOR
// ============================================================

export const generateLatexContent = (
  quoted,
  options = {}
) => {
  const {
    text,
    expressions = [],
    headerText,
    footer
  } = options

  const submessages = []

  if (headerText) {
    submessages.push({
      messageType: 2,
      messageText: headerText
    })
  }

  const latexExpressions = expressions.map(expr => {
    const entry = {
      latexExpression: expr.latexExpression,
      url: expr.url,
      width: expr.width,
      height: expr.height
    }

    if (expr.fontHeight !== undefined) {
      entry.fontHeight = expr.fontHeight
    }

    if (expr.imageTopPadding !== undefined) {
      entry.imageTopPadding = expr.imageTopPadding
    }

    if (expr.imageLeadingPadding !== undefined) {
      entry.imageLeadingPadding = expr.imageLeadingPadding
    }

    if (expr.imageBottomPadding !== undefined) {
      entry.imageBottomPadding = expr.imageBottomPadding
    }

    if (expr.imageTrailingPadding !== undefined) {
      entry.imageTrailingPadding = expr.imageTrailingPadding
    }

    return entry
  })

  submessages.push({
    messageType: 8,
    latexMetadata: {
      text: text || '',
      expressions: latexExpressions
    }
  })

  if (footer) {
    submessages.push({
      messageType: 2,
      messageText: footer
    })
  }

  return {
    message: buildBotForwardedMessage(
      submessages,
      buildRichContextInfo(quoted, options)
    ),
    messageId: genId()
  }
}

// ============================================================
// LATEX IMAGE GENERATOR
// ============================================================

export const generateLatexImageContent = async (
  quoted,
  options = {},
  uploadFn,
  renderFn
) => {
  await loadMathjax()

  const render = renderFn || renderLatexToPng

  if (typeof render !== 'function') {
    throw new Error(
      'renderLatexToPng tidak tersedia'
    )
  }

  if (typeof uploadFn !== 'function') {
    throw new TypeError('uploadFn wajib berupa function')
  }

  const {
    text,
    expressions = [],
    headerText,
    footer
  } = options

  const submessages = []

  if (headerText) {
    submessages.push({
      messageType: 2,
      messageText: headerText
    })
  }

  const latexExpressions = await Promise.all(
    expressions.map(async expr => {
      const rendered = await render(
        expr.latexExpression
      )

      const uploaded = await uploadFn(
        rendered.buffer,
        'image'
      )

      const imageUrl =
        uploaded?.url ||
        uploaded?.directPath

      if (!imageUrl) {
        throw new Error(
          'Upload LaTeX tidak menghasilkan URL'
        )
      }

      return {
        latexExpression: expr.latexExpression,
        url: imageUrl,
        width: rendered.width,
        height: rendered.height
      }
    })
  )

  submessages.push({
    messageType: 8,
    latexMetadata: {
      text: text || '',
      expressions: latexExpressions
    }
  })

  if (footer) {
    submessages.push({
      messageType: 2,
      messageText: footer
    })
  }

  return {
    message: buildBotForwardedMessage(
      submessages,
      buildRichContextInfo(quoted, options)
    ),
    messageId: genId()
  }
}

// ============================================================
// LATEX INLINE IMAGE GENERATOR
// ============================================================

export const generateLatexInlineImageContent = async (
  quoted,
  options = {},
  uploadFn,
  renderFn
) => {
  await loadMathjax()

  const render = renderFn || renderLatexToPng

  if (typeof render !== 'function') {
    throw new Error(
      'renderLatexToPng tidak tersedia'
    )
  }

  if (typeof uploadFn !== 'function') {
    throw new TypeError('uploadFn wajib berupa function')
  }

  const {
    text,
    expressions = [],
    headerText,
    footer
  } = options

  const submessages = []

  if (headerText) {
    submessages.push({
      messageType: 2,
      messageText: headerText
    })
  }

  if (text) {
    submessages.push({
      messageType: 2,
      messageText: text
    })
  }

  for (const expr of expressions) {
    const rendered = await render(
      expr.latexExpression
    )

    const uploaded = await uploadFn(
      rendered.buffer,
      'image'
    )

    const imageUrl =
      uploaded?.url ||
      uploaded?.directPath

    if (!imageUrl) {
      throw new Error(
        'Upload LaTeX tidak menghasilkan URL'
      )
    }

    submessages.push({
      messageType: 3,
      imageMetadata: {
        imageUrl: {
          imagePreviewUrl: imageUrl,
          imageHighResUrl: imageUrl
        },
        imageText: expr.latexExpression,
        alignment: 2
      }
    })
  }

  if (footer) {
    submessages.push({
      messageType: 2,
      messageText: footer
    })
  }

  return {
    message: buildBotForwardedMessage(
      submessages,
      buildRichContextInfo(quoted, options)
    ),
    messageId: genId()
  }
}

// ============================================================
// INLINE ENTITY PARSER
// Syntax:
// [Google](https://google.com)
// [ ](https://example.com)  -> hyperlink kosong tidak dibuat
// [formula|100|50]<https://image.png> -> LaTeX
// [ ]<https://source.com> -> Citation
// ============================================================

export const extractIE = (
  text,
  {
    extract = true,
    hyperlink = true,
    citation = true,
    latex = true
  } = {}
) => {
  if (
    typeof text !== 'string' ||
    !text ||
    !extract
  ) {
    return {
      text: text || '',
      ie: [],
      inline_entities: []
    }
  }

  const ie = []
  const inline_entities = []

  let result = ''
  let last = 0

  let citationIndex = 1
  let hyperlinkIndex = 0
  let latexIndex = 0

  const createIE = (type, data) => {
    if (type === 'hyperlink') {
      return {
        key: data.key,
        metadata: {
          display_name: data.text,
          is_trusted: data.is_trusted,
          url: data.url,
          __typename: 'GenAIInlineLinkItem'
        }
      }
    }

    if (type === 'citation') {
      return {
        key: data.key,
        metadata: {
          reference_id: data.reference_id,
          reference_url: data.url,
          reference_title: data.url,
          reference_display_name: data.url,
          sources: [],
          __typename: 'GenAISearchCitationItem'
        }
      }
    }

    if (type === 'latex') {
      return {
        key: data.key,
        metadata: {
          latex_expression: data.text,
          latex_image: {
            url: data.url,
            width: Number(data.width) || 100,
            height: Number(data.height) || 100
          },
          font_height:
            Number(data.font_height) ||
            83.333333333333,
          padding: Number(data.padding) || 15,
          __typename: 'GenAILatexItem'
        }
      }
    }

    return null
  }

  const makeTag = (key, display) => {
    return `{{${key}}}${display}{{/${key}}}`
  }

  let i = 0

  while (i < text.length) {
    if (text[i] !== '[' || text[i - 1] === '\\') {
      i++
      continue
    }

    const start = i
    let closeBracket = -1
    let bracketDepth = 1

    for (let j = i + 1; j < text.length; j++) {
      if (text[j] === '[' && text[j - 1] !== '\\') {
        bracketDepth++
      } else if (
        text[j] === ']' &&
        text[j - 1] !== '\\'
      ) {
        bracketDepth--

        if (bracketDepth === 0) {
          closeBracket = j
          break
        }
      }
    }

    if (closeBracket === -1) {
      i++
      continue
    }

    const open = text[closeBracket + 1]

    if (open !== '(' && open !== '<') {
      i = closeBracket + 1
      continue
    }

    const close = open === '(' ? ')' : '>'

    let end = closeBracket + 2
    let depth = 1

    for (; end < text.length; end++) {
      if (text[end] === open && text[end - 1] !== '\\') {
        depth++
      } else if (
        text[end] === close &&
        text[end - 1] !== '\\'
      ) {
        depth--

        if (depth === 0) break
      }
    }

    if (depth !== 0) {
      i = closeBracket + 1
      continue
    }

    const raw = text
      .slice(start + 1, closeBracket)
      .trim()

    let url = text
      .slice(closeBracket + 2, end)
      .trim()

    let type
    let key
    let tag
    let data

    // Empty label + angle URL = citation.
    if (open === '<' && !raw) {
      if (!citation) {
        i = end + 1
        continue
      }

      type = 'citation'
      key = `CITATION_${citationIndex}`

      data = {
        type,
        ie: {
          reference_id: citationIndex,
          key,
          text: '',
          url
        }
      }

      tag = makeTag(key, url)
      citationIndex++
    }

    // Non-empty label + angle URL = LaTeX.
    else if (open === '<') {
      if (!latex) {
        i = end + 1
        continue
      }

      const [
        latexText = '',
        width = null,
        height = null,
        fontHeight = null,
        padding = null
      ] = raw.split('|')

      type = 'latex'
      key = `LATEX_${latexIndex++}`

      data = {
        type,
        ie: {
          key,
          text: latexText,
          url,
          width,
          height,
          font_height: fontHeight,
          padding
        }
      }

      tag = makeTag(
        key,
        latexText || 'image'
      )
    }

    // Parentheses URL = hyperlink.
    else {
      if (!hyperlink || !raw) {
        i = end + 1
        continue
      }

      const trusted = !url.startsWith('!')

      if (!trusted) {
        url = url.slice(1)
      }

      type = 'hyperlink'
      key = `HYPERLINK_${hyperlinkIndex++}`

      data = {
        type,
        ie: {
          key,
          text: raw,
          url,
          is_trusted: trusted
        }
      }

      tag = makeTag(key, url)
    }

    result += text.slice(last, start)
    result += tag

    last = end + 1

    ie.push(data)

    const entity = createIE(type, data.ie)

    if (entity) {
      inline_entities.push(entity)
    }

    i = end + 1
  }

  result += text.slice(last)

  return {
    text: result,
    ie,
    inline_entities
  }
}

// ============================================================
// MARKDOWN PRIMITIVE
// ============================================================

export const createMarkdownPrimitive = (
  text,
  options = {}
) => {
  const extracted = extractIE(
    String(text ?? ''),
    options
  )

  return {
    text: extracted.text,

    ...(extracted.inline_entities.length
      ? { inline_entities: extracted.inline_entities }
      : {}),

    __typename: 'GenAIMarkdownTextUXPrimitive'
  }
}

// ============================================================
// UNIVERSAL SUBMESSAGE CONVERTER
// ============================================================

const convertTextSubmessage = (sm, options) => {
  return createViewModel(
    createMarkdownPrimitive(
      sm.messageText ?? sm.text ?? '',
      options
    )
  )
}

const convertImageSubmessage = sm => {
  const metadata = sm.imageMetadata || {}
  const url = getImageUrl(metadata)

  if (!url) return null

  return createViewModel({
    media: {
      url,
      mime_type:
        metadata.mimeType ||
        metadata.mime_type ||
        'image/png'
    },

    imagine_type: 'IMAGE',

    status: {
      status: 'READY'
    },

    __typename: 'GenAIImaginePrimitive'
  })
}

const convertGridImageSubmessage = sm => {
  const metadata =
    sm.gridImageMetadata ||
    sm.imageMetadata ||
    {}

  const images =
    metadata.images ||
    metadata.items ||
    metadata.gridImages ||
    []

  if (!Array.isArray(images) || !images.length) {
    return convertImageSubmessage(sm)
  }

  return null
}

const convertTableSubmessage = (sm, options) => {
  const metadata = sm.tableMetadata || {}

  const rows = Array.isArray(metadata.rows)
    ? metadata.rows
    : []

  const convertedRows = rows.map(row => {
    const cells = (row.items || []).map(
      value => String(value ?? '')
    )

    const markdownCells = cells.map(cell => {
      const extracted = extractIE(cell, options)

      return {
        text: extracted.text,

        ...(extracted.inline_entities.length
          ? {
              inline_entities:
                extracted.inline_entities
            }
          : {})
      }
    })

    return {
      is_header: Boolean(row.isHeading),
      cells,

      ...(markdownCells.some(
        cell => cell.inline_entities?.length
      )
        ? { markdown_cells: markdownCells }
        : {})
    }
  })

  return createViewModel({
    rows: convertedRows,
    __typename: 'GenATableUXPrimitive'
  })
}

const convertCodeSubmessage = sm => {
  const metadata = sm.codeMetadata || {}

  const codeBlocks = Array.isArray(metadata.codeBlocks)
    ? metadata.codeBlocks.map(block => ({
        content: String(
          block.codeContent ??
          block.content ??
          ''
        ),

        type:
          CodeHighlightType[
            Number(block.highlightType)
          ] || 'DEFAULT'
      }))
    : [{
        content: String(metadata.code || ''),
        type: 'DEFAULT'
      }]

  return createViewModel({
    language:
      metadata.codeLanguage ||
      'javascript',

    code_blocks: codeBlocks,

    __typename: 'GenAICodeUXPrimitive'
  })
}

// ============================================================
// CUSTOM PRIMITIVE ADAPTER
// ============================================================

const convertCustomPrimitive = (
  sm,
  options
) => {
  const type = getSubmessageType(sm)

  const builders =
    options.primitiveBuilders || {}

  const builder = builders[type]

  if (typeof builder !== 'function') {
    return null
  }

  const primitive = builder(sm, options)

  if (!isObject(primitive)) {
    return null
  }

  return createViewModel(primitive)
}

// ============================================================
// SINGLE SUBMESSAGE CONVERTER
// ============================================================

export const convertSubmessageToSection = (
  sm,
  options = {}
) => {
  if (!isObject(sm)) return null

  const custom = convertCustomPrimitive(
    sm,
    options
  )

  if (custom) return custom

  const type = getSubmessageType(sm)

  switch (type) {
    // UNKNOWN
    case RichSubMessageType.UNKNOWN:
      return createViewModel(
        createMarkdownPrimitive(
          sm.messageText ||
          sm.text ||
          safeStringify(sm),
          options
        )
      )

    // GRID IMAGE
    case RichSubMessageType.GRID_IMAGE: {
      const result =
        convertGridImageSubmessage(sm)

      if (result) return result
      break
    }

    // TEXT
    case RichSubMessageType.TEXT:
      return convertTextSubmessage(sm, options)

    // INLINE IMAGE
    case RichSubMessageType.INLINE_IMAGE: {
      const result =
        convertImageSubmessage(sm)

      if (result) return result
      break
    }

    // TABLE
    case RichSubMessageType.TABLE:
      return convertTableSubmessage(sm, options)

    // CODE
    case RichSubMessageType.CODE:
      return convertCodeSubmessage(sm)

    // DYNAMIC
    case RichSubMessageType.DYNAMIC:
      if (sm.dynamicPrimitive) {
        return createViewModel(sm.dynamicPrimitive)
      }

      if (sm.dynamicMetadata?.primitive) {
        return createViewModel(
          sm.dynamicMetadata.primitive
        )
      }
      break

    // MAP
    case RichSubMessageType.MAP:
      if (sm.mapPrimitive) {
        return createViewModel(sm.mapPrimitive)
      }

      if (sm.mapMetadata?.primitive) {
        return createViewModel(
          sm.mapMetadata.primitive
        )
      }
      break

    // LATEX
    case RichSubMessageType.LATEX:
      if (sm.latexPrimitive) {
        return createViewModel(sm.latexPrimitive)
      }

      if (sm.latexMetadata?.primitive) {
        return createViewModel(
          sm.latexMetadata.primitive
        )
      }
      break

    // CONTENT ITEMS
    case RichSubMessageType.CONTENT_ITEMS:
      if (sm.contentItemsPrimitive) {
        return createViewModel(
          sm.contentItemsPrimitive
        )
      }

      if (sm.contentItemsMetadata?.primitive) {
        return createViewModel(
          sm.contentItemsMetadata.primitive
        )
      }
      break

    default:
      break
  }

  // Fallback: never silently discard unsupported data.
  return createViewModel(
    createMarkdownPrimitive(
      `Unsupported rich content (type ${type}):\n\n${safeStringify(sm)}`,
      options
    )
  )
}

// ============================================================
// CONVERT ALL SUBMESSAGES
// ============================================================

export const convertAllSubmessages = (
  submessages,
  options = {}
) => {
  if (!Array.isArray(submessages)) {
    throw new TypeError(
      'submessages wajib berupa array'
    )
  }

  const sections = []

  for (
    let index = 0;
    index < submessages.length;
    index++
  ) {
    const sm = submessages[index]

    try {
      const section =
        convertSubmessageToSection(
          sm,
          options
        )

      if (section) {
        sections.push(section)
      }
    } catch (error) {
      if (options.throwOnError) {
        throw error
      }

      sections.push(
        createViewModel(
          createMarkdownPrimitive(
            `[Conversion error at index ${index}]\n${error.message}`
          )
        )
      )
    }
  }

  return sections
}

// ============================================================
// BUILD UNIFIED RESPONSE
// ============================================================

export const buildUnifiedResponse = (
  sections,
  responseId = randomUUID()
) => {
  return {
    data: Buffer.from(
      JSON.stringify({
        response_id: responseId,
        sections
      })
    ).toString('base64')
  }
}

// ============================================================
// MARKDOWN CONTENT GENERATOR
// ============================================================

export const generateMarkdownContent = (
  text,
  quoted,
  options = {}
) => {
  if (
    quoted &&
    !quoted.key &&
    !quoted.message &&
    typeof quoted === 'object'
  ) {
    options = quoted
    quoted = undefined
  }

  const extracted = extractIE(
    text,
    options
  )

  const submessages = [{
    messageType: 2,
    messageText: text
  }]

  const primitive = {
    text: extracted.text,
    __typename: 'GenAIMarkdownTextUXPrimitive'
  }

  if (extracted.inline_entities.length) {
    primitive.inline_entities =
      extracted.inline_entities
  }

  const unifiedResponse =
    buildUnifiedResponse([
      createViewModel(primitive)
    ])

  return {
    message: buildBotForwardedMessage(
      submessages,
      buildRichContextInfo(quoted, options),
      unifiedResponse
    ),

    messageId: genId()
  }
}

// ============================================================
// CAPTURE UNIFIED RESPONSE
// ============================================================

export const captureUnifiedResponse = msg => {
  const botFwd =
    msg?.botForwardedMessage?.message

  if (!botFwd) return null

  const rich =
    botFwd.richResponseMessage

  if (!rich?.unifiedResponse?.data) {
    return null
  }

  return {
    unifiedResponse: {
      data: rich.unifiedResponse.data
    },

    submessages:
      rich.submessages || [],

    contextInfo:
      rich.contextInfo || {}
  }
}

// ============================================================
// REGENERATE UNIFIED RESPONSE
// ============================================================

export const generateUnifiedResponseContent = (
  quoted,
  captured,
  options = {}
) => {
  if (!captured?.unifiedResponse) {
    throw new TypeError(
      'captured.unifiedResponse tidak tersedia'
    )
  }

  return {
    message: buildBotForwardedMessage(
      captured.submessages || [],
      buildRichContextInfo(quoted, options),
      captured.unifiedResponse
    ),

    messageId: genId()
  }
}

// ============================================================
// UNIVERSAL RICH MESSAGE GENERATOR
// ============================================================

export const generateRichMessageContent = (
  submessages,
  quoted,
  options = {}
) => {
  if (
    quoted &&
    !quoted.key &&
    !quoted.message &&
    typeof quoted === 'object'
  ) {
    options = quoted
    quoted = undefined
  }

  if (!Array.isArray(submessages)) {
    throw new TypeError(
      'submessages wajib berupa array'
    )
  }

  const originalSubmessages =
    submessages.map(sm => ({ ...sm }))

  const ctxInfo =
    buildRichContextInfo(quoted, options)

  let unifiedResponse =
    options.unifiedResponse || null

  if (
    options.useMarkdown &&
    !unifiedResponse
  ) {
    const sections =
      convertAllSubmessages(
        originalSubmessages,
        options
      )

    if (sections.length) {
      unifiedResponse =
        buildUnifiedResponse(sections)
    }
  }

  return {
    message: buildBotForwardedMessage(
      originalSubmessages,
      ctxInfo,
      unifiedResponse
    ),

    messageId: genId()
  }
}

// ============================================================
// RICH HTML GENERATOR
// ============================================================

export const generateRichHtmlContent = (
  html,
  quoted,
  options = {}
) => {
  if (
    quoted &&
    !quoted.key &&
    !quoted.message &&
    typeof quoted === 'object'
  ) {
    options = quoted
    quoted = undefined
  }

  const {
    id,
    title,
    source,
    trusted_sources,
    headerText,
    footer,
    typename
  } = options

  const responseId = id
    ? `${id}-${Date.now()}`
    : randomUUID()

  const trusted = trusted_sources
    ? Array.isArray(trusted_sources)
      ? trusted_sources
      : [trusted_sources]
    : source
      ? [source]
      : []

  const primitiveTypename =
    typename ||
    'GenAIaeacdsnwHtmlPrimitive'

  const submessages = []

  if (headerText) {
    submessages.push({
      messageType: 2,
      messageText: headerText
    })
  }

  if (title) {
    submessages.push({
      messageType: 2,
      messageText: title
    })
  }

  if (footer) {
    submessages.push({
      messageType: 2,
      messageText: footer
    })
  }

  const payload = {
    response_id: responseId,

    sections: [
      createViewModel({
        __typename: primitiveTypename,
        payload: html,
        trusted_sources: trusted
      })
    ]
  }

  const unifiedResponse = {
    data: Buffer.from(
      JSON.stringify(payload)
    ).toString('base64')
  }

  const botMsg =
    buildBotForwardedMessage(
      submessages,
      buildRichContextInfo(quoted, options),
      unifiedResponse
    )

  return {
    message: {
      messageContextInfo: {
        deviceListMetadata: {},
        deviceListMetadataVersion: 2,

        botMetadata: {
          messageDisclaimerText: '',
          botResponseId: responseId
        }
      },

      ...botMsg
    },

    messageId: genId()
  }
}

// ============================================================
// SEND RICH HTML
// ============================================================

export async function sendRichHtml(
  socket,
  jid,
  opts = {},
  quoted,
  relayOptions = {}
) {
  if (typeof socket?.relayMessage !== 'function') {
    throw new TypeError(
      'socket.relayMessage tidak tersedia'
    )
  }

  const {
    message,
    messageId
  } = generateRichHtmlContent(
    opts.html,
    quoted,
    opts
  )

  await socket.relayMessage(
    jid,
    message,
    {
      messageId,
      ...relayOptions
    }
  )

  return {
    message,
    messageId
  }
}

// ============================================================
// UPLOAD UNENCRYPTED TO WHATSAPP
// ============================================================

export async function uploadUnencryptedToWA(
  buffer,
  waUploadToServer
) {
  if (!Buffer.isBuffer(buffer)) {
    throw new TypeError(
      'buffer wajib berupa Buffer'
    )
  }

  if (typeof waUploadToServer !== 'function') {
    throw new TypeError(
      'waUploadToServer wajib berupa function'
    )
  }

  const sha256B64 = createHash('sha256')
    .update(buffer)
    .digest('base64')

  const tmpPath = join(
    tmpdir(),
    `wa_upload_${randomUUID()}.png`
  )

  await fs.writeFile(tmpPath, buffer)

  try {
    const result = await waUploadToServer(
      tmpPath,
      {
        mediaType: 'image',
        fileEncSha256B64: sha256B64
      }
    )

    if (!result) {
      throw new Error(
        'WhatsApp upload tidak menghasilkan response'
      )
    }

    return {
      url:
        result.mediaUrl ||
        (
          result.directPath
            ? getUrlFromDirectPath(
                result.directPath
              )
            : null
        ),

      directPath: result.directPath
    }
  } finally {
    try {
      await fs.unlink(tmpPath)
    } catch {}
  }
}

// ============================================================
// MATHJAX WRAPPERS
// ============================================================

export async function latexToSvg(...args) {
  await loadMathjax()

  if (!convertLatexToSvg) {
    throw new Error(
      'convertLatexToSvg tidak tersedia'
    )
  }

  return convertLatexToSvg(...args)
}

export async function latexToPng(...args) {
  await loadMathjax()

  if (!convertLatexToPng) {
    throw new Error(
      'convertLatexToPng tidak tersedia'
    )
  }

  return convertLatexToPng(...args)
}

export async function renderLatexPng(...args) {
  await loadMathjax()

  if (!renderLatexToPng) {
    throw new Error(
      'renderLatexToPng tidak tersedia'
    )
  }

  return renderLatexToPng(...args)
}

// ============================================================
// DEFAULT EXPORT
// ============================================================

const MessageComposer = {
  genId,

  JS_KEYWORDS,
  PYTHON_KEYWORDS,
  LANGUAGE_KEYWORDS,

  CodeHighlightType,
  RichSubMessageType,

  tokenizeCode,

  buildRichContextInfo,
  buildBotForwardedMessage,

  generateTableContent,
  generateListContent,
  generateCodeBlockContent,

  generateLatexContent,
  generateLatexImageContent,
  generateLatexInlineImageContent,

  extractIE,
  createMarkdownPrimitive,

  convertSubmessageToSection,
  convertAllSubmessages,
  buildUnifiedResponse,

  generateMarkdownContent,
  captureUnifiedResponse,
  generateUnifiedResponseContent,
  generateRichMessageContent,

  generateRichHtmlContent,
  sendRichHtml,

  uploadUnencryptedToWA,

  loadMathjax,
  latexToSvg,
  latexToPng,
  renderLatexPng
}

Object.defineProperties(MessageComposer, {
  convertLatexToSvg: {
    enumerable: true,
    get: () => convertLatexToSvg
  },

  renderLatexToPng: {
    enumerable: true,
    get: () => renderLatexToPng
  },

  convertLatexToPng: {
    enumerable: true,
    get: () => convertLatexToPng
  }
})

export default MessageComposer
