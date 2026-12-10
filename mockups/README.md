# mockups —— 设计对比稿

这里存放供评审用的**静态 HTML 对比稿**，不参与构建、不打包进扩展。约定：

- 单文件、内联 CSS，移动端画框固定 360×520，一个文件里可放多个画框（多方案 / 多状态）并列对比。
- 文件名用 kebab-case，`*-variants / *-directions / *-plans` 表示备选方案，`*-final` 表示已选定方案的定稿稿。
- 本地查看：在本目录起静态服务后用浏览器打开，例如 `python3 -m http.server 5188`，再访问 `http://127.0.0.1:5188/<文件名>`。直接双击用 `file://` 打开在部分浏览器会被拦，不要那样用。
- 这些只是设计稿，**最终以 `src/` 里的真实实现为准**。

## 本批新增（2026-12，环盘 / 检查同步相关）

- `popup-5-redesign.html`、`popup-5-theme.html`、`popup-5-theme-2.html`、`popup-5-theme-3.html`：popup 布局多批次五套探索。
- `popup-states.html`：C2 环盘 / C6 同步概览两套布局各 5 种状态（已同步 / 待上传 / 云端较多 / 冲突 / 读取失败）。
- `popup-ring-compact.html`：环盘紧凑化方案 S0–S4（S1 左环右文为最终落地方向）。
- `popup-ring-compact-centered.html`：全居中排布 T1–T4。
- `popup-ring-centered-lefttext.html`：环居中、文案左对齐 A–E。
- `toast-position.html`：popup toast 位置 A/B/C/D 对比（选定底部弹出 C）。
- `toast-position-pages.html`：options / review / 桌面 toast 落点对比。
