# 架构取舍记录

记录那些「为什么这么做」不写在代码里、但半年后会被重新推演一遍的决定。每条一句结论加一句理由，不展开教程。

## 分层与数据流

- **同步与备份恢复共用 `applySnapshotToLocal`（`src/core/services/bookmark-snapshot-apply.ts`）。** 同一套「按 stableId 绑定、签名兜底、补目录、写回绑定」本来有两份实现且已分叉（同步分批报进度、恢复一次跑完）；分叉的代价是修一处忘另一处，所以合并成一份，由 `batchSize` 与 `onProgress` 描述差异。
- **备份恢复必须传 `onProgress`。** 大备份一次落盘几千条时，界面只有一个不动的「处理中…」，比卡顿更让人怀疑；进度文案走 `optionsBackupMeta.restoringTemplate`，显示在确认弹窗里。
- **存储适配器只有一个基类 `BaseStorageAdapter`（`src/core/adapters/storage-adapter-base.ts`）。** 平台差异收敛成 `StorageDriver`（`read`/`write`/`clear`/`devicePrefix`）四个成员；默认备份配置、旧字段迁移、日志裁剪、`normalize*` 清洗只写一处，新增平台不用再抄一遍 36 个方法。
- **适配器缺键返回 `null` 而不是 `undefined`。** 与 `StorageAdapter` 接口的 `| null` 一致，调用方一律真值判断，分支语义不变。

## 反馈与交互

- **一次性提示走顶部 toast，就地状态留在原处。** 顶部不会被手机端底部操作区遮挡；保存、连接测试、检查同步状态这类「和某个按钮强相关」的反馈仍就地显示，不和 toast 混用。
- **确认操作走锚定轻弹窗（`ConfirmPopover`），不用全屏遮罩。** 弹窗贴着触发按钮出现，用户不丢上下文；`useConfirmRequest` 把每个确认点原本各自持有的 open + anchor 两份 state 收成一份。
- **错误文案按 HTTP 状态/错误类型分流（`describeWebdavError`）。** 之前每层各加一次前缀，到界面只剩「上传到云端失败」，用户无法区分账号错、网络不通、云端文件损坏；现在 401/403→认证、404→文件不存在、5xx→服务器错误、TypeError→网络、加密错误原样透出。

## 界面结构

- **options 页先抽状态、再拆界面。** 状态只住一份在 `useOptionsPageState`，五个 tab 组件只声明要用哪些字段；若直接切 JSX，每个组件会收到十几二十个 props，只是把行数挪到签名里。
- **日志页用通栏列表（无卡片、单行 + 展开）。** 原卡片单条 138–148px、一屏 3 条；通栏列表单条约 60px、一屏 8–10 条，重点内容（错误）不再需要滚动才看得到。筛选空态置顶、统计行常显，避免「有 100 条日志要滑到底才看到未命中」。
- **底部统计行带构建标记（`v{version} · {stamp}`，经 vite `define` 注入）。** `manifest.version` 恒为 0.1.0，界面无法区分装的哪一版；构建标记让「是不是这个包」这类排查不再靠猜。

## 测试

- **能编译保证的事实不写成字符串断言。** 比如「图标必须从 lucide-react 导入」，缺导入 `tsc` 直接报错，源文本正则断言只是冗余且会在重构时误伤。
- **仍保留少量源文本断言，仅限渲染成本过高的布局契约**（如 `dashboard-tab` 的返回顶部按钮固定定位、`preview/` 下方案稿的内容）。这类断言只证明「字符串还在文件里」，重构改动对应文件时需同步核对。
- **构建产物契约集中在 `dist-contract.test.ts`。** 只放「dist 里必须存在 manifest 引用的文件」这类与产物结构相关的检查。

## 待真机复核

以下在桌面 Chromium 扩展环境验证过，Android Chromium 真机尚未逐项确认：

- toast 在顶部是否被状态栏/地址栏遮挡（当前 `top-3`，无边距安全区补偿）。
- 确认弹窗在软键盘弹出时是否被顶出屏幕（`side="top"` + `collisionPadding={12}`，Radix 会翻转，但窄屏高度紧张）。
- 日志行点开详情的长按选择是否正常（用原生 `<details>`）。
- `destructive` 色板补齐后全站 59 处红色首次真正生效，检查是否有位置红得过头。
