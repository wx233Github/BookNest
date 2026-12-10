# BookNest · 书巢

浏览器书签整理与 WebDAV 双向同步扩展。以 **Android Chromium 为主目标**，MV3 为主线，另有 Firefox MV2 与 Android 变体。

## ✨ 功能

- **同步方向自动判定**：以上次同步基线做三方比较——只有本地改→上传、只有云端改→下载、两侧都改→合并（谁改了留谁，不丢内容）。
- **WebDAV 双向同步**：上传 / 下载 / 合并，差异与冲突在界面上看得见。
- **书签整理**：按文件夹审查、全局去重、整理建议。
- **AI 自动整理**：新收藏的书签可自动推荐归入哪个文件夹（可选）。
- **备份**：云端快照 + 本地配置备份（加密文件）。
- **系统日志 / 书签箱 / 统计概览**，另有「环盘」「同步概览」两套弹窗布局。

## 📦 安装

- **Chromium 系（推荐）**：下载 `booknest-mv3.crx`，拖进扩展管理页安装（部分浏览器只认签名包）。
- 或解压 `booknest-mv3.zip`，用「开发者模式 → 加载已解压的扩展」。
- Firefox：`booknest-firefox.xpi`。

## 🛠 开发

```bash
npm ci --include=dev      # 生产环境装依赖必须带 --include=dev
npm run typecheck
npm test
npm run build && npm run verify:dist
npm run build:mv3zip      # 产出 booknest-mv3.zip / booknest-mv3.crx
```

## 🧱 技术栈

React 19 + TypeScript + Vite + Tailwind CSS；UI 用 `@radix-ui/*` + `lucide-react`。

## 📁 目录

- `src/core/` 平台无关逻辑（adapters / services / types / webdav）
- `src/platforms/` 平台实现（chrome / firefox / mobile）
- `src/lib/` 页面逻辑、展示层纯函数
- `src/pages/` 页面壳（popup / options / 管理书签 / 书签箱）
- `src/components/` 组件与基础控件

## 🔐 说明

- 配置备份与云端快照含 WebDAV 密码、AI Key 等敏感字段；备份文件虽加密，但密钥随扩展分发，仅用于防误读，**请勿外传**。
- 扩展安装 ID 由 `manifest.json` 的 `key` 固定，更新不会变成新扩展。
