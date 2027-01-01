# 环境指南与开发提示

> 💡 当你需要配置开发环境、执行脚本命令（如构建、格式化、代码检查）、理解文件系统结构以及与 HTML 资源交互时，请阅读本文档。具体操作系统、Shell、沙箱限制与检索工具回退属于本机环境差异，执行命令前先读取 Serena 记忆 `mem:local_environment` 与 `mem:suggested_commands`。

---

## 开发环境提示

- 使用 `pnpm` 作为包管理器。
- 安装依赖：`pnpm install`。
- 启动开发服务器：`pnpm dev`。
- poker 开发服务：`pnpm dev:poker`，通过独立入口启动，右下角挂载“斗地主助手”折叠面板，仅 DEV 环境在面板中提供协议录制工具。
- 开发模式构建：`pnpm build`。
- 生产模式构建：`pnpm build:prod`（GitHub Releases 渠道）。
- poker 手动构建：`pnpm build:poker`，输出 `out/poker/daxiaochao-poker.user.js` 与 `daxiaochao-poker.meta.js`；普通构建不包含录制功能。poker 不参与 Release / CDN 工作流，不配置这两个渠道的自动更新地址。
- 两个脚本共用 `vite.shared.config.js`，分别由 `vite.config.js` 与 `vite.poker.config.js` 选择入口和元信息；经典版仍输出到 `dist/`，与 poker 输出目录互不清理。
- 构建的 `--mode` 选择环境文件与发布元信息，不直接决定 `import.meta.env.DEV`。
  未显式覆盖 `NODE_ENV` 时，`pnpm build` 与 `pnpm build:prod` 都采用 `NODE_ENV=production`，
  DEV 专用诊断会被移除。需要带这些诊断的构建时，显式设置 `NODE_ENV=development` 后再执行 `pnpm build`。
- 遍历统计调用、非移动链路的 tracker `info` / `debug` 日志仅保留在 DEV 环境。
  发布版保留详细移动日志及 `warn` / `error`，由调试日志开关控制；开关关闭时不构造日志参数。
- CDN 渠道构建：`pnpm build:cdn`（`releases` 分支 / jsDelivr 渠道）。
- 预览构建结果：`pnpm preview`。
- 代码格式化：`pnpm format`。
- 代码检查：`pnpm lint`。
- 全量 TypeScript 类型检查：`pnpm typecheck`。
- 记牌器 TypeScript 类型检查：`pnpm typecheck:tracker`。
- `tsconfig.tracker.json` 对生产 TypeScript 启用 `strict` 与 `noImplicitOverride`；外围 JS 仅提供导入类型推导。测试暂不启用严格模式，仍由根配置 `pnpm typecheck` 检查。
- 记牌器回归测试：`pnpm test:tracker`。
- 仓库文档不强制指定开发者操作系统或默认 Shell；执行方式按“自带工具 → MCP → Shell”的优先级选择，确需运行项目脚本时优先使用 `pnpm`，外部命令按本机 Serena 记忆选择等价写法。
- 终端、Shell、沙箱/权限限制与检索工具回退属于本机环境差异；不要把当前开发者的本机环境假定写回仓库文档。
- 不要依赖或提交构建产物 `dist/` 与本地 `.env` 配置文件；`pnpm-lock.yaml` 当前为仓库跟踪文件，除依赖或版本任务外不要无关删除、重生成或格式化。
- 界面 HTML 已改为从外部 URL 加载（通过 `src/utils/htmlResource.js`），不再依赖构建时 HTML 转 JS 生成链。
- `html/iframe.html` 是界面 HTML 源文件，部署到远端后由脚本运行时加载。

## 发布流程

- `.github/workflows/release.yml` 只发布 `vMAJOR.MINOR.PATCH` 格式的正式版本标签，不支持预发布后缀或数字前导零。
- 新版本标签对应的提交必须已有 `main` 分支的 push CI；发布流程等待该次 CI 成功后再构建。若 CI 尚未创建或未通过，处理后重跑发布任务。
- 发布前按版本号比较所有正式 Release，旧版本直接跳过；发布成功后将产物覆盖同步到 `releases` 分支。
- 发布先构建普通生产产物（`pnpm build:prod`，`@updateURL` / `@downloadURL` 指向 GitHub Releases）并上传为 GitHub Release 附件，再构建 CDN 渠道产物（`pnpm build:cdn`，链接指向 jsDelivr `releases` 分支）同步到 `releases` 分支。新版本显式标记为 Latest。
- 如果 Release 已发布但分支同步失败，重跑不会覆盖已发布的 Release 附件，仅构建 CDN 渠道产物继续同步 `releases` 分支。
- 草稿或预发布 Release 会阻止同名标签继续发布；需先核查其来源和附件，处理该 Release 后再重跑。
- Release 与分支更新不是原子操作；两条安装渠道可能短暂不同步，CDN 还可能存在缓存延迟。

## 相关文档

- 测试策略、补测约定与手工验收见 [testing.md](testing.md)。
- 记牌器常用方法调用速查见 [tracker_api.md](tracker_api.md)。
- 协议回放文档与 `tests/replay/` 仅在任务明确涉及回放时读取，见 [replay.md](replay.md)。
