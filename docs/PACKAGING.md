# 打包与安装方式

## 产物对照

| 产物 | 命令 | 用途 |
|---|---|---|
| `booknest-mv3.zip` | `npm run build:mv3zip` | 解压即用的开发者模式安装；部分浏览器不接受 |
| `booknest-mv3.crx` | 同上（链式）或 `npm run build:mv3crx` | **推荐**：带 CRX3 签名，Chromium 衍生浏览器只认这个 |
| Android Chromium 变体 | `npm run build:android-chromium` | 手机端目标产物 |
| Firefox xpi | `npm run build:firefox` / `sign:firefox` | 见 `docs/FIREFOX_SIGNING.md` |

## 为什么必须出 .crx

解锁安装（解压目录 / 普通 zip）在部分 Chromium 衍生发行版上被直接拒绝：

```
That file is not a packed extension, or it is damaged. Bare installs signed .crx files only.
```

这不是扩展本身损坏，而是浏览器只接受带签名的包。所以每次出包都同时生成 `.crx`。

## CRX 怎么签

`scripts/build-mv3-crx.cjs`：

1. 把 `dist/` 复制到临时目录（避免污染构建产物）；
2. 调 Chromium `--pack-extension=<临时目录> --pack-extension-key=extension-key.pem`；
3. 校验产物头是 `Cr24` + 版本 3（CRX3），再拷成仓库根的 `booknest-mv3.crx`；
4. 清理临时目录。

浏览器可执行文件按以下顺序查找：`CHROME_BIN` 环境变量 → `.cache/ms-playwright/chromium-*/` → 系统 `google-chrome` / `chromium` / `chromium-browser`。找不到会显式报错，不会静默跳过。

## 密钥约束

`extension-key.pem` 与 `manifest.json` 的 `key` 一一对应，决定扩展 ID。**不可重新生成**：换钥后已安装的用户会变成另一个扩展，本地数据（书签绑定、同步基线、日志）不会跟随。
