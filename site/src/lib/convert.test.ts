import { describe, it, expect } from 'vitest'
import { jsonToCsv, csvToJson, parseCsv, splitCsvLine, flatten } from './convert'

describe('jsonToCsv', () => {
  it('leaves missing prototype-named columns empty instead of exporting inherited values', () => {
    expect(jsonToCsv([JSON.parse('{"constructor":"own","toString":"text","__proto__":"data"}'), {}])).toBe('constructor,toString,__proto__\nown,text,data\n,,')
  })
  it('array of objects with union columns', () => {
    const csv = jsonToCsv([{ a: 1, b: 2 }, { a: 3, c: 4 }])
    expect(csv).toBe('a,b,c\n1,2,\n3,,4')
  })
  it('quotes cells with commas', () => {
    expect(jsonToCsv([{ a: 'x,y' }])).toBe('a\n"x,y"')
  })
  it('array of scalars → value column', () => {
    expect(jsonToCsv([1, 2, 3])).toBe('value\n1\n2\n3')
  })
  it('throws on non-array', () => {
    expect(() => jsonToCsv({ a: 1 })).toThrow()
  })
  it('protects formula-leading headers and values after whitespace and controls', () => {
    const row = {
      '=header': '=SUM(1,2)',
      ' \t+header': '\t+cmd',
      '\r-header': '\n-42',
      '\u00a0@header': '\u0001@cmd',
      normal: 'ordinary',
    }
    expect(parseCsv(jsonToCsv([row], ',', 'spreadsheet'))).toEqual([
      ["'=header", "' \t+header", "'\r-header", "'\u00a0@header", 'normal'],
      ["'=SUM(1,2)", "'\t+cmd", "'\n-42", "'\u0001@cmd", 'ordinary'],
    ])
  })
  it('protects fullwidth formula characters in headers and values', () => {
    const row = { '＝header': '＝1', ' ＋header': ' ＋cmd', '－header': '－42', '＠header': '＠cmd' }
    expect(parseCsv(jsonToCsv([row], ',', 'spreadsheet'))).toEqual([
      ["'＝header", "' ＋header", "'－header", "'＠header"],
      ["'＝1", "' ＋cmd", "'－42", "'＠cmd"],
    ])
  })
  it('protects leading controls and negative numbers, including in scalar arrays', () => {
    expect(parseCsv(jsonToCsv(['\tplain', ' \rplain', '\u0085plain', ' \ufeff=1', -42, '  safe'], ',', 'spreadsheet'))).toEqual([
      ['value'], ["'\tplain"], ["' \rplain"], ["'\u0085plain"], ["' \ufeff=1"], ["'-42"], ['  safe'],
    ])
  })
  it('quotes protected headers and values with delimiters, quotes and newlines', () => {
    const csv = jsonToCsv([{ '=a;b': '=say "hello";\nnext' }], ';', 'spreadsheet')
    expect(csv).toBe('"\'=a;b"\n"\'=say ""hello"";\nnext"')
    expect(parseCsv(csv, ';')).toEqual([["'=a;b"], ["'=say \"hello\";\nnext"]])
  })
  it('keeps dangerous text unchanged for interchange and round trips it', () => {
    const rows = [{ '=header': '=SUM(1,2)', ' \t+name': '\n@value', safe: 'quoted "text"' }]
    const csv = jsonToCsv(rows, ',', 'interchange')
    expect(parseCsv(csv)).toEqual([
      ['=header', ' \t+name', 'safe'],
      ['=SUM(1,2)', '\n@value', 'quoted "text"'],
    ])
    expect(csvToJson(csv)).toEqual(rows)
  })
})

describe('csvToJson', () => {
  it('preserves prototype-named headers as own JSON fields', () => {
    const result = csvToJson('__proto__,constructor,toString\nkept,also kept,last')
    expect(JSON.stringify(result)).toBe('[{"__proto__":"kept","constructor":"also kept","toString":"last"}]')
    expect(Object.getPrototypeOf(result[0])).toBe(Object.prototype)
  })
  it('parses with header + coercion', () => {
    expect(csvToJson('a,b\n1,true\n2,false')).toEqual([
      { a: 1, b: true },
      { a: 2, b: false },
    ])
  })
  it('roundtrips through jsonToCsv', () => {
    const data = [{ x: 1, y: 'hi' }, { x: 2, y: 'yo' }]
    expect(csvToJson(jsonToCsv(data))).toEqual(data)
  })
})

describe('splitCsvLine', () => {
  it('handles escaped quotes', () => {
    expect(splitCsvLine('"a""b",c')).toEqual(['a"b', 'c'])
  })
})

describe('flatten', () => {
  it('produces dot paths', () => {
    const rows = flatten({ a: { b: 1 }, c: [2, 3] })
    expect(rows).toContainEqual({ path: 'a.b', value: 1 })
    expect(rows).toContainEqual({ path: 'c.0', value: 2 })
  })
})

describe('csv quality', () => {
  it('quotes cells that contain a non-comma delimiter', () => {
    expect(jsonToCsv([{ a: 'x;y', b: 1 }], ';')).toBe('a;b\n"x;y";1')
    expect(jsonToCsv([{ a: 'x\ty' }], '\t')).toBe('a\n"x\ty"')
  })
  it('reads quoted cells that span lines', () => {
    expect(csvToJson('a,b\n"line1\nline2",2\n')).toEqual([{ a: 'line1\nline2', b: 2 }])
  })
  it('reads CRLF files and a BOM', () => {
    expect(csvToJson('\uFEFFa,b\r\n1,2\r\n')).toEqual([{ a: 1, b: 2 }])
  })
  it('round trips tricky cells', () => {
    const rows = [{ a: 'he said "hi"', b: 'x,y', c: 'l1\nl2' }]
    expect(csvToJson(jsonToCsv(rows))).toEqual(rows)
  })
})
