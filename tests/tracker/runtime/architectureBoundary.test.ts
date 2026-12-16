import { readdirSync, readFileSync, existsSync } from 'node:fs'
import { dirname, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import ts from 'typescript'
import { describe, expect, it } from 'vitest'
import { DEFAULT_SKILL_PLUGINS } from '@/tracker/skill/registerHandlers'
import {
  SKILL_PROTOCOL_RECORDING_RULES,
  projectTrackerProtocol
} from '@/tracker/runtime/protocolRecordingRules'
import type { SkillProtocolSubscription } from '@/tracker/protocol/skillRules'

const projectRoot = fileURLToPath(new URL('../../../', import.meta.url))

function getSourceFiles(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const file = resolve(directory, entry.name)
    if (entry.isDirectory()) return getSourceFiles(file)
    return /\.(?:ts|js)$/.test(file) ? [file] : []
  })
}

function sourcePath(file: string): string {
  return relative(projectRoot, file).replaceAll('\\', '/')
}

function resolveImport(file: string, specifier: string): string | null {
  const base = specifier.startsWith('@/')
    ? resolve(projectRoot, 'src', specifier.slice(2))
    : specifier.startsWith('.')
      ? resolve(dirname(file), specifier)
      : null
  if (!base) return null
  return (
    [base, base + '.ts', base + '.js', resolve(base, 'index.ts'), resolve(base, 'index.js')].find(
      (candidate) => existsSync(candidate) && /\.(?:ts|js)$/.test(candidate)
    ) ?? null
  )
}

interface Dependency {
  from: string
  to: string
  runtime: boolean
}

function getDependencies(file: string): Dependency[] {
  const ast = ts.createSourceFile(file, readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true)
  const dependencies: Dependency[] = []
  function add(specifier: string, runtime: boolean): void {
    const target = resolveImport(file, specifier)
    if (target) dependencies.push({ from: sourcePath(file), to: sourcePath(target), runtime })
    if (
      !target &&
      sourcePath(file).startsWith('src/tracker/') &&
      (specifier.startsWith('@/') || specifier.startsWith('.'))
    ) {
      throw new Error('无法解析 tracker 依赖：' + sourcePath(file) + ' -> ' + specifier)
    }
  }
  function visit(node: ts.Node): void {
    if (ts.isImportDeclaration(node) && ts.isStringLiteral(node.moduleSpecifier)) {
      const clause = node.importClause
      const bindings = clause?.namedBindings
      const onlyTypes =
        clause?.isTypeOnly ||
        (!clause?.name &&
          bindings &&
          ts.isNamedImports(bindings) &&
          bindings.elements.length > 0 &&
          bindings.elements.every((element) => element.isTypeOnly))
      add(node.moduleSpecifier.text, !onlyTypes)
      return
    }
    if (
      ts.isExportDeclaration(node) &&
      node.moduleSpecifier &&
      ts.isStringLiteral(node.moduleSpecifier)
    ) {
      const clause = node.exportClause
      const onlyTypes =
        node.isTypeOnly ||
        (clause &&
          ts.isNamedExports(clause) &&
          clause.elements.length > 0 &&
          clause.elements.every((element) => element.isTypeOnly))
      add(node.moduleSpecifier.text, !onlyTypes)
      return
    }
    if (
      ts.isImportTypeNode(node) &&
      ts.isLiteralTypeNode(node.argument) &&
      ts.isStringLiteral(node.argument.literal)
    ) {
      add(node.argument.literal.text, false)
    }
    if (
      ts.isCallExpression(node) &&
      node.expression.kind === ts.SyntaxKind.ImportKeyword &&
      node.arguments.length === 1 &&
      ts.isStringLiteral(node.arguments[0])
    ) {
      add(node.arguments[0].text, true)
    }
    ts.forEachChild(node, visit)
  }
  visit(ast)
  return dependencies
}

const dependencies = getSourceFiles(resolve(projectRoot, 'src')).flatMap(getDependencies)

/** Tarjan 同时检查多文件 SCC 与单文件自引用，不用固定基线豁免新环。 */
function getCycles(runtimeOnly: boolean): string[][] {
  const graph = new Map<string, Set<string>>()
  for (const edge of dependencies) {
    if (!edge.from.startsWith('src/tracker/') || !edge.to.startsWith('src/tracker/')) continue
    if (runtimeOnly && !edge.runtime) continue
    const targets = graph.get(edge.from) ?? new Set<string>()
    targets.add(edge.to)
    graph.set(edge.from, targets)
  }
  const indices = new Map<string, number>()
  const lowLinks = new Map<string, number>()
  const stack: string[] = []
  const stacked = new Set<string>()
  const cycles: string[][] = []
  function visit(file: string): void {
    const index = indices.size
    indices.set(file, index)
    lowLinks.set(file, index)
    stack.push(file)
    stacked.add(file)
    for (const target of graph.get(file) ?? []) {
      if (!indices.has(target)) {
        visit(target)
        lowLinks.set(file, Math.min(lowLinks.get(file)!, lowLinks.get(target)!))
      } else if (stacked.has(target)) {
        lowLinks.set(file, Math.min(lowLinks.get(file)!, indices.get(target)!))
      }
    }
    if (lowLinks.get(file) !== indices.get(file)) return
    const component: string[] = []
    let member: string
    do {
      member = stack.pop()!
      stacked.delete(member)
      component.push(member)
    } while (member !== file)
    if (component.length > 1 || graph.get(file)?.has(file)) cycles.push(component.sort())
  }
  for (const file of graph.keys()) if (!indices.has(file)) visit(file)
  return cycles.sort((first, second) => first[0].localeCompare(second[0]))
}

describe('记牌器架构边界', () => {
  it('tracker 运行时依赖不存在循环', () => {
    expect(getCycles(true)).toEqual([])
  })

  it('tracker 包含类型导入的全量依赖不存在 SCC 环', () => {
    expect(getCycles(false)).toEqual([])
  })

  it('协议、handler、外围 UI 与模型遵守依赖方向', () => {
    const forbidden = dependencies.filter(
      ({ from, to }) =>
        (from.startsWith('src/tracker/protocol/') && to.startsWith('src/tracker/skill/')) ||
        (from.startsWith('src/handler/') && to.startsWith('src/tracker/skill/')) ||
        (from.startsWith('src/ui/') && to.startsWith('src/tracker/view/')) ||
        (from.startsWith('src/tracker/model/') && to.startsWith('src/tracker/view/'))
    )
    expect(forbidden).toEqual([])
  })

  it('应用状态入口位于 appState，Game 不依赖应用状态与外围规则', () => {
    for (const name of ['state', 'configStore', 'user', 'userModel']) {
      expect(existsSync(resolve(projectRoot, 'src/tracker', name + '.ts'))).toBe(false)
    }
    expect(
      dependencies.filter(
        ({ from, to }) =>
          (from === 'src/tracker/Game.ts' || from === 'src/tracker/index.ts') &&
          (to.startsWith('src/appState/') || to.startsWith('src/runtime/'))
      )
    ).toEqual([])
  })

  it('所有插件协议声明的 ID 与字段进入实际录制投影', () => {
    const classes: Record<keyof SkillProtocolSubscription, string> = {
      useSpell: 'PubGsCUseSpell',
      roleOptTarget: 'GsCRoleOptTargetNtf',
      roleSpellOpt: 'CGsRoleSpellOptRep',
      roleDataEx: 'GsCUpdateRoleDataExNtf'
    }
    for (const plugin of DEFAULT_SKILL_PLUGINS) {
      for (const kind of Object.keys(classes) as (keyof SkillProtocolSubscription)[]) {
        for (const subscription of plugin.protocolSubscription?.[kind] ?? []) {
          expect(subscription.ids.length, plugin.id + ':' + kind).toBeGreaterThan(0)
          for (const id of subscription.ids) {
            expect(SKILL_PROTOCOL_RECORDING_RULES[kind].ids.has(id), plugin.id + ':' + id).toBe(
              true
            )
            const fields = Object.fromEntries(subscription.fields.map((field) => [field, 1]))
            const message = {
              ...fields,
              className: classes[kind],
              [kind === 'roleDataEx' ? 'DataID' : 'SpellID']: id
            }
            const projected = projectTrackerProtocol(message)!
            expect(projected.className).toBe(classes[kind])
            for (const field of subscription.fields) {
              expect(projected.payload[field], plugin.id + ':' + field).toEqual(message[field])
            }
          }
        }
      }
    }
  })
})
