import { Alert, AlertDescription } from '@chirag127/oriz-ui/alert'
import { Badge } from '@chirag127/oriz-ui/badge'
import { Button } from '@chirag127/oriz-ui/button'
import { Card, CardAction, CardContent, CardHeader, CardTitle } from '@chirag127/oriz-ui/card'
import { Input } from '@chirag127/oriz-ui/input'
import { Label } from '@chirag127/oriz-ui/label'
import { NativeSelect, NativeSelectOption } from '@chirag127/oriz-ui/native-select'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@chirag127/oriz-ui/tabs'
import { downloadBlob, formatBytes, onDropZone, readAsText } from '@chirag127/oz-file'
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import type { DiffEntry } from '../lib/diff'
import { csvToJson, jsonToCsv } from '../lib/convert'
import { byteLength, formatJson, jsonStats, minifyJson, parseJson, repairJson, sortKeys } from '../lib/json'
import JsonTree from './JsonTree'

type Tab = 'format' | 'tree' | 'query' | 'convert' | 'diff' | 'ai'

const TABS: { id: Tab; label: string }[] = [
  { id: 'format', label: 'Format / Validate' },
  { id: 'tree', label: 'Tree' },
  { id: 'query', label: 'JSONPath' },
  { id: 'convert', label: 'JSON ↔ CSV' },
  { id: 'diff', label: 'Diff' },
  { id: 'ai', label: 'AI' },
]

const SAMPLE = `{
  "name": "oriz-json",
  "client_side": true,
  "features": ["format", "validate", "tree", "jsonpath", "csv", "diff", "sort"],
  "tree": {
    "trunk": { "branch": [1, 2, { "leaf": "amber" }] },
    "roots": null
  },
  "count": 7
}`

type Parsed = ReturnType<typeof parseJson>
type CopyFn = (v: string, l?: string) => void

function useDropZone(onFiles: (f: File[]) => void) {
  const ref = useRef<HTMLTextAreaElement | null>(null)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    return onDropZone(el, onFiles)
  }, [onFiles])
  return ref
}

export default function JsonStudio() {
  const [tab, setTab] = useState<Tab>('format')
  const [text, setText] = useState('')
  const [indent, setIndent] = useState<'2' | '4' | 'tab'>('2')
  const [copied, setCopied] = useState('')

  const parsed = useMemo(() => parseJson(text), [text])
  const stats = useMemo(
    () => (parsed.ok ? jsonStats(parsed.value, byteLength(text)) : null),
    [parsed, text],
  )

  const dropRef = useDropZone(
    useCallback((files: File[]) => {
      const f = files[0]
      if (f) readAsText(f).then(setText)
    }, []),
  )

  const copy = useCallback((val: string, label = 'output') => {
    navigator.clipboard.writeText(val).then(() => {
      setCopied(label)
      setTimeout(() => setCopied(''), 1200)
    })
  }, [])

  const indentVal = indent === 'tab' ? '\t' : Number(indent)

  const doFormat = () => {
    if (parsed.ok) setText(formatJson(parsed.value, indentVal))
  }
  const doMinify = () => {
    if (parsed.ok) setText(minifyJson(parsed.value))
  }
  const [repairMsg, setRepairMsg] = useState('')
  const doRepair = () => {
    const fixed = parseJson(repairJson(text))
    if (fixed.ok) {
      setText(formatJson(fixed.value, indentVal))
      setRepairMsg('Repaired.')
    } else setRepairMsg('Could not repair this text automatically: ' + fixed.error)
  }
  const doSort = (desc: boolean) => {
    if (parsed.ok) setText(formatJson(sortKeys(parsed.value, desc), indentVal))
  }

  return (
    <Tabs className="studio gap-6" value={tab} onValueChange={(v) => setTab(v as Tab)}>
      <TabsList aria-label="Tools" className="h-auto w-full flex-wrap justify-start">
        {TABS.map((t) => (
          <TabsTrigger key={t.id} value={t.id} className="flex-none">
            {t.label}
          </TabsTrigger>
        ))}
      </TabsList>

      <div className="editor-shell">
        <div className="editor-col">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <Label htmlFor="json-input" className="font-mono text-sm uppercase tracking-wider text-muted-foreground">
              Input JSON
            </Label>
            <div className="flex gap-2">
              <Button variant="outline" size="sm" onClick={() => setText(SAMPLE)}>
                Sample
              </Button>
              <Button variant="outline" size="sm" asChild>
                <label>
                  Open file
                  <input
                    type="file"
                    accept=".json,application/json,text/plain,.csv,.txt"
                    hidden
                    onChange={(e) => {
                      const f = e.target.files?.[0]
                      if (f) readAsText(f).then(setText)
                    }}
                  />
                </label>
              </Button>
              <Button variant="outline" size="sm" onClick={() => setText('')} disabled={!text}>
                Clear
              </Button>
            </div>
          </div>
          <textarea
            id="json-input"
            ref={dropRef}
            className="editor"
            spellCheck={false}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Paste JSON, drop a file, or click Sample…"
          />
          <StatusBar parsed={parsed} stats={stats} text={text} />
        </div>

        <div className="panel-col">
          <TabsContent value="format">
            <FormatPanel
              parsed={parsed}
              text={text}
              indent={indent}
              setIndent={setIndent}
              onFormat={doFormat}
              onMinify={doMinify}
              onSort={doSort}
              onRepair={doRepair}
              repairMsg={repairMsg}
              onCopy={copy}
              copied={copied}
            />
          </TabsContent>
          <TabsContent value="tree">
            <TreePanel parsed={parsed} />
          </TabsContent>
          <TabsContent value="query">
            <QueryPanel parsed={parsed} onCopy={copy} copied={copied} />
          </TabsContent>
          <TabsContent value="convert">
            <ConvertPanel text={text} setText={setText} onCopy={copy} copied={copied} />
          </TabsContent>
          <TabsContent value="diff">
            <DiffPanel left={text} />
          </TabsContent>
          <TabsContent value="ai">
            <AiPanel parsed={parsed} text={text} setText={setText} />
          </TabsContent>
        </div>
      </div>
    </Tabs>
  )
}

function Pane({ title, hint, children }: { title: string; hint?: ReactNode; children: ReactNode }) {
  return (
    <Card className="min-h-96">
      <CardHeader>
        <CardTitle>
          <h2 className="text-lg font-semibold">{title}</h2>
        </CardTitle>
        {hint && <CardAction className="text-sm text-muted-foreground">{hint}</CardAction>}
      </CardHeader>
      <CardContent>{children}</CardContent>
    </Card>
  )
}

function ErrorAlert({ children }: { children: ReactNode }) {
  return (
    <Alert variant="destructive">
      <AlertDescription className="text-destructive">{children}</AlertDescription>
    </Alert>
  )
}

function StatusBar({
  parsed,
  stats,
  text,
}: {
  parsed: Parsed
  stats: ReturnType<typeof jsonStats> | null
  text: string
}) {
  if (!text.trim())
    return (
      <div className="status status--idle">
        <span className="dot" /> Waiting for input
      </div>
    )
  if (!parsed.ok)
    return (
      <div className="status status--err" role="alert">
        <span className="dot" /> Invalid JSON — {parsed.error}
        {parsed.line != null && ` (line ${parsed.line}, col ${parsed.col})`}
      </div>
    )
  return (
    <div className="status status--ok">
      <span className="dot" /> Valid JSON
      {stats && (
        <span className="status-meta">
          {formatBytes(stats.bytes)} · {stats.nodes} nodes · {stats.keys} keys · depth {stats.maxDepth}
        </span>
      )}
    </div>
  )
}

function Output({
  value,
  copied,
  onCopy,
  filename,
  mime = 'application/json',
}: {
  value: string
  copied: string
  onCopy: CopyFn
  filename: string
  mime?: string
}) {
  return (
    <div>
      <div className="mb-2 flex gap-2">
        <Button variant="outline" size="sm" onClick={() => onCopy(value, 'output')}>
          {copied === 'output' ? 'Copied!' : 'Copy'}
        </Button>
        <Button
          variant="outline"
          size="sm"
          onClick={() => downloadBlob(new Blob([value], { type: mime }), filename)}
        >
          Download
        </Button>
      </div>
      <pre className="output-pre">{value}</pre>
    </div>
  )
}

function EmptyState({ text }: { text: string }) {
  return (
    <div className="rounded-md border border-dashed px-4 py-8 text-center text-sm text-muted-foreground">
      {text.trim() ? 'Fix the JSON to see output here.' : 'Paste or drop JSON to begin.'}
    </div>
  )
}

function FormatPanel({
  parsed,
  text,
  indent,
  setIndent,
  onFormat,
  onMinify,
  onSort,
  onRepair,
  repairMsg,
  onCopy,
  copied,
}: {
  parsed: Parsed
  text: string
  indent: '2' | '4' | 'tab'
  setIndent: (v: '2' | '4' | 'tab') => void
  onFormat: () => void
  onMinify: () => void
  onSort: (desc: boolean) => void
  onRepair: () => void
  repairMsg: string
  onCopy: CopyFn
  copied: string
}) {
  return (
    <Pane title="Format, minify, sort">
      <div className="flex flex-wrap items-end gap-2">
        <div className="grid gap-1">
          <Label htmlFor="indent" className="text-sm uppercase tracking-wide text-muted-foreground">
            Indent
          </Label>
          <NativeSelect
            id="indent"
            value={indent}
            onChange={(e) => setIndent(e.target.value as '2' | '4' | 'tab')}
          >
            <NativeSelectOption value="2">2 spaces</NativeSelectOption>
            <NativeSelectOption value="4">4 spaces</NativeSelectOption>
            <NativeSelectOption value="tab">Tab</NativeSelectOption>
          </NativeSelect>
        </div>
        <Button onClick={onFormat} disabled={!parsed.ok}>
          Beautify
        </Button>
        <Button variant="outline" onClick={onMinify} disabled={!parsed.ok}>
          Minify
        </Button>
        <Button variant="outline" onClick={() => onSort(false)} disabled={!parsed.ok}>
          Sort keys A→Z
        </Button>
        <Button variant="outline" onClick={() => onSort(true)} disabled={!parsed.ok}>
          Sort Z→A
        </Button>
      </div>
      {!parsed.ok && text.trim() !== '' && (
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" onClick={onRepair}>
            Repair JSON
          </Button>
          <span className="text-sm text-muted-foreground" aria-live="polite">
            {repairMsg || 'Fixes comments, trailing commas, single quotes and bare keys.'}
          </span>
        </div>
      )}
      {parsed.ok ? (
        <Output value={text} copied={copied} onCopy={onCopy} filename="formatted.json" />
      ) : (
        <EmptyState text={text} />
      )}
    </Pane>
  )
}

function TreePanel({ parsed }: { parsed: Parsed }) {
  return (
    <Pane title="Tree viewer">
      {parsed.ok ? <JsonTree data={parsed.value} /> : <EmptyState text="" />}
    </Pane>
  )
}

function QueryPanel({
  parsed,
  onCopy,
  copied,
}: {
  parsed: Parsed
  onCopy: CopyFn
  copied: string
}) {
  const [q, setQ] = useState('$..*')
  const [result, setResult] = useState('')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)

  const run = useCallback(async () => {
    if (!parsed.ok) return
    setBusy(true)
    setErr('')
    try {
      const { JSONPath } = await import('jsonpath-plus')
      const res = JSONPath({ path: q, json: parsed.value as object })
      setResult(JSON.stringify(res, null, 2))
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e))
      setResult('')
    } finally {
      setBusy(false)
    }
  }, [q, parsed])

  return (
    <Pane
      title="JSONPath query"
      hint={
        <a
          className="underline underline-offset-4"
          href="https://github.com/JSONPath-Plus/JSONPath#syntax"
          target="_blank"
          rel="noopener"
        >
          syntax
        </a>
      }
    >
      <div className="flex flex-wrap items-center gap-2">
        <Input
          className="min-w-48 flex-1 font-mono"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && run()}
          placeholder="$.store.book[*].author"
          aria-label="JSONPath expression"
          spellCheck={false}
        />
        <Button onClick={run} disabled={!parsed.ok || busy}>
          {busy ? 'Loading…' : 'Run'}
        </Button>
      </div>
      <div className="flex flex-wrap gap-1.5">
        {['$..*', '$.features[*]', '$..leaf', '$.count'].map((ex) => (
          <Button key={ex} variant="outline" size="xs" className="font-mono" onClick={() => setQ(ex)}>
            {ex}
          </Button>
        ))}
      </div>
      {err && <ErrorAlert>{err}</ErrorAlert>}
      {result ? (
        <Output value={result} copied={copied} onCopy={onCopy} filename="query-result.json" />
      ) : (
        <EmptyState text={parsed.ok ? '' : ' '} />
      )}
    </Pane>
  )
}

function ConvertPanel({
  text,
  setText,
  onCopy,
  copied,
}: {
  text: string
  setText: (v: string) => void
  onCopy: CopyFn
  copied: string
}) {
  const [out, setOut] = useState('')
  const [err, setErr] = useState('')
  const [csvMode, setCsvMode] = useState<'spreadsheet' | 'interchange'>('spreadsheet')
  const [outputFormat, setOutputFormat] = useState<'json' | 'csv'>('csv')
  const [outputCsvMode, setOutputCsvMode] = useState<'spreadsheet' | 'interchange'>('spreadsheet')

  const toCsv = () => {
    setErr('')
    const p = parseJson(text)
    if (!p.ok) return setErr('Input is not valid JSON')
    try {
      setOut(jsonToCsv(p.value, ',', csvMode))
      setOutputFormat('csv')
      setOutputCsvMode(csvMode)
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e))
    }
  }
  const toJson = () => {
    setErr('')
    try {
      setOut(JSON.stringify(csvToJson(text), null, 2))
      setOutputFormat('json')
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e))
    }
  }

  return (
    <Pane title="JSON ↔ CSV">
      <div className="grid gap-1">
        <Label htmlFor="csv-export-mode">CSV export mode</Label>
        <NativeSelect
          id="csv-export-mode"
          value={csvMode}
          onChange={(e) => setCsvMode(e.target.value as 'spreadsheet' | 'interchange')}
        >
          <NativeSelectOption value="spreadsheet">Spreadsheet-safe</NativeSelectOption>
          <NativeSelectOption value="interchange">Lossless CSV interchange (not spreadsheet-safe)</NativeSelectOption>
        </NativeSelect>
      </div>
      <p className="text-sm text-muted-foreground">
        {csvMode === 'spreadsheet'
          ? 'Spreadsheet-safe export prefixes potentially dangerous headers and values with an apostrophe, changing their text.'
          : 'Warning: lossless CSV interchange preserves exported cell text but can execute formulas in spreadsheet software. Use only with trusted data and non-spreadsheet consumers. CSV→JSON may change value types.'}
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <Button onClick={toCsv}>JSON → CSV</Button>
        <Button variant="outline" onClick={toJson}>
          CSV → JSON
        </Button>
        {out && (
          <Button variant="outline" onClick={() => setText(out)}>
            ← Send to input
          </Button>
        )}
      </div>
      <p className="text-sm text-muted-foreground">
        JSON→CSV needs a top-level array. CSV→JSON reads row 1 as header and coerces numbers, booleans and null.
      </p>
      {err && <ErrorAlert>{err}</ErrorAlert>}
      {out ? (
        <>
          {outputFormat === 'csv' && (
            <p className="text-sm text-muted-foreground">
              {outputCsvMode === 'spreadsheet'
                ? 'Output: spreadsheet-safe CSV (dangerous cell text is prefixed).'
                : 'Output: lossless CSV interchange. Warning: opening it in spreadsheet software may execute formulas.'}
            </p>
          )}
          <Output
            value={out}
            copied={copied}
            onCopy={onCopy}
            filename={outputFormat === 'json' ? 'converted.json' : 'converted.csv'}
            mime={outputFormat === 'json' ? 'application/json' : 'text/csv'}
          />
        </>
      ) : (
        <EmptyState text=" " />
      )}
    </Pane>
  )
}

function DiffPanel({ left }: { left: string }) {
  const [right, setRight] = useState('')
  const [entries, setEntries] = useState<DiffEntry[] | null>(null)
  const [summary, setSummary] = useState<{ added: number; removed: number; changed: number } | null>(
    null,
  )
  const [err, setErr] = useState('')

  const run = async () => {
    setErr('')
    const l = parseJson(left)
    const r = parseJson(right)
    if (!l.ok) return setErr('Left (input) JSON is invalid')
    if (!r.ok) return setErr('Right JSON is invalid')
    const { diffJson, summarize } = await import('../lib/diff')
    const d = diffJson(l.value, r.value)
    setEntries(d)
    setSummary(summarize(d))
  }

  return (
    <Pane title="Diff two JSONs">
      <p className="text-sm text-muted-foreground">Left = the input editor. Paste the second JSON below.</p>
      <textarea
        className="editor editor--diff"
        spellCheck={false}
        value={right}
        onChange={(e) => setRight(e.target.value)}
        placeholder="Paste the second JSON here…"
        aria-label="Right JSON"
      />
      <div>
        <Button onClick={run}>Compare</Button>
      </div>
      {err && <ErrorAlert>{err}</ErrorAlert>}
      {summary && (
        <div className="flex flex-wrap gap-2">
          <Badge className="diff-pill diff-pill--add" variant="outline">
            +{summary.added} added
          </Badge>
          <Badge className="diff-pill diff-pill--rem" variant="outline">
            −{summary.removed} removed
          </Badge>
          <Badge className="diff-pill diff-pill--chg" variant="outline">
            ~{summary.changed} changed
          </Badge>
        </div>
      )}
      {entries && (
        <div className="diff-list">
          {entries.length === 0 ? (
            <div className="status status--ok">
              <span className="dot" /> Identical
            </div>
          ) : (
            entries.map((e, i) => (
              <div key={`${e.path}-${i}`} className={`diff-row diff-row--${e.kind}`}>
                <code className="diff-path">{e.path}</code>
                <span className="diff-detail">
                  {e.kind === 'add' && <ins>{JSON.stringify(e.right)}</ins>}
                  {e.kind === 'remove' && <del>{JSON.stringify(e.left)}</del>}
                  {e.kind === 'change' && (
                    <>
                      <del>{JSON.stringify(e.left)}</del> <span aria-hidden="true">→</span>{' '}
                      <ins>{JSON.stringify(e.right)}</ins>
                    </>
                  )}
                </span>
              </div>
            ))
          )}
        </div>
      )}
    </Pane>
  )
}

function AiPanel({
  parsed,
  text,
  setText,
}: {
  parsed: Parsed
  text: string
  setText: (v: string) => void
}) {
  const [mode, setMode] = useState<'explain' | 'generate' | 'schema'>('explain')
  const [prompt, setPrompt] = useState('')
  const [out, setOut] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')

  const run = async () => {
    setBusy(true)
    setErr('')
    setOut('')
    try {
      // Keep the optional AI bundle off first paint; load only after the user's action.
      const { createAiClient } = await import('@chirag127/oriz-ai')
      let system = ''
      let userPrompt = ''
      if (mode === 'explain') {
        if (!parsed.ok) throw new Error('Provide valid JSON in the input first')
        system =
          'You explain JSON structure to developers. Be concise, use bullet points, name the top-level shape, key fields and their types. Plain text, no markdown fences.'
        userPrompt = `Explain this JSON:\n${text.slice(0, 6000)}`
      } else if (mode === 'schema') {
        if (!parsed.ok) throw new Error('Provide valid JSON in the input first')
        system =
          'You output a JSON Schema (draft-07) for the given JSON. Return ONLY the schema as valid JSON, no prose, no code fences.'
        userPrompt = `Infer a JSON Schema for:\n${text.slice(0, 6000)}`
      } else {
        system =
          'You generate realistic sample JSON from a description. Return ONLY valid JSON, no prose, no code fences.'
        userPrompt = prompt || 'a user profile with nested address and a list of orders'
      }
      const res = await createAiClient().chat({
        messages: [
          { role: 'system', content: system },
          { role: 'user', content: userPrompt },
        ],
        privacy: 'no-log',
      }).text
      const cleaned = res
        .replace(/^```(?:json)?\n?/i, '')
        .replace(/```$/i, '')
        .trim()
      setOut(cleaned)
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }

  const canSend = mode !== 'explain' && out && (out.trim().startsWith('{') || out.trim().startsWith('['))

  return (
    <Pane title="AI assist" hint="optional · powered by Oriz AI">
      <p className="text-sm text-muted-foreground">
        AI sends your input to eligible providers and may retry with another provider. The no-log floor excludes
        providers with unknown logging, but cannot verify their practices. Avoid confidential or personal information.
      </p>
      <div className="flex flex-wrap gap-2">
        {(['explain', 'schema', 'generate'] as const).map((m) => (
          <Button
            key={m}
            size="sm"
            variant={mode === m ? 'default' : 'outline'}
            aria-pressed={mode === m}
            onClick={() => setMode(m)}
          >
            {m === 'explain' ? 'Explain structure' : m === 'schema' ? 'Infer schema' : 'Generate sample'}
          </Button>
        ))}
      </div>
      {mode === 'generate' && (
        <textarea
          className="editor editor--diff"
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          placeholder="Describe the JSON you want, e.g. 'a blog post with author, tags, comments'"
          aria-label="Description"
        />
      )}
      <div className="flex flex-wrap items-center gap-2">
        <Button onClick={run} disabled={busy}>
          {busy ? 'Thinking…' : 'Run AI'}
        </Button>
        {canSend && (
          <Button variant="outline" onClick={() => setText(out)}>
            ← Send to input
          </Button>
        )}
      </div>
      {err && <ErrorAlert>AI unavailable — {err}. Core tools still work.</ErrorAlert>}
      {out && <pre className="output-pre">{out}</pre>}
      {!out && !busy && !err && (
        <div className="rounded-md border border-dashed px-4 py-8 text-center text-sm text-muted-foreground">
          AI is optional polish. All other tools work fully offline.
        </div>
      )}
    </Pane>
  )
}
