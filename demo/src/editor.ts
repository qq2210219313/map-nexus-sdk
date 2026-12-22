import { basicSetup } from 'codemirror'
import { javascript } from '@codemirror/lang-javascript'
import { Compartment, EditorState, Prec } from '@codemirror/state'
import { oneDark } from '@codemirror/theme-one-dark'
import { EditorView, keymap } from '@codemirror/view'
import { createCoordinatePicker, type PickedCoordinate } from './coordinatePicker'

export type { PickedCoordinate } from './coordinatePicker'

export interface CodeEditor {
  getValue: () => string
  setValue: (value: string) => void
  setReadOnly: (readOnly: boolean) => void
  focus: () => void
  destroy: () => void
}

export interface CodeEditorOptions {
  parent: HTMLElement
  initialValue: string
  onChange: (value: string) => void
  onExecute: () => void
  pickOnMap: (signal: AbortSignal) => Promise<PickedCoordinate | null>
}

const cockpitTheme = EditorView.theme(
  {
    '&': {
      height: '100%',
      backgroundColor: 'transparent',
      color: '#dbe7ff',
      fontSize: '14px',
    },
    '.cm-content': {
      padding: '14px 0',
      caretColor: '#67e8f9',
    },
    '.cm-scroller': {
      fontFamily: "'JetBrains Mono', 'Cascadia Code', Consolas, monospace",
      lineHeight: '1.68',
      overflow: 'auto',
    },
    '.cm-gutters': {
      backgroundColor: 'rgba(4, 9, 22, 0.66)',
      color: '#465a80',
      border: 'none',
      paddingRight: '6px',
    },
    '.cm-lineNumbers .cm-gutterElement': {
      padding: '0 8px 0 10px',
    },
    '.cm-activeLine': {
      backgroundColor: 'rgba(79, 140, 255, 0.075)',
    },
    '.cm-activeLineGutter': {
      backgroundColor: 'rgba(79, 140, 255, 0.09)',
      color: '#93c5fd',
    },
    '&.cm-focused': {
      outline: 'none',
    },
    '.cm-selectionBackground, ::selection': {
      backgroundColor: 'rgba(79, 140, 255, 0.3) !important',
    },
    '.cm-cursor': {
      borderLeftColor: '#67e8f9',
    },
    '.cm-tooltip': {
      backgroundColor: '#0b1428',
      border: '1px solid rgba(110, 150, 255, 0.28)',
      borderRadius: '8px',
      boxShadow: '0 16px 36px rgba(0, 0, 0, 0.45)',
    },
    '.cm-tooltip-autocomplete ul li[aria-selected]': {
      backgroundColor: 'rgba(79, 140, 255, 0.28)',
      color: '#ffffff',
    },
    '.cm-panels': {
      backgroundColor: '#080f21',
      color: '#dbe7ff',
    },
    '.cm-searchMatch': {
      backgroundColor: 'rgba(250, 204, 21, 0.24)',
      outline: '1px solid rgba(250, 204, 21, 0.55)',
    },
    '.cm-coord-pick': {
      display: 'inline-flex',
      alignItems: 'center',
      justifyContent: 'center',
      width: '17px',
      height: '17px',
      marginLeft: '6px',
      verticalAlign: '-3px',
      border: '1px solid rgba(103, 232, 249, 0.28)',
      borderRadius: '5px',
      background: 'rgba(56, 189, 248, 0.09)',
      color: '#7dd3fc',
      cursor: 'pointer',
      opacity: '0.72',
      userSelect: 'none',
      transition: 'opacity 0.14s ease, background 0.14s ease, border-color 0.14s ease, box-shadow 0.14s ease',
    },
    '.cm-coord-pick:hover': {
      opacity: '1',
      borderColor: 'rgba(103, 232, 249, 0.62)',
      background: 'rgba(56, 189, 248, 0.2)',
      color: '#cffafe',
    },
    '.cm-coord-pick:focus-visible': {
      outline: '2px solid rgba(103, 232, 249, 0.55)',
      outlineOffset: '1px',
      opacity: '1',
    },
    '.cm-coord-pick.is-picking': {
      opacity: '1',
      borderColor: 'rgba(103, 232, 249, 0.9)',
      background: 'rgba(103, 232, 249, 0.24)',
      color: '#ecfeff',
      boxShadow: '0 0 0 3px rgba(103, 232, 249, 0.16)',
    },
    '.cm-coord-pick svg': {
      display: 'block',
      width: '11px',
      height: '11px',
      fill: 'none',
      stroke: 'currentColor',
      strokeWidth: '1.8',
      strokeLinecap: 'round',
      strokeLinejoin: 'round',
    },
  },
  { dark: true },
)

export function createCodeEditor(options: CodeEditorOptions): CodeEditor {
  const { parent, initialValue, onChange, onExecute, pickOnMap } = options
  const readOnlyCompartment = new Compartment()
  const readOnlyExtension = (readOnly: boolean) => [
    EditorState.readOnly.of(readOnly),
    EditorView.editorAttributes.of({ class: readOnly ? 'cm-demo-readonly' : '' }),
    EditorView.contentAttributes.of({ 'aria-readonly': String(readOnly) }),
  ]

  const executeKeymap = Prec.highest(
    keymap.of([
      {
        key: 'Mod-Enter',
        run: () => {
          onExecute()
          return true
        },
      },
    ]),
  )

  const state = EditorState.create({
    doc: initialValue,
    extensions: [
      basicSetup,
      javascript(),
      oneDark,
      cockpitTheme,
      EditorView.lineWrapping,
      executeKeymap,
      readOnlyCompartment.of(readOnlyExtension(false)),
      createCoordinatePicker({ pickOnMap }),
      EditorView.updateListener.of((update) => {
        if (update.docChanged) onChange(update.state.doc.toString())
      }),
    ],
  })

  const view = new EditorView({ state, parent })

  return {
    getValue: () => view.state.doc.toString(),
    setValue: (value: string) => {
      const current = view.state.doc.toString()
      if (current === value) return
      view.dispatch({
        changes: { from: 0, to: view.state.doc.length, insert: value },
        selection: { anchor: 0 },
        scrollIntoView: true,
      })
    },
    setReadOnly: (readOnly: boolean) => {
      view.dispatch({
        effects: readOnlyCompartment.reconfigure(readOnlyExtension(readOnly)),
      })
    },
    focus: () => view.focus(),
    destroy: () => view.destroy(),
  }
}
