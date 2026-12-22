# YoZee Tools

Free, local-first cross-border e-commerce seller toolbox for Windows.

**所有本地工具永久免费、开源；文件处理在电脑本地完成，不上传原图、不需要 API Key、不需要登录。**

## 功能（v0.1）

- **上架前预检**：Shopee / Lazada / TikTok Shop / Amazon / Ozon 图片尺寸、主图比例、文字/Logo/水印/联系方式与体积提醒
- **本地商品库**：按分类整理商品名称、SKU、备注；支持搜索、导出/导入 JSON，保存在当前电脑的 `userData/product-library.json`（网页版回退 localStorage）
- **商品图尺寸调整与导出**：1:1 / 3:4 / 4:5、白边补齐/居中裁切、ZIP 打包
- **商品视频压缩与安全区**：TikTok Shop 5MB / Shopee 30MB 等目标体积、9:16 / 1:1 / 16:9、安全区预览
- **尺码表 / 参数图生成器**：上装/裤装/鞋/家居模板，中英文，导出 PNG
- **Listing 文案检查**：标题字符/字节、站外联系方式、绝对化词、重复词与关键词密度
- **一键打开 YoZee 网页 AI 工作台**：需要 AI 生图、改图、精修、AI 商品识别时打开 `https://yozee.xyz/`（网页端服务单独计费/会员）

## 设计边界

- 本地端：确定性计算、规则检查、图片/视频/尺码表处理、本地商品库
- 网页端：账号、AI 生成、会员、兑换码、云端历史、支付和运营后台
- 桌面端不包含任何上游 API Key，不收集遥测；`/api/events` 在本地仅返回空成功响应
- 本地工具规则是上架前辅助提醒，不等于平台审核通过，请以各平台卖家后台最新规则为准

## 开发

要求：Node.js 22+，Windows 10/11 x64。

```powershell
cd yozee-tools-desktop
npm install
npm run dev
```

`npm run sync-assets` 会把同工作区 `../pixel-112/public/tools`、`checks.js`、`yz.svg` 同步到 `app/`。开源仓库已提交 `app/` 静态资源，单独克隆后可直接运行（`sync-assets` 在找不到兄弟目录时自动保留已提交资源）。

## 构建 Windows exe

```powershell
npm run dist
```

产物在 `dist/`：

- `YoZee-Tools-Setup-0.1.1.exe`（NSIS 安装包，可选安装目录、桌面和开始菜单快捷方式；由 `installer.nsi` 生成）
- `YoZee-Tools-0.1.1-portable.zip`（免安装便携版，解压后运行 `YoZee Tools.exe`）
- `win-unpacked/`（已打包的目录版，可直接运行 `YoZee Tools.exe`）

也可以只构建目录版：`npm run pack`。

如果本机访问 GitHub 下载 electron-builder 附加组件超时：
1. 先运行 `npm run pack` 生成 `dist/win-unpacked/`；
2. 用 NSIS `makensis installer.nsi` 编译安装包（脚本默认输出 `dist/YoZee-Tools-Setup-0.1.1.exe`）；
3. 用 7-Zip 或压缩工具将 `dist/win-unpacked/` 打成便携 zip。

GitHub Actions 工作流在联网环境会直接运行 `npm run dist` 并上传 exe 构建产物。

## 开源与许可证

- 本项目代码与工具页面采用 **MIT License**，见 `LICENSE`
- Electron / electron-builder 依赖及其许可证见 `THIRD_PARTY_NOTICES.md`
- 如需引入第三方本地模型（如 ONNX Runtime / BiRefNet / IS-Net），请先逐个核对模型和运行时代码许可证后再添加
- 不复制 AGPL 项目代码；不包含任何线上商业服务端、渠道密钥、用户数据或历史 `reports/`

## 隐私与本地存储

- 图片压缩、预检、商品库、尺码表、Listing 检查、视频压缩全部在渲染进程本地执行
- **桌面端商品库写入 Electron `userData/product-library.json`**，通过 preload IPC 原子写入，与页面端口/origin 无关；刷新、关闭重开、升级版本都不会丢
- 桌面端固定监听 `127.0.0.1:33757`（单实例锁）；不再使用随机端口，避免 localStorage origin 变化
- 网页版 `catalog.js` 在没有桌面桥时回退 `localStorage`
- 桌面端不发起外部统计请求；“打开 YoZee 网页工作台”由系统浏览器打开官网

## 更新记录

### v0.1.1

- 修复 v0.1.0 商品库重启后丢失：桌面端改用固定端口 `33757`，商品库改存 `userData/product-library.json`
- 新增 `preload.js` / `storage.js` 与原子写入，加入单实例锁和端口占用提示
- 说明：v0.1.0 随机端口下保存的旧 localStorage 数据不在新 origin 中；如仍在运行旧版请先导出 JSON 备份
