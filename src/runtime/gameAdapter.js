import { globalConfig } from '@/appState'
import { Game } from '@/tracker/Game'
import { wait } from '@/utils'

/** @typedef {import('@/types/global').GameNode} GameNode */

// 每回合重置雷火势、妙技、药理。同名战法按配置中的 spellID 区分。
const ROUND_ZHAN_FA_SKILL_IDS = new Set([
  13087, 13088, 13096, 13307, 13308, 13314, 13315, 13316, 13317
])
// 手到擒来、多多益善只在自己的回合结束时清空。
const SELF_TURN_ZHAN_FA_SKILL_IDS = new Set([13070, 13071, 13072, 13073, 13074, 13075])

/**
 * 方法重定义/热替换工具
 * 将对象上的原有方法备份为 __prop，并使用新描述符定义该属性
 *
 * @param {Object} obj 目标对象
 * @param {string} prop 属性/方法名
 * @param {PropertyDescriptor} value 新的方法描述符配置
 * @returns {boolean} 是否重定义成功
 */
export function redefine(obj, prop, value) {
  if (typeof obj?.[prop] != 'function') return false
  if (Object.prototype.hasOwnProperty.call(obj, `__${prop}`)) return false
  Object.defineProperty(obj, `__${prop}`, Object.getOwnPropertyDescriptor(obj, prop))
  Object.defineProperty(obj, prop, { ...value, configurable: true })
  return true
}

/** 枚举注册表和单例时仅读取数据属性，避免触发宿主的懒初始化。 */
function ownValue(owner, key) {
  return Object.getOwnPropertyDescriptor(owner, key)?.value
}

function poolModeConfig(poolWindow) {
  for (const key of ['modeVO', 'modeVo', 'vo', '_vo']) {
    const modeVO = poolWindow?.[key]
    if (modeVO != null) return modeVO
  }
}

/**
 * 在 Laya Stage 节点中查找匹配的子节点
 *
 * @param {Object} stage 节点树的根节点
 * @param {string} key 匹配键值（可以是 '*'，或者是以 'Layer', 'View', 'Window' 结尾的名称，或者直接是节点名、场景名、类名）
 * @returns {any[] | any} 返回找到的节点数组、单个节点或空数组
 */
function findInStage(stage, key) {
  if (!stage) return []
  if (key in stage) return stage[key]

  let result = stage?._children?.filter(Boolean) || []

  if (key === '*' && stage?.viewStack?._childUIList?.length) {
    result = stage.viewStack._childUIList
  } else if (key?.endsWith?.('Layer')) {
    const order = [
      'BottomLayer',
      'BackgroundLayer',
      'SceneLayer',
      'AnimationLayer',
      'WindowLayer',
      'TopUILayer',
      'PromptLayer'
    ].indexOf(key)
    result = result.filter((layer) => layer.layerOrder == order)
  } else if (
    (key?.endsWith?.('View') || key?.endsWith?.('Window')) &&
    stage?.viewStack?._childList?.includes(key)
  ) {
    const indexes = stage.viewStack._childList
      .map((value, index) => (value == key ? index : -1))
      .filter((value) => value > -1)
    result = stage.viewStack._childUIList?.filter(
      (value, index) => value && indexes.includes(index)
    )
  } else if (key) {
    result = result.filter(
      (item) => item.name == key || item.sceneName == key || item.constructor?.name == key
    )
  }

  if (!result?.length) return []
  return Array.isArray(result) && result.length == 1 ? result[0] : result
}

/**
 * 内置的类解析器注册表
 * 当 class(name) 找不到已缓存的类且未传入 value 时，
 * 会查找此注册表中是否有对应 name 的解析函数来自动获取
 *
 * @type {Object<string, (runtime: GameRuntime) => any>}
 */
const classResolvers = {
  SgsText(runtime) {
    return runtime.scene?.topMenu?.timeLabel?.constructor
  },
  SgsSpriteFilterBtn(runtime) {
    return runtime.scene?.topMenu?.backBtn?.constructor
  },
  GameEventDispatcher(runtime) {
    return runtime.get('PopUpWindow', null, 0)?.ged
  },
  WindowManager(runtime) {
    const ged = runtime.class('GameEventDispatcher')
    if (!ged) return undefined
    return runtime.getCallerFromEvent(ged, 'HIDE_WINDOW', 'WindowInstanceDict')
  },
  ServerProxy(runtime) {
    return runtime.class('WindowManager')?.proxy
  },
  SceneManager(runtime) {
    const ged = runtime.class('GameEventDispatcher')
    if (!ged) return undefined
    return runtime.getCallerFromEvent(ged, 'SWITCH_SCENE', 'CurrentScene')
  },
  RogueLikePveManager(runtime) {
    const proxy = runtime.class('ServerProxy')
    if (!proxy) return undefined
    return runtime.getCallerFromEvent(proxy, 'decodeRogueLikeDataSync')
  }
}

/**
 * 游戏运行时适配层，用于安全获取 Laya 引擎以及三国杀游戏内部的对象、类和场景信息
 */
export class GameRuntime {
  /**
   * 单例/实例缓存
   * @type {Object<string, any>}
   */
  instance = {}

  /**
   * 类/构造函数缓存
   * @type {Object<string, any>}
   */
  classes = {}

  needsPlayerNameRefresh = false

  /**
   * 斗地主等环境动态加载的外部运行时代码段 (动态属性，由外部写入)
   * @type {string|null}
   */
  __RUNTIME__ = null

  /**
   * 标记标志位
   * @type {any}
   */
  flag = null

  /**
   * 限制大小/数目限制
   * @type {number}
   */
  limit = 300

  /**
   * 顺序序列，用于排序等状态记录
   * @type {any[]}
   */
  order = []

  /**
   * 卡牌等标记方法的占位函数，由运行时或外部代码动态注入/重写
   * @type {Function}
   */
  mark = () => null

  /**
   * 调试追踪日志方法的占位函数
   * @type {Function}
   */
  trace = () => null

  /**
   * 严教等技能辅助的占位函数
   * @type {Function}
   */
  yanJiao = () => null

  /**
   * 是否已拦截势力口号发送
   * @type {boolean}
   */
  _powerSloganBlocked = false

  // 只读已初始化的派发器，避免查询管理器时创建临时窗口。切场后重新查找监听者。
  #poolManager(event, matches) {
    const windowManager =
      this.classes.WindowManager ??
      (this.classes.GameEventDispatcher && this.class('WindowManager'))
    const proxy = windowManager?.proxy ?? this.classes.ServerProxy
    return this.eventCallers(proxy, event).find(
      (caller) => typeof caller === 'object' && !caller.destroyed && matches(caller)
    )
  }

  /** @returns {import('@/types/global').GeneralPoolEnvironment['shield']} */
  shield() {
    return this.#poolManager(
      'decodeShieldGeneralAllData',
      (value) => typeof value.GetShieldGeneralGameModelNode === 'function'
    )
  }

  /** @returns {import('@/types/global').GeneralPoolEnvironment['own']} */
  own() {
    return this.#poolManager(
      'decodeUpGeneralPoolData',
      (value) => 'selfGeneralDict' in value && typeof value.getOwnGeneral === 'function'
    )
  }

  /**
   * 打开将池或切换场景后按需调用。只定位已有对象，不加载方案，不缓存跨场景引用。
   * @returns {import('@/types/global').GeneralPoolEnvironment | undefined}
   */
  getPoolEnvironment() {
    const stage = this.stage
    if (!stage) return undefined

    // 首次解析 ged 会构造临时 PopUpWindow，交给 init() 完成，查询时不触发。
    const ged = this.classes.GameEventDispatcher
    const sceneManager = ged ? this.sceneManager : this.classes.SceneManager
    const windowManager = ged ? this.class('WindowManager') : this.classes.WindowManager
    const cached = windowManager ? this.GetWindow('ModeGeneralPoolWindow') : null
    const registry = this.indexRegisteredClasses()

    // 窗口缓存可能仍指向已关闭的窗口，只接受当前舞台上可见的实例。
    const windows = []

    for (const { node, visible, name } of this.nodes(stage, registry)) {
      if (visible && (node === cached || name === 'ModeGeneralPoolWindow')) windows.push(node)
    }

    const poolWindow = windows.length === 1 ? windows[0] : undefined

    return {
      stage,
      sceneManager,
      poolWindow,
      modeVO: poolModeConfig(poolWindow),
      shield: this.shield(),
      own: this.own(),
      ambiguous: windows.length > 1
    }
  }

  /** 舞台可能晚于脚本初始化，始终获取当前页面的实例。 */
  get stage() {
    return window.Laya?.stage
  }

  /** Laya 的原始注册表，与运行时的 classes 缓存分开。 */
  get classMap() {
    return window.Laya?.ClassUtils?._classMap
  }

  /**
   * 枚举完整注册名和短名，不创建实例，也不覆盖同名的管理器缓存。
   * @returns {Generator<{fullName: string, name: string, definition: {readonly prototype: object}}>}
   */
  *registeredClasses() {
    const registry = this.classMap
    if (!registry) return
    for (const fullName of Object.getOwnPropertyNames(registry)) {
      const definition = ownValue(registry, fullName)
      if (
        typeof definition !== 'function' ||
        !definition.prototype ||
        typeof definition.prototype !== 'object'
      )
        continue
      yield { fullName, name: fullName.slice(fullName.lastIndexOf('.') + 1), definition }
    }
  }

  /** 一次读取内共用原型索引，优先保留带命名空间的注册名。 */
  indexRegisteredClasses() {
    const registry = new Map()
    for (const entry of this.registeredClasses()) {
      const prototype = entry.definition.prototype
      if (!registry.has(prototype) || entry.fullName.includes('.')) registry.set(prototype, entry)
    }
    return registry
  }

  /**
   * 通过注册原型识别压缩后的场景和窗口，并标记节点是否可见。
   * @param {GameNode} [root]
   * @param {ReturnType<GameRuntime['indexRegisteredClasses']>} [registry]
   * @returns {Generator<{node: GameNode, visible: boolean, name: string | undefined}>}
   */
  *nodes(root = this.stage, registry = this.indexRegisteredClasses()) {
    if (!root) return
    const stack = [{ node: root, parentVisible: true }]
    const seen = new WeakSet()
    for (let entry = stack.pop(); entry; entry = stack.pop()) {
      const { node, parentVisible } = entry
      if (seen.has(node) || node.destroyed) continue
      seen.add(node)
      const visible = parentVisible && node.visible !== false && node.alpha !== 0
      yield { node, visible, name: registry.get(Object.getPrototypeOf(node))?.name }
      for (const child of node._children ?? []) {
        if (child) stack.push({ node: child, parentVisible: visible })
      }
    }
  }

  /**
   * @param {Laya.EventDispatcher} emitter
   * @param {string} eventName
   * @returns {object[]}
   */
  eventCallers(emitter, eventName) {
    const handlers = emitter?._events?.[eventName]
    const list = Array.isArray(handlers) ? handlers : [handlers]
    return list.map((handler) => handler?.caller ?? handler?._caller).filter(Boolean)
  }

  /** 按实例或构造函数上的特征属性定位监听者。 */
  getCallerFromEvent(emitter, eventName, propKey = null) {
    return this.eventCallers(emitter, eventName).find(
      (caller) =>
        !propKey ||
        propKey in caller ||
        (caller.constructor && Object.prototype.hasOwnProperty.call(caller.constructor, propKey))
    )
  }

  /**
   * 展开宿主库存、物品和方案使用的字典包装。
   * @param {unknown} collection
   * @returns {readonly unknown[]}
   */
  collectionValues(collection) {
    const seen = new WeakSet()
    while (collection && typeof collection === 'object' && !seen.has(collection)) {
      seen.add(collection)
      if (Array.isArray(collection)) return collection
      if (collection instanceof Map) return [...collection.values()]
      const inner = ownValue(collection, '_maps') ?? ownValue(collection, '_values')
      if (inner == null) {
        return Object.getOwnPropertyNames(collection)
          .filter((key) => /^\d+$/.test(key))
          .map((key) => ownValue(collection, key))
      }
      collection = inner
    }
    return []
  }

  /**
   * 重置运行时状态标志和排序数组
   */
  reset() {
    this.flag = null
    this.order = []
  }

  /**
   * 初始化运行时并启动全局场景事件监听
   * @returns {boolean}
   */
  init() {
    wait(() => this.ged, 10, 500, { immediate: true })
      .then((ged) => {
        if (!ged) {
          console.warn('[GameRuntime] 等待场景事件派发器超时')
          return
        }

        ged.on('EXECUTE_SWITCH_SCENE', this, this.onSwitchScene)
        if (import.meta.env.DEV) console.info('[GameEventDispatcher] 添加监听')
      })
      .catch((error) => {
        console.error('[GameRuntime] 场景事件监听注册失败:', error)
      })

    return true
  }

  // 发生卡顿时可能很晚才进入场景
  onSwitchScene() {
    window.dispatchEvent(new Event('dxc-switch-scene'))
    // 大厅等非游戏场景不保留昵称刷新请求。
    this.needsPlayerNameRefresh = this.isGameScene
    this.refreshPlayerNames()
  }

  refreshPlayerNames() {
    if (!this.needsPlayerNameRefresh || !this.isGameScene) return
    if (!Game.isGameStart || !globalConfig.showNameSwitch) return
    if (!Game.needShowName && !Game.isHuaiJiu) return

    // 先消费请求，避免座位兜底在等待 UI 时重复启动刷新。
    this.needsPlayerNameRefresh = false
    if (import.meta.env.DEV) console.info('#### 游戏场景')
    if (Game.needShowName) this.showName()
    // 显示怀旧身份的AI玩家
    if (Game.isHuaiJiu) this.botName()
  }

  /**
   * 获取或注册一个类
   * 如果传入 value 则注册该类；如果 value 是函数则注册其返回值。
   * 若无 value，则根据预设规则在页面 window 或 Laya 下自动寻找并注册。
   *
   * @param {string} name 类的唯一命名（如 'SgsText' 等）
   * @param {boolean} [anew=false] 是否强制重新解析/注册
   * @param {any} [value] 注册的类定义或生成类的函数
   * @returns {any} 返回注册成功的类（构造函数）
   */
  class(name, anew = false, value = undefined) {
    if (!anew && this.classes[name]) return this.classes[name]

    const resolver = Object.prototype.hasOwnProperty.call(classResolvers, name)
      ? classResolvers[name]
      : undefined
    const resolved = typeof value == 'function' ? value() : value || resolver?.(this)
    if (resolved) this.classes[name] = resolved

    return this.classes[name]
  }

  /**
   * 获取（并可能实例化）指定名称的 Laya 单例或实例
   *
   * @param {string} name 类名或实例名
   * @param {any} [args] 构造函数参数。若不为 null 且实例有 Init 方法，将自动调用 Init()
   * @param {boolean|number} [dt=false] 生命周期删除模式。若不为 false，将延迟或立即执行 del(name, dt)
   * @param {Function} [callback] 实例获取成功后的回调函数
   * @returns {any} 实例化的对象或已缓存的实例
   */
  get(name, args, dt = false, callback) {
    if (name in this.classes) return this.class(name) ? new this.classes[name](args) : undefined
    if (!window.Laya?.ClassUtils?.getInstance) return undefined

    if (!this.instance[name]) {
      this.del(name)
      const instance = window.Laya.ClassUtils.getInstance(name, args)

      if (
        instance?.protoName != 'Protocol' &&
        typeof instance?.Init == 'function' &&
        args !== null
      ) {
        try {
          instance.Init()
        } catch (error) {
          console.error(`Laya instance ${name} Init() error!\n` + error.stack)
        }
      }

      this.instance[name] = instance
    }

    if (this.instance[name]?.timeoutId) clearTimeout(this.instance[name].timeoutId)
    if (typeof callback === 'function') callback(this.instance[name])
    if (dt !== false) this.del(name, dt)

    return this.instance[name]
  }

  /**
   * 删除/清理已缓存的实例，支持延迟销毁
   *
   * @param {string} name 实例名称
   * @param {boolean|number} [time=true] 销毁策略。true: 立即销毁; false/null: 不销毁; 数字: 延迟该毫秒数销毁
   */
  del(name, time = true) {
    const item = this.instance[name]
    if (!item || time === false || time === null) return

    if (item.timeoutId) {
      clearTimeout(item.timeoutId)
      delete item.timeoutId
    }

    const delNow = () => {
      if (!this.instance[name]) return

      try {
        if (!this.instance[name].parent) {
          if (typeof this.instance[name].Close == 'function') this.instance[name].Close()
          else this.instance[name].destroy?.()
        }
      } catch (error) {
        console.error('Laya instance ' + name + ' delete error!' + error)
      }

      delete this.instance[name]
    }

    if (time === true) delNow()
    else item.timeoutId = setTimeout(delNow, time)
  }

  /**
   * 在 Laya 舞台（stage）上链式过滤查找特定节点
   *
   * @param  {...any} keys 查找链参数。若第一个参数是普通对象，则以该对象为起点，否则从宿主舞台开始。后续参数依次作为查找 key。
   * @returns {any[]|any|null} 匹配到的节点，若未找到返回 null
   */
  find(...keys) {
    const isPlainObject = (obj) => Object.prototype.toString.call(obj) === '[object Object]'
    const start = isPlainObject(keys[0]) ? keys.shift() : this.stage

    const result = keys.reduce((acc, key) => {
      if (!(acc instanceof Object)) return []

      if (Array.isArray(acc)) {
        if (!acc.length) return []

        if (Array.isArray(key)) {
          return acc.flatMap((item) => key.flatMap((itemKey) => findInStage(item, itemKey)))
        }

        return acc.flatMap((item) => findInStage(item, key))
      }

      if (Array.isArray(key)) return key.flatMap((itemKey) => findInStage(acc, itemKey))

      return findInStage(acc, key)
    }, start)

    return result?.length == 0 ? null : result
  }

  /**
   * 获取全局事件派发器 GameEventDispatcher
   * @returns {any}
   */
  get ged() {
    return this.class('GameEventDispatcher')
  }

  /**
   * 获取当前场景对象
   * @returns {any}
   */
  get scene() {
    return this.sceneManager?.CurrentScene || this.find('SceneLayer', null)
  }

  get sceneManager() {
    return this.class('SceneManager')
  }

  /**
   * 获取当前游戏局内场景对象（如果是游戏场景）
   * @returns {any|null}
   */
  get gamescene() {
    return this.isGameScene ? this.scene : null
  }

  get isGameScene() {
    return Boolean(this.sceneManager?.IsGameScene)
  }

  ShowWindow(name) {
    const GameEventDispatcher = this.ged
    if (!GameEventDispatcher) return
    GameEventDispatcher.N?.(name)
  }

  // 不能使用 WindowManager.GetWindow 此方法会找不到窗口会创建一个 造成污染
  GetWindow(name) {
    const manager = this.class('WindowManager')
    if (!manager) return null

    const dict = manager?.WindowInstanceDict
    const cachedWindow = dict?.get(name)
    if (cachedWindow) return cachedWindow

    const foundWindow = this.find('WindowLayer', name)
    if (Array.isArray(foundWindow)) return foundWindow.find(Boolean) ?? null
    return foundWindow ?? null
  }

  async showName() {
    const seatUIs = await wait(() => this.gamescene?.seatContainer?.seatUIs)
    if (!seatUIs) return

    seatUIs.forEach(({ seat, otherTopManager }) => {
      if (seat?.playerInfo?.ClientId >= 4e9 || !otherTopManager) return
      otherTopManager.createPlayerNameBg()
      otherTopManager.createPlayerName()
      otherTopManager.UpdatePlayerName(seat.playerInfo)
      otherTopManager.SetPlayNameVisible(true)
      otherTopManager.layout()
    })
  }

  async botName() {
    const seatUIs = await wait(() => this.gamescene?.seatContainer?.seatUIs)
    if (!seatUIs) return
    seatUIs.forEach(({ seat, otherTopManager }) => {
      if (seat?.playerInfo?.ClientId < 4e9 || !otherTopManager) return
      const name = 'AI-' + (seat.playerInfo?.ShowName ?? '')
      otherTopManager.playerNameTxt.text = name
      otherTopManager.layout()
    })
  }

  /**
   * 阻止座位 UI 自动发送势力口号（幂等）
   * 挂在座位原型上，改一次后所有座位共用，无需逐个座位重复修改
   * @returns {boolean} 是否已成功挂上拦截
   */
  blockPowerSlogan() {
    if (this._powerSloganBlocked) return true

    const seatList = this.scene?.seatListView?.seatList
    if (!Array.isArray(seatList) || !seatList.length) return false

    const proto = seatList.find(
      (seat) => seat?.__proto__ && typeof seat.__proto__.showPowerSlogan == 'function'
    )?.__proto__
    if (!proto) return false

    redefine(proto, 'showPowerSlogan', {
      value() {
        return
      }
    })

    if (!proto.__showPowerSlogan) return false

    this._powerSloganBlocked = true
    return true
  }

  /** 以 ui.SkillId 为键，保存已注册的战法实例。 */
  zhanfaMap = new Map()

  /** 需要计数的战法 */
  ZHANFA = new Set([
    13027, 13028, 13029, 13039, 13040, 13041, 13087, 13088, 13089, 13184, 13185, 13293, 13294,
    13033, 13034, 13035, 13070, 13071, 13072, 13073, 13074, 13075, 13091, 13098, 13314, 13315,
    13316, 13317
  ])

  shaCounter() {
    // 万一以后有角色在其他模式获得战法...
    if (!Game.isShanHeTu && !Game.isRoguelike1v1) return
    const value = Game.getSpellState('三板斧') % 3
    const targetIds = [13033, 13034, 13035]

    for (const id of targetIds) {
      const zhanfa = this.zhanfaMap.get(id)
      if (zhanfa) {
        zhanfa.Value = value
      }
    }
  }

  useCounter() {
    if (!Game.isShanHeTu && !Game.isRoguelike1v1) return
    const value = Game.getSpellState('手到擒来')
    const targetIds = [13070, 13071, 13072]

    for (const id of targetIds) {
      const zhanfa = this.zhanfaMap.get(id)
      if (zhanfa) {
        zhanfa.Value = value
      }
    }
  }

  drawCounter() {
    if (!Game.isShanHeTu && !Game.isRoguelike1v1) return
    const count = Game.getSpellState('神龙摆尾')
    const times = Game.getSpellState('多多益善')

    const shenlong1 = this.zhanfaMap.get(13091)
    if (shenlong1) shenlong1.Value = count % 9

    const shenlong2 = this.zhanfaMap.get(13098)
    if (shenlong2) shenlong2.Value = count % 6

    const targetIds = [13073, 13074, 13075]

    for (const id of targetIds) {
      const zhanfa = this.zhanfaMap.get(id)
      if (zhanfa) {
        zhanfa.Value = times
      }
    }
  }

  // TODO 厚实等数据存在实例上 但是实例会销毁重建
  zhanfaCounter(skillId) {
    const zhanfa = this.zhanfaMap.get(skillId)

    if (!zhanfa) return
    if (zhanfa.n === undefined) zhanfa.n = 0
    zhanfa.Value = ++zhanfa.n
  }

  zhanfaRegister() {
    this.gamescene?.SelfSeatUi?.zhanFaItems?.forEach((ui) => {
      if (this.ZHANFA.has(ui.SkillId)) this.zhanfaMap.set(ui.SkillId, ui)
    })
  }

  zhanfaReset() {
    for (const [_, ui] of this.zhanfaMap) {
      if (ui?.n !== undefined) ui.Value = ui.n = 0
    }
  }

  resetRoundZhanFa(previousSeatID) {
    for (const [skillId, ui] of this.zhanfaMap) {
      // 存储在ui上的战法
      if (ui?.n !== undefined && ROUND_ZHAN_FA_SKILL_IDS.has(skillId)) {
        ui.Value = ui.n = 0
      }

      // 主视角下一个角色回合开始 代表主视角的回合已经结束
      if (previousSeatID === Game.myID && SELF_TURN_ZHAN_FA_SKILL_IDS.has(skillId)) {
        ui.Value = 0
      }
    }
  }
}

/**
 * @type {GameRuntime}
 */
export const laya = new GameRuntime()
