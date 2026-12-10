# BookNest 书签助手（Bookmark Assistant）协作约定

浏览器书签整理与 WebDAV 同步扩展。Android Chromium 为主目标，MV3 主线，另有 Firefox MV2 与 Android 变体。

## 技术栈与目录

- React 19 + TypeScript + Vite + Tailwind CSS；UI 组件用 `@radix-ui/*` + `lucide-react`，无状态管理库
- 路径别名：`@/*` → `src/*`
- 目录分工：
  - `src/core/` — 平台无关逻辑：`adapters`（存储/书签抽象）、`services`、`types`、`webdav`
  - `src/platforms/` — 平台实现：`chrome`/`edge`/`firefox`/`mobile`/`shared`；`chrome/adapters.ts` 是存储适配主实现
  - `src/lib/` — 页面逻辑：actions、view-models（展示层纯函数）、app-config、runtime-config 等
  - `src/pages/` — 页面壳（popup/options/auto-organize）
  - `src/components/` — 组件与 `ui/`（基础控件）
- 运行时配置：`window.__BOOKMARK_ASSISTANT_CONFIG__` 深度合并覆盖默认，见 `CONFIG.md`；改动文案/配置先确认对应 meta 是否已走 `resolveRuntimeConfigSection`

## 构建与验证（门禁，严格串行）

```
npm ci --include=dev   # NODE_ENV=production 环境下 npm ci 会省略 dev 依赖，必须带 --include=dev
npm run typecheck      # tsc --noEmit
npm test               # npx tsx --test src/lib/__tests__/*.test.ts
npm run build && npm run verify:dist   # 必须串行，dist 交给 verify-dist 校验
```

- 测试框架：`node:test` + `assert/strict` + `tsx`，无 jest。测试文件在 `src/lib/__tests__/`，`.test.ts`（逻辑）与 `.test.tsx`（组件）并存
- 新增逻辑倾向放 `src/lib/*.ts` 纯函数并在 view-models 层加断言；展示层函数放 `src/lib/view-models.ts`
- **测试时间戳用相对时间**（`new Date(Date.now()-…)`），禁止写死绝对日期——`pruneLogs` 按 14 天窗口用真实当前时间裁剪，绝对日期会过期漂移
- 端到端截图验证用 Playwright（`src/lib/__tests__/*.test.ts` 中有 `playwright-extension-env.test.ts` 示例）

## 扩展产物与签名

- `npm run build:mv3zip`（同时产出 zip + crx）/ `build:mv3crx` / `build:android-chromium` / `build:firefox` / `sign:firefox`
- **出包必须带 `.crx`**：部分 Chromium 衍生浏览器只接受签名包，装 zip 会报 `That file is not a packed extension, or it is damaged. Bare installs signed .crx files only.`。`booknest-mv3.crx` 由 `scripts/build-mv3-crx.cjs` 用 Chromium `--pack-extension` + `extension-key.pem` 签出（CRX3），并用 `CHROME_BIN` 兜底指定浏览器
- Firefox 签名需环境变量 `AMO_JWT_ISSUER`+`AMO_JWT_SECRET`，流程见 `docs/FIREFOX_SIGNING.md`
- `extension-key.pem` 与 manifest 的 `key` 不可重新生成（更换会导致安装 ID 变化，已装用户会变成另一个扩展），密钥文件不动
- 产物与安装方式详见 `docs/PACKAGING.md`

## 提交规范

- 格式 `type(scope): 中文摘要`（≤50 字，动词开头，不加句号）；一个逻辑一个提交
- `git add` 精确路径，禁用 `git add -A` / `git add .`
- 对齐全局规则：无验证不宣称完成；推送需另行授权