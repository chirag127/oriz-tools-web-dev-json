import { beforeEach, expect, it, vi } from 'vitest'
import type { ReactElement, ReactNode } from 'react'
import type * as React from 'react'

// Shallow hook harness: exercise the actual user event handlers without a browser or provider.
const hooks = vi.hoisted(() => {
  const states = new Map<string, unknown[]>()
  let owner = 'main'
  let cursor = 0
  return {
    reset() { states.clear(); owner = 'main'; cursor = 0 },
    render(name = 'main') { owner = name; cursor = 0 },
    useState(initial: unknown) {
      let slots = states.get(owner)
      if (!slots) { slots = []; states.set(owner, slots) }
      const index = cursor++
      if (!(index in slots)) slots[index] = typeof initial === 'function' ? initial() : initial
      return [slots[index], (value: unknown) => {
        slots![index] = typeof value === 'function' ? value(slots![index]) : value
      }]
    },
    useRef(initial: unknown) { return this.useState({ current: initial })[0] },
  }
})
const transport = vi.hoisted(() => ({ chat: vi.fn(), create: vi.fn() }))
vi.mock('@chirag127/oriz-ai', () => ({ createAiClient: transport.create }))
vi.mock('react', async (original) => ({
  ...await original<typeof React>(),
  useState: hooks.useState,
  useRef: (initial: unknown) => hooks.useState({ current: initial })[0],
  useMemo: (factory: () => unknown) => factory(),
  useCallback: (callback: unknown) => callback,
  useEffect: () => {},
}))
vi.mock('@chirag127/oriz-shell/ui/alert', () => ({ Alert: 'Alert', AlertDescription: 'AlertDescription' }))
vi.mock('@chirag127/oriz-shell/ui/button', () => ({ Button: 'Button' }))
vi.mock('@chirag127/oriz-shell/ui/card', () => ({ Card: 'Card', CardContent: 'CardContent', CardAction: 'CardAction', CardHeader: 'CardHeader', CardTitle: 'CardTitle' }))
vi.mock('@chirag127/oriz-shell/ui/input', () => ({ Input: 'Input' }))
vi.mock('@chirag127/oriz-shell/ui/label', () => ({ Label: 'Label' }))
vi.mock('@chirag127/oriz-shell/ui/textarea', () => ({ Textarea: 'Textarea' }))
vi.mock('@chirag127/oriz-shell/ui/badge', () => ({ Badge: 'Badge' }))
vi.mock('@chirag127/oriz-shell/ui/native-select', () => ({ NativeSelect: 'NativeSelect', NativeSelectOption: 'NativeSelectOption' }))

type Element = ReactElement<Record<string, any>>
function elements(node: ReactNode): Element[] {
  if (Array.isArray(node)) return node.flatMap(elements)
  if (!node || typeof node !== 'object' || !('props' in node)) return []
  const element = node as Element
  return [element, ...elements(element.props.children)]
}
function control(tree: Element[], predicate: (element: Element) => boolean) {
  const element = tree.find(predicate)
  if (!element) throw new Error('Missing user control')
  return element.props
}
function button(tree: Element[], label: string) {
  return control(tree, e => e.type === 'Button' && e.props.children === label)
}
function text(node: ReactNode): string {
  if (Array.isArray(node)) return node.map(text).join('')
  if (node && typeof node === 'object' && 'props' in node) return text((node as Element).props.children)
  return typeof node === 'string' || typeof node === 'number' ? String(node) : ''
}
beforeEach(() => {
  hooks.reset()
  transport.chat.mockReset()
  transport.create.mockReset().mockReturnValue({ chat: transport.chat })
})

import JsonStudio from '../components/JsonStudio'
vi.mock('@chirag127/oriz-shell/ui/tabs', () => ({ Tabs: 'Tabs', TabsContent: 'TabsContent', TabsList: 'TabsList', TabsTrigger: 'TabsTrigger' }))
vi.mock('@chirag127/oz-file', () => ({ downloadBlob: vi.fn(), formatBytes: String, onDropZone: vi.fn(), readAsText: vi.fn() }))

function studio() { hooks.render('studio'); return elements(JsonStudio()) }
function render() {
  const tab = control(studio(), e => e.type === 'TabsContent' && e.props.value === 'ai')
  const panel = tab.children as Element
  hooks.render('ai')
  return elements((panel.type as (props: Record<string, any>) => ReactNode)(panel.props))
}
function input(value: string) { control(studio(), e => e.props.id === 'json-input').onChange({ target: { value } }) }

it('explains only on explicit request with the personal-data floor', async () => {
  input('{"name":"Ada"}')
  render()
  expect(transport.create).not.toHaveBeenCalled()
  transport.chat.mockReturnValue({ text: Promise.resolve('One object with a name string.') })
  await button(render(), 'Run AI').onClick()
  expect(transport.chat.mock.calls[0][0].privacy).toBe('no-log')
  expect(transport.chat.mock.calls[0][0].messages[1]).toEqual({ role: 'user', content: 'Explain this JSON:\n{"name":"Ada"}' })
  expect(control(render(), e => e.type === 'pre').children).toBe('One object with a name string.')
})

it('cleans a schema response and changes input only after Send to input', async () => {
  input('{"name":"Ada"}')
  button(render(), 'Infer schema').onClick()
  transport.chat.mockReturnValue({ text: Promise.resolve('```json\n{"type":"object"}\n```') })
  await button(render(), 'Run AI').onClick()
  expect(control(render(), e => e.type === 'pre').children).toBe('{"type":"object"}')
  expect(control(studio(), e => e.props.id === 'json-input').value).toBe('{"name":"Ada"}')
  button(render(), '← Send to input').onClick()
  expect(control(studio(), e => e.props.id === 'json-input').value).toBe('{"type":"object"}')
})

it('does not send invalid JSON and retains the input on provider failure', async () => {
  input('not json')
  await button(render(), 'Run AI').onClick()
  expect(transport.chat).not.toHaveBeenCalled()
  expect(render().some(e => text(e).includes('Provide valid JSON in the input first'))).toBe(true)
  input('{"name":"Ada"}')
  transport.chat.mockImplementation(() => ({ text: Promise.reject(new Error('offline')) }))
  await button(render(), 'Run AI').onClick()
  expect(render().some(e => text(e).includes('AI unavailable — offline. Core tools still work.'))).toBe(true)
  expect(control(studio(), e => e.props.id === 'json-input').value).toBe('{"name":"Ada"}')
})
