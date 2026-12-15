export interface RenderItem {
  key: string
  signature: string
  create(): Element
}

const KEY_ATTRIBUTE = 'data-tracker-render-key'
const SIGNATURE_ATTRIBUTE = 'data-tracker-render-signature'
const NODE_SELECTOR = ':scope > .shoupai, :scope > .markedCard'

/** 先比较纯数据签名，只有新增或内容变化时才构造节点；连续插入用 fragment 一次提交。 */
export function reconcileRenderedItems(container: Element, items: readonly RenderItem[]): void {
  const currentNodes = Array.from(container.querySelectorAll(NODE_SELECTOR))
  const currentByKey = new Map(currentNodes.map((node) => [node.getAttribute(KEY_ATTRIBUTE), node]))
  const retained = new Set<Element>()
  const nextNodes = items.map((item) => {
    const current = currentByKey.get(item.key)
    if (current?.getAttribute(SIGNATURE_ATTRIBUTE) === item.signature) {
      retained.add(current)
      return current
    }
    const node = item.create()
    node.setAttribute(KEY_ATTRIBUTE, item.key)
    node.setAttribute(SIGNATURE_ATTRIBUTE, item.signature)
    return node
  })
  currentNodes.forEach((node) => {
    if (!retained.has(node)) node.remove()
  })
  let cursor: Element | null = container.querySelector(NODE_SELECTOR)
  const fragment = container.ownerDocument.createDocumentFragment()
  for (const node of nextNodes) {
    if (node === cursor) {
      if (fragment.childNodes.length > 0) container.insertBefore(fragment, cursor)
      cursor = nextRenderedSibling(node)
      continue
    }
    fragment.appendChild(node)
  }
  if (fragment.childNodes.length > 0) container.insertBefore(fragment, cursor)
}

function nextRenderedSibling(node: Element): Element | null {
  let sibling = node.nextElementSibling
  while (sibling && !sibling.matches('.shoupai, .markedCard')) sibling = sibling.nextElementSibling
  return sibling
}
