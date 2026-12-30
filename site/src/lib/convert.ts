/** Flatten a nested value into dot/bracket path → primitive rows. */
export interface FlatRow {
  path: string
  value: unknown
}

export function flatten(value: unknown, prefix = ''): FlatRow[] {
  const rows: FlatRow[] = []
  const rec = (v: unknown, path: string) => {
    if (Array.isArray(v)) {
      if (v.length === 0) rows.push({ path, value: [] })
      v.forEach((item, i) => rec(item, path ? `${path}.${i}` : String(i)))
    } else if (v && typeof v === 'object') {
      const entries = Object.entries(v as Record<string, unknown>)
      if (entries.length === 0) rows.push({ path, value: {} })
      for (const [k, val] of entries) rec(val, path ? `${path}.${k}` : k)
    } else {
      rows.push({ path, value: v })
    }
  }
  rec(value, prefix)
  return rows
}

function csvCell(v: unknown, delimiter: string, spreadsheetSafe: boolean): string {
  let s = v == null ? '' : typeof v === 'object' ? JSON.stringify(v) : String(v)
  // Spreadsheet programs can interpret formulas after leading whitespace or controls.
  // Prefix leading controls too, even when they are not followed by a formula.
  if (spreadsheetSafe && /^[\s\u0000-\u001f\u007f-\u009f]*[=+\-@＝＋－＠\u0000-\u001f\u007f-\u009f]/u.test(s)) {
    s = `'${s}`
  }
  const needs = s.includes(delimiter) || /["\n\r]/.test(s)
  return needs ? `"${s.replace(/"/g, '""')}"` : s
}

/**
 * JSON → CSV. Input must be an array of objects (rows) OR array of primitives.
 * Column union is derived from all row keys, order = first-seen.
 * Spreadsheet mode prefixes potentially dangerous cells; interchange leaves cell text unchanged.
 */
export function jsonToCsv(value: unknown, delimiter = ',', mode: 'spreadsheet' | 'interchange' = 'interchange'): string {
  if (!Array.isArray(value)) throw new Error('CSV export needs a top-level JSON array')
  if (value.length === 0) return ''
  const allObjects = value.every((r) => r && typeof r === 'object' && !Array.isArray(r))
  if (!allObjects) {
    // array of scalars/mixed → single "value" column
    const header = 'value'
    const body = value.map((r) => csvCell(r, delimiter, mode === 'spreadsheet')).join('\n')
    return `${header}\n${body}`
  }
  const cols: string[] = []
  for (const row of value) {
    for (const k of Object.keys(row as Record<string, unknown>)) {
      if (!cols.includes(k)) cols.push(k)
    }
  }
  const spreadsheetSafe = mode === 'spreadsheet'
  const head = cols.map((c) => csvCell(c, delimiter, spreadsheetSafe)).join(delimiter)
  const lines = (value as Record<string, unknown>[]).map((row) =>
    cols.map((c) => csvCell(Object.hasOwn(row, c) ? row[c] : undefined, delimiter, spreadsheetSafe)).join(delimiter),
  )
  return [head, ...lines].join('\n')
}

/** Split a CSV line respecting quotes. */
export function splitCsvLine(line: string, delimiter = ','): string[] {
  const out: string[] = []
  let cur = ''
  let inQuotes = false
  for (let i = 0; i < line.length; i++) {
    const ch = line[i]
    if (inQuotes) {
      if (ch === '"') {
        if (line[i + 1] === '"') {
          cur += '"'
          i++
        } else inQuotes = false
      } else cur += ch
    } else if (ch === '"') {
      inQuotes = true
    } else if (ch === delimiter) {
      out.push(cur)
      cur = ''
    } else cur += ch
  }
  out.push(cur)
  return out
}

function coerce(s: string): unknown {
  if (s === '') return ''
  if (s === 'true') return true
  if (s === 'false') return false
  if (s === 'null') return null
  if (/^-?\d+(\.\d+)?([eE][+-]?\d+)?$/.test(s)) return Number(s)
  return s
}

/** Parse CSV text into rows. Quoted cells may hold delimiters, quotes and line breaks. Strips a BOM. */
export function parseCsv(text: string, delimiter = ','): string[][] {
  const src = text.replace(/^﻿/, '')
  const rows: string[][] = []
  let row: string[] = []
  let cur = ''
  let inQuotes = false
  for (let i = 0; i < src.length; i++) {
    const ch = src[i]
    if (inQuotes) {
      if (ch === '"') {
        if (src[i + 1] === '"') {
          cur += '"'
          i++
        } else inQuotes = false
      } else cur += ch
    } else if (ch === '"') {
      inQuotes = true
    } else if (ch === delimiter) {
      row.push(cur)
      cur = ''
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && src[i + 1] === '\n') i++
      row.push(cur)
      rows.push(row)
      row = []
      cur = ''
    } else cur += ch
  }
  if (cur !== '' || row.length > 0) {
    row.push(cur)
    rows.push(row)
  }
  return rows.filter((r) => r.some((c) => c.trim() !== ''))
}

/** CSV → JSON array of objects. First row = header. */
export function csvToJson(text: string, delimiter = ','): unknown[] {
  const rows = parseCsv(text, delimiter)
  if (rows.length === 0) return []
  const header = rows[0]
  return rows.slice(1).map((cells) =>
    Object.fromEntries(header.map((h, i) => [h, coerce(cells[i] ?? '')])),
  )
}
