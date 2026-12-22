import { syntaxTree } from '@codemirror/language'
import { StateEffect, type EditorState, type Extension, type Range } from '@codemirror/state'
import { Decoration, EditorView, ViewPlugin, WidgetType, type DecorationSet, type ViewUpdate } from '@codemirror/view'
import type { SyntaxNode } from '@lezer/common'

/** 地图上拾取到的经纬高 */
export interface PickedCoordinate {
  lng: number
  lat: number
  height: number
}

export interface CoordinatePickerOptions {
  /**
   * 进入地图选点。返回 Promise：
   * - 用户在地图上点击后 resolve 选中的经纬高
   * - 用户按 Esc / 再次点击图标 / 编辑代码后 resolve null（选点取消）
   * signal 会在取消时 abort，用于清理地图事件订阅。
   */
  pickOnMap: (signal: AbortSignal) => Promise<PickedCoordinate | null>
}

interface ArrayRange {
  from: number
  to: number
}

const refreshPickEffect = StateEffect.define<null>()

const ICON_SVG =
  '<svg viewBox="0 0 24 24" aria-hidden="true">' +
  '<circle cx="12" cy="12" r="6.5" />' +
  '<path d="M12 2.5v3.5M12 18v3.5M2.5 12H6M18 12h3.5" />' +
  '<circle cx="12" cy="12" r="1.2" fill="currentColor" stroke="none" />' +
  '</svg>'

/** 每个数组元素的节点类型必须看起来是一个数值表达式 */
function isNumericExpression(node: SyntaxNode): boolean {
  switch (node.type.name) {
    case 'Number':
    case 'VariableName':
    case 'MemberExpression':
    case 'CallExpression':
    case 'PostfixExpression':
    case 'BinaryExpression':
    case 'ConditionalExpression':
      return true
    case 'ParenthesizedExpression': {
      for (let child = node.firstChild; child; child = child.nextSibling) {
        if (child.type.name === '(' || child.type.name === ')') continue
        return isNumericExpression(child)
      }
      return false
    }
    case 'UnaryExpression': {
      // 只接受 -x / +x / ~x 这类数值运算；!x、typeof x、void x 都不算
      for (let child = node.firstChild; child; child = child.nextSibling) {
        if (child.type.name === 'ArithOp') return true
      }
      return false
    }
    default:
      return false
  }
}

/** 取出 ArrayExpression 的直接元素节点（忽略括号、逗号与注释） */
function arrayElements(node: SyntaxNode): SyntaxNode[] {
  const elements: SyntaxNode[] = []
  for (let child = node.firstChild; child; child = child.nextSibling) {
    const name = child.type.name
    if (name === '[' || name === ']' || name === ',' || name === 'LineComment' || name === 'BlockComment') continue
    elements.push(child)
  }
  return elements
}

/**
 * 找出文档中所有“经纬高”数组：恰好三个元素，且每个元素都是数值表达式。
 * 例如 [CENTER.lng - 0.009, CENTER.lat - 0.006, 0]、[10, 20, 0]。
 */
export function findCoordinateArrays(state: EditorState): ArrayRange[] {
  const ranges: ArrayRange[] = []
  syntaxTree(state).iterate({
    enter: (ref) => {
      if (ref.name !== 'ArrayExpression') return
      const elements = arrayElements(ref.node)
      if (elements.length !== 3) return
      if (!elements.every((element) => isNumericExpression(element))) return
      ranges.push({ from: ref.from, to: ref.to })
    },
  })
  return ranges
}

/** 将拾取结果格式化为编辑器里的 [lng, lat, height] 字面量 */
export function formatPickedCoordinate(value: PickedCoordinate): string {
  const round = (input: number, digits: number): number => {
    const factor = 10 ** digits
    const result = Math.round((input + Number.EPSILON) * factor) / factor
    return Object.is(result, -0) ? 0 : result
  }
  const lng = round(value.lng, 6)
  const lat = round(value.lat, 6)
  const height = round(value.height, 2)
  return `[${lng}, ${lat}, ${height}]`
}

class CoordinatePickWidget extends WidgetType {
  constructor(
    private readonly range: ArrayRange,
    private readonly active: boolean,
    private readonly onToggle: (range: ArrayRange) => void,
  ) {
    super()
  }

  override eq(other: WidgetType): boolean {
    return (
      other instanceof CoordinatePickWidget &&
      other.range.from === this.range.from &&
      other.range.to === this.range.to &&
      other.active === this.active
    )
  }

  override toDOM(): HTMLElement {
    const button = document.createElement('span')
    button.className = `cm-coord-pick${this.active ? ' is-picking' : ''}`
    button.setAttribute('role', 'button')
    button.setAttribute('tabindex', '0')
    button.dataset.coordinatePick = 'true'
    button.setAttribute('aria-pressed', String(this.active))
    button.setAttribute('aria-label', this.active ? '取消地图选点' : '在地图上选点（经纬高）')
    button.title = this.active ? '取消选点' : '在地图上选点'
    button.innerHTML = ICON_SVG

    const activate = (event: Event): void => {
      event.preventDefault()
      event.stopPropagation()
      this.onToggle(this.range)
    }
    button.addEventListener('click', activate)
    button.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' || event.key === ' ') activate(event)
    })
    return button
  }

  override ignoreEvent(): boolean {
    return true
  }
}

function buildDecorations(state: EditorState, active: ArrayRange | null, onToggle: (range: ArrayRange) => void): DecorationSet {
  const widgets: Range<Decoration>[] = []
  for (const range of findCoordinateArrays(state)) {
    const isActive = active !== null && active.from === range.from && active.to === range.to
    widgets.push(
      Decoration.widget({
        widget: new CoordinatePickWidget(range, isActive, onToggle),
        side: 1,
      }).range(range.to),
    )
  }
  return Decoration.set(widgets, true)
}

class CoordinatePickPlugin {
  decorations: DecorationSet
  private active: ArrayRange | null = null
  private controller: AbortController | null = null
  private token = 0

  constructor(
    private readonly view: EditorView,
    private readonly pickOnMap: CoordinatePickerOptions['pickOnMap'],
  ) {
    this.decorations = buildDecorations(view.state, null, (range) => this.toggle(range))
  }

  update(update: ViewUpdate): void {
    let refresh = false
    for (const transaction of update.transactions) {
      for (const effect of transaction.effects) {
        if (effect.is(refreshPickEffect)) refresh = true
      }
    }
    // When background parsing finishes CodeMirror dispatches a Language.setState transaction.
    const treeChanged = syntaxTree(update.state) !== syntaxTree(update.startState)
    if (update.docChanged && this.active) {
      // 编辑代码后，原来的数组位置不再可靠，直接取消本次选点
      this.cancelActive()
      refresh = true
    }
    if (update.docChanged || update.viewportChanged || refresh || treeChanged) {
      this.decorations = buildDecorations(update.view.state, this.active, (range) => this.toggle(range))
    }
  }

  destroy(): void {
    this.cancelActive()
  }

  private cancelActive(): void {
    this.controller?.abort()
    this.controller = null
    this.active = null
    this.token += 1
  }

  private refresh(): void {
    this.view.dispatch({ effects: refreshPickEffect.of(null) })
  }

  private toggle(range: ArrayRange): void {
    if (this.active && this.active.from === range.from && this.active.to === range.to) {
      this.cancelActive()
      this.refresh()
      return
    }

    this.cancelActive()
    const controller = new AbortController()
    this.controller = controller
    this.active = { ...range }
    this.token += 1
    const token = this.token
    this.refresh()

    void this.pickOnMap(controller.signal)
      .then((picked) => {
        if (token !== this.token) return
        this.controller = null
        this.active = null
        if (picked) {
          this.apply(range, picked)
        } else {
          this.refresh()
        }
      })
      .catch((error: unknown) => {
        if (token !== this.token) return
        this.controller = null
        this.active = null
        console.error('[xingshu-demo] 地图选点失败', error)
        this.refresh()
      })
  }

  private apply(range: ArrayRange, picked: PickedCoordinate): void {
    const state = this.view.state
    if (range.to > state.doc.length) {
      this.refresh()
      return
    }
    const text = formatPickedCoordinate(picked)
    this.view.dispatch({
      changes: { from: range.from, to: range.to, insert: text },
      selection: { anchor: range.from + text.length },
      effects: refreshPickEffect.of(null),
      scrollIntoView: true,
    })
  }
}

/** CodeMirror 扩展：给每个经纬高数组右侧渲染选点图标，并驱动地图选点流程 */
export function createCoordinatePicker(options: CoordinatePickerOptions): Extension {
  return ViewPlugin.define(
    (view) => new CoordinatePickPlugin(view, options.pickOnMap),
    { decorations: (plugin) => plugin.decorations },
  )
}
