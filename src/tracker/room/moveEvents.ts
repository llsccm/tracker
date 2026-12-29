import { getMoveCallbackSpellID } from '@/tracker/helper/moveEndpoint'
import type { SkillRoomContext } from './contracts'
import type { SkillMoveEventHandler, SkillPluginDefinition } from '../protocol/skillPlugin'
import type { CardID, SeatID, SpellID } from '../types/primitives'
import type { PileSelection } from '../types/endpoints'
import type { PatchedMoveCardFields, RawMoveCardEvent } from '../types/protocol'
import type { NormalizedMoveEvent } from '../types/contracts'
import type {
  SkillIntentResult,
  SkillProtocolEvent,
  SkillProtocolIntent
} from '../protocol/protocolEvents'
import { summarizeMoveEvent } from '../helper/moveSummary'
import { trackerLogger } from '@/utils/logger'
import type { SkillMoveRules } from '../protocol/skillRules'

export type MoveEventHandler = SkillMoveEventHandler<SkillRoomContext>
export type RoomSkillPlugin = SkillPluginDefinition<SkillRoomContext>

interface RegisteredPlugin {
  readonly plugin: RoomSkillPlugin
  readonly order: number
  readonly isWildcard: boolean
}

function appendIntents(target: SkillProtocolIntent[], result: SkillIntentResult): void {
  if (!result) return
  if (Array.isArray(result)) {
    target.push(...result)
    return
  }
  target.push(result as SkillProtocolIntent)
}

/** 处理器注册与装饰顺序集中管理，不拥有任何卡牌推断状态。 */
export class RoomMoveEvents {
  private readonly plugins = new Map<string, RegisteredPlugin>()
  private registrationSequence = 0
  private legacySequence = 0

  constructor(private readonly room: SkillRoomContext) {}

  get moveEventHandlers(): ReadonlyMap<SpellID | '*', readonly MoveEventHandler[]> {
    const handlers = new Map<SpellID | '*', MoveEventHandler[]>()
    for (const { plugin } of this.getOrderedEntries(this.plugins.values())) {
      if (!plugin.decorateMove) continue
      for (const spellID of new Set<SpellID | '*'>(plugin.spellIDs ?? ['*'])) {
        const registered = handlers.get(spellID)
        if (registered) registered.push(plugin.decorateMove)
        else handlers.set(spellID, [plugin.decorateMove])
      }
    }
    return handlers
  }

  registerMoveEventHandler(spellID: SpellID | '*', handler: MoveEventHandler): void {
    this.registerSkillPlugin({
      id: `legacy:${++this.legacySequence}`,
      spellIDs: [spellID],
      decorateMove: handler
    })
  }

  registerSkillPlugin(plugin: RoomSkillPlugin): void {
    if (this.plugins.has(plugin.id)) throw new Error(`技能插件重复注册: ${plugin.id}`)
    const isWildcard = !plugin.spellIDs || plugin.spellIDs.includes('*')
    this.plugins.set(plugin.id, {
      plugin,
      order: ++this.registrationSequence,
      isWildcard
    })
  }

  getSkillMoveRules(spellID: SpellID): SkillMoveRules {
    const plugins = this.selectPlugins([spellID])
    return {
      positionRule: (event) =>
        plugins.reduce(
          (positions, plugin) => ({
            ...positions,
            ...plugin.positionRule?.(event)
          }),
          {}
        ),
      sameZoneShowMode: (event) => {
        for (const plugin of plugins) {
          const mode = plugin.sameZoneShowMode?.(event)
          if (mode !== undefined) return mode
        }
      }
    }
  }

  getPileGainSelection(spellID: SpellID, seatID: SeatID): PileSelection | undefined {
    for (const plugin of this.selectPlugins([spellID])) {
      const selection = plugin.pileSelectionRule?.(this.room, seatID, spellID)
      if (selection !== undefined) return selection
    }
  }

  private getOrderedEntries(entries: Iterable<RegisteredPlugin>): RegisteredPlugin[] {
    return [...entries].sort((left, right) => {
      const priorityDiff = (left.plugin.priority ?? 0) - (right.plugin.priority ?? 0)
      if (priorityDiff !== 0) return priorityDiff
      if (left.isWildcard !== right.isWildcard) return left.isWildcard ? -1 : 1
      return left.order - right.order
    })
  }

  private selectPlugins(spellIDs: readonly SpellID[]): RoomSkillPlugin[] {
    const selected = new Set<RegisteredPlugin>()
    for (const entry of this.plugins.values()) {
      if (entry.isWildcard) selected.add(entry)
    }
    for (const spellID of spellIDs) {
      for (const entry of this.plugins.values()) {
        if (entry.plugin.spellIDs?.includes(spellID)) selected.add(entry)
      }
    }
    return this.getOrderedEntries(selected).map((entry) => entry.plugin)
  }

  beforeNormalizeMove(
    patched: PatchedMoveCardFields,
    raw: Readonly<RawMoveCardEvent>
  ): 'defer' | void {
    for (const plugin of this.selectPlugins([patched.SpellID])) {
      if (plugin.beforeNormalizeMove?.(patched, raw, this.room) === 'defer') return 'defer'
    }
  }

  /** 技能处理器 */
  decorateMoveEvent(event: NormalizedMoveEvent): NormalizedMoveEvent {
    const spellIDs = Array.from(
      new Set([event.protocol.SpellID, getMoveCallbackSpellID(event, event.protocol.SpellID)])
    ).filter((spellID) => spellID != null)
    return this.selectPlugins(spellIDs).reduce((nextEvent, plugin) => {
      try {
        const decorated = plugin.decorateMove?.(nextEvent, this.room)
        return decorated ? decorated : nextEvent
      } catch (error) {
        if (trackerLogger.enabled !== false) {
          trackerLogger.warn('移动事件装饰失败', {
            pluginID: plugin.id,
            spellIDs,
            event: import.meta.env.DEV ? summarizeMoveEvent(nextEvent) : nextEvent.protocol
          })
          console.error('[Refactor] 移动事件装饰失败:', error)
        }
        return nextEvent
      }
    }, event)
  }

  afterMoveCommitted(event: NormalizedMoveEvent): SkillProtocolIntent[] {
    const intents: SkillProtocolIntent[] = []
    this.notifyPlugins(
      this.selectPlugins(
        [event.protocol.SpellID, getMoveCallbackSpellID(event, event.protocol.SpellID)].filter(
          (id) => id != null
        )
      ),
      'afterMoveCommitted',
      (plugin) => appendIntents(intents, plugin.afterMoveCommitted?.(event, this.room))
    )
    return intents
  }

  notifyCardsRevealed(cardIDs: readonly CardID[]): void {
    const ids = Object.freeze([...new Set(cardIDs.filter((id) => id > 0))])
    if (ids.length === 0) return
    this.notifyPlugins(
      this.getOrderedEntries(this.plugins.values()).map((entry) => entry.plugin),
      'onCardsRevealed',
      (plugin) => plugin.onCardsRevealed?.(ids, this.room)
    )
  }

  dispatchSkillProtocolEvent(event: SkillProtocolEvent): SkillProtocolIntent[] {
    const intents: SkillProtocolIntent[] = []
    // DataID / Type 不能当作 SpellID；非移动协议由插件按判别联合自行识别。
    for (const { plugin } of this.getOrderedEntries(this.plugins.values())) {
      appendIntents(intents, plugin.onProtocolEvent?.(event, this.room))
    }
    return intents
  }

  onDeckInitialized(): void {
    this.notifyPlugins(
      this.getOrderedEntries(this.plugins.values()).map((entry) => entry.plugin),
      'onDeckInitialized',
      (plugin) => plugin.onDeckInitialized?.(this.room)
    )
  }

  private notifyPlugins(
    plugins: Iterable<RoomSkillPlugin>,
    phase: string,
    notify: (plugin: RoomSkillPlugin) => void
  ): void {
    for (const plugin of plugins) {
      try {
        notify(plugin)
      } catch (error) {
        if (trackerLogger.enabled !== false) {
          trackerLogger.warn('技能生命周期通知失败', { pluginID: plugin.id, phase, error })
        }
      }
    }
  }

  clear(): void {
    this.plugins.clear()
    this.registrationSequence = 0
    this.legacySequence = 0
  }
}
