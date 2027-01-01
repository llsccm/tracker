<div align="center">

<p>
  <img src="docs/assets/tracker-logo-512.png" alt="三国杀小抄 Lite Logo" width="128">
</p>

# 三国杀小抄 Lite

![三国杀小抄 Lite](docs/assets/tracker.gif)

![GitHub Release](https://img.shields.io/github/v/release/llsccm/tracker)
[![License: GPL-3.0-or-later](https://img.shields.io/github/license/llsccm/tracker)](LICENSE)
<a href="https://deepwiki.com/llsccm/tracker"><img src="https://devin.ai/assets/askdeepwiki.png" alt="Ask DeepWiki" height="20"></a>
<!-- DeepWiki 官方 SVG 徽章被 Vercel bot 挑战拦截、GitHub Camo 抓取失败，暂保留原标记待官方修复：
[![Ask DeepWiki](https://deepwiki.com/badge.svg)](https://deepwiki.com/llsccm/tracker)
-->

</div>

一款记牌器

work in progress

> 注意事项 ：work in progress

## 功能说明

- [将池管理说明](docs/general-pool.md)：在大厅读取、校验、备份、导入导出并批量修改游戏将池。

## 安装方式

1. 浏览器需先安装用户脚本管理器（如 [Tampermonkey](https://www.tampermonkey.net/)）
2. 选择以下任一方式安装：
   - [通过 GreasyFork 安装](https://greasyfork.org/zh-CN/scripts/601076)：打开页面后点击安装或者 [点此安装](https://update.greasyfork.org/scripts/601076/%E4%B8%89%E5%9B%BD%E6%9D%80%E5%B0%8F%E6%8A%84%20Lite.user.js)
   - [从 GitHub Releases 安装](https://github.com/llsccm/tracker/releases/latest/download/daxiaochao.user.js)
   - [通过 CDN 安装](https://cdn.jsdelivr.net/gh/llsccm/tracker@releases/daxiaochao.user.js)：从 `releases` 分支获取最新构建，更新可能有缓存延迟。

## 微端运行

[到此项目中下载微端文件](https://github.com/llsccm/sgs-electron)

## 重制版 poker 脚本

经典版与重制版 poker 使用独立脚本。经典版不在 `/220/miniGame/` 页面启动，poker 仅匹配三国杀域名下的 `/220/miniGame/*` 页面。

- `pnpm dev:poker`：启动 poker 开发服务；安装开发脚本后，在页面右下角展开“斗地主助手”可勾选出牌提示，展开其中的“协议录制 · DEV”可开始、停止、导出或清空录制。
- `pnpm build:poker`：手动打包到 `out/poker/daxiaochao-poker.user.js`，配套元信息为 `daxiaochao-poker.meta.js`。该构建不包含协议录制功能。

poker 页面右下角的“斗地主助手”提供出牌提示开关，默认开启；轮到自己决策时自动请求本地模型，技能版与 DouZero 的前 5 个候选分别显示在左上角和右上角，可取消勾选关闭。poker 脚本手动发布，不随 GitHub Release / CDN 工作流发布，也不配置这两个渠道的自动更新地址。经典版的开发、构建与发布命令保持不变。协议约定见 [斗地主说明](docs/doudizhu.md)。

## 开源许可

本项目当前分发版本采用 [GPL-3.0-or-later](https://www.gnu.org/licenses/gpl-3.0.html)。

- 完整许可证正文见 [`LICENSE`](LICENSE)
- 版权与来源说明见 [`NOTICE`](NOTICE)

本仓库基于 yimadaOrz 的 MIT 许可原作二次创作；原始版权 `Copyright (c) 2024 yimadaOrz` 予以保留，后续修改版权为 `Copyright (c) 2026 llsccm`。

## 鸣谢

感谢这些开源项目

[vite](https://github.com/vitejs/vite)

[vite-plugin-monkey](https://github.com/lisonge/vite-plugin-monkey)
