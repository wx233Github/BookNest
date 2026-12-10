# Firefox XPI 签名说明

## 目标

为 `dist-firefox/` 产物申请 Mozilla `AMO`（Firefox 附加组件平台）未上架签名，得到可安装到 Firefox/Iceraven 的已签名 `.xpi`。

## 前提

你需要先有 Mozilla Add-ons 开发者账号，并创建 API 凭据：

- `AMO_JWT_ISSUER`
- `AMO_JWT_SECRET`

这两个值不要提交到仓库。

## 本地环境变量

Linux / macOS:

```bash
export AMO_JWT_ISSUER="your-issuer"
export AMO_JWT_SECRET="your-secret"
```

Windows PowerShell:

```powershell
$env:AMO_JWT_ISSUER="your-issuer"
$env:AMO_JWT_SECRET="your-secret"
```

## 构建 Firefox 包

```bash
npm run build:firefox
```

输出：

- `dist-firefox/`
- `booknest-firefox.xpi`

## 申请签名

```bash
npm run sign:firefox
```

签名成功后，产物会输出到：

- `web-ext-artifacts/`

通常会得到一个已签名 `.xpi`。

## 注意事项

- 当前项目是面向 Firefox/Iceraven 的实验性目标包，不代表所有后台能力都已经通过 Android Firefox 运行验证。
- 如果签名通过但安装或运行仍失败，需要继续排查 Firefox Android API 兼容性。
- `AMO` 未上架签名包适合测试和自分发，不会自动出现在公开商店列表。
