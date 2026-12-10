<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/assets/hero-dark.svg" />
  <source media="(prefers-color-scheme: light)" srcset="docs/assets/hero-light.svg" />
  <img alt="HugoBlogCMS — 现代化 Windows Hugo 桌面写作客户端" src="docs/assets/hero-light.svg" width="100%" />
</picture>

<br />

# 博客 CMS（HugoBlogCMS）

**告别命令、代码与繁琐 Git，专为 Hugo 打造的现代化 Windows 桌面写作工作室**

[![Build Status](https://img.shields.io/github/actions/workflow/status/hengxin007/HugoBlogCMS/windows-release.yml?branch=main&style=flat-square&logo=githubactions&logoColor=white&label=Windows%20CI)](https://github.com/hengxin007/HugoBlogCMS/actions/workflows/windows-release.yml)
[![Latest Release](https://img.shields.io/github/v/release/hengxin007/HugoBlogCMS?style=flat-square&logo=github&color=2563EB&label=Release)](https://github.com/hengxin007/HugoBlogCMS/releases)
[![Platform](https://img.shields.io/badge/Platform-Windows%20x64-0078D6?style=flat-square&logo=windows&logoColor=white)](https://github.com/hengxin007/HugoBlogCMS/releases)
[![Tauri 2](https://img.shields.io/badge/Tauri%202-Rust%20%2B%20Vue%203-0F766E?style=flat-square&logo=tauri&logoColor=white)](https://v2.tauri.app/)
[![Hugo Extended](https://img.shields.io/badge/Bundled-Hugo%20Extended%200.130.0-FF4088?style=flat-square&logo=hugo&logoColor=white)](https://gohugo.io/)
[![License: MIT](https://img.shields.io/badge/License-MIT-64748B?style=flat-square)](LICENSE)

<p>
  <a href="#-为什么选择-hugoblogcms">为什么用它</a> ·
  <a href="#-核心特性">核心特性</a> ·
  <a href="#-工作流一览">工作流一览</a> ·
  <a href="#-快速开始">快速开始</a> ·
  <a href="#-常用快捷键">快捷键</a> ·
  <a href="#-数据备份与恢复">备份恢复</a> ·
  <a href="#-开发与打包">开发与打包</a>
</p>

</div>

---

## 🎯 为什么选择 HugoBlogCMS？

静态博客又快又省钱，但每次写文章都要切终端、敲 `hugo new`、压图片、查 YAML 拼写、`git add / commit / push`，很容易打断写作心流。**HugoBlogCMS** 把整套流程浓缩进一个轻量、克制的原生 Windows 客户端里：

| 痛点场景 | 传统命令行写作 | 使用 HugoBlogCMS |
| :--- | :--- | :--- |
| **新建 / 导入站点** | 手配环境、装 Hugo、拉子模块、对路径 | 引导向导一步建站或导入已有 GitHub 仓库 |
| **插图与体积优化** | 手动存目录、手动压图、手写相对路径 | 剪贴板粘贴 / 拖拽文件，**自动转 WebP 压缩**并插入路径 |
| **实时预览效果** | 切窗口敲 `hugo server -D`，切浏览器刷新 | 内置 Hugo 原主题分栏预览，支持**编辑带动预览单向滚动同步** |
| **文章与标签管理** | 在文件夹里翻找，标签经常拼错重复 | 2 行卡片 + **全文搜索** + 分类/标签筛选排序 + **全库已有词条联想** |
| **元数据与隐私文章** | 手改 Front Matter 容易写坏 YAML | 右侧悬浮抽屉可视化管理日期、草稿、封面缩略图与**可选访问密码** |
| **发布与部署确认** | 手敲 Git 命令，再去 Cloudflare 后台看进度 | 发布前核对 Diff 摘要，一键推送并**实时追踪 Cloudflare Pages 状态** |

---

## ✨ 核心特性

<table>
  <tr>
    <td width="50%" valign="top">
      <h3>✍️ 中性极简写作体验</h3>
      <ul>
        <li>默认经典钴蓝强调色，支持跟随系统 / 浅色 / 深色 / 自定义色板</li>
        <li>单层紧凑顶栏 + 标题下沉，最大化释放正文写作视野</li>
        <li>基于 CodeMirror 6，双主题柔和 Markdown 高亮、默认隐藏行号（可随时开启）</li>
        <li>「仅编辑」模式自动 <code>760px</code> 居中排版，长文支持一键展开<b>文章大纲（TOC）</b>秒跳章节</li>
      </ul>
    </td>
    <td width="50%" valign="top">
      <h3>🖼️ 自动化 WebP 图片管线</h3>
      <ul>
        <li>支持 <code>Ctrl+V</code> 粘贴截图、选择本地文件、直接<b>拖拽图片</b>进正文或封面</li>
        <li>默认自动转换为 <b>WebP</b>（质量 0.85，长边 ≤ 2560px 缩放），GIF 动图自动保留原格式</li>
        <li>封面支持实时缩略图预览，内置<b>文章图片管理</b>与安全二次确认的未引用草稿图清理</li>
        <li>可选发布时同步上传至已配置的 GitHub 图床</li>
      </ul>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <h3>👁️ 原主题实时预览 &amp; 外部协同</h3>
      <ul>
        <li>安装包随附 SHA-256 校验的 <b>Hugo Extended 0.130.0</b>，零配置还原站点真实主题</li>
        <li>编辑 / 左右分栏 / 仅预览随时切换，<code>1px</code> 精致分栏线支持流畅拖拽</li>
        <li>支持<b>编辑带动预览的单向滚动同步</b>（标题锚点优先 + 比例兜底）</li>
        <li>支持右键用 Windows 默认编辑器（如 Typora / VS Code）编辑草稿副本，自动读回并安全处理双端冲突</li>
      </ul>
    </td>
    <td width="50%" valign="top">
      <h3>🗂️ 文章库治理 &amp; 安全发布</h3>
      <ul>
        <li>支持标题、分类、标签与<b>正文全文搜索</b>，按状态 / 分类 / 标签多维筛选与排序</li>
        <li>右侧 <code>332px</code> 悬浮属性抽屉不触发预览重排：管理 Slug、日期、草稿开关、摘要、全库联想分类/标签</li>
        <li>支持可选<b>文章访问密码（<code>password</code> / <code>password_hint</code>）</b>，留空自动清理，零侵入普通文章</li>
        <li>Git Credential Manager 登录 + Windows 凭据管理器加密存 Token，原生支持 HTTP / HTTPS 代理</li>
      </ul>
    </td>
  </tr>
</table>

---

## ⚡ 工作流一览

```mermaid
flowchart LR
    A["✍️ 本地写作<br/>Markdown / 拖拽转 WebP"] --> B["👁️ 原主题实时预览<br/>内置 Hugo + 滚动同步"]
    A --> C["💾 SQLite 本地草稿<br/>自动保存 / 外部编辑同步"]
    C --> D["🔍 发布前检查<br/>预览 Diff 与目标地址"]
    D --> E["🚀 推送至 GitHub<br/>GCM / 代理支持"]
    E --> F["☁️ Cloudflare Pages<br/>自动构建 + 客户端追踪状态"]
```

---

## 🚀 快速开始

### 1. 下载安装（Windows x64）

1. 前往 [**Releases 页面**](https://github.com/hengxin007/HugoBlogCMS/releases) 下载最新 `Hugo-Blog-CMS_*_x64-setup.exe` 安装包（已内置 **Hugo Extended**）。
2. 首次连接 GitHub 前，请确保已安装 [Git for Windows](https://git-scm.com/downloads/win) 并保留 **Git Credential Manager**。
3. 运行安装程序，从开始菜单打开「**博客 CMS**」。

### 2. 首次配置向导

- **新建博客**：按向导生成新站点 → 在 GitHub 创建空仓库并确认首次推送 → 在 Cloudflare Pages 关联仓库并填入向导提供的构建参数 → 验证上线。
- **导入已有博客**：填入现有 Hugo 源码仓库地址，核对发布分支、站点根目录、文章目录与域名即可读取原主题与全部文章（导入阶段只读不写远端）。
- **网络代理**：如需代理访问 GitHub / Cloudflare，可在向导或「应用设置 → 通用 → HTTP 代理」中直接填写。

---

## ⌨️ 常用快捷键

| 快捷键 | 功能 |
| :---: | :--- |
| `Ctrl + S` | 立即保存当前本地草稿（平时也会自动静默保存） |
| `Ctrl + V` | 直接粘贴剪贴板截图并自动优化为 WebP 插入光标处 |
| `Ctrl + B` | 粗体（`**文字**`） |
| `Ctrl + I` | 斜体（`*文字*`） |
| `Ctrl + K` | 插入 Markdown 链接 |
| `Ctrl + Shift + C` | 插入围栏代码块 |
| `Esc` | 一键收起右侧「文章设置」抽屉 / 大纲浮层 / 筛选弹窗 |

---

## 💾 数据备份与恢复

在「**应用设置 → 通用 → 数据与备份**」可查看实际数据目录（安装版位于 `hugo-blog-cms.exe` 同级的 `data/` 目录，开发模式位于项目根目录 `data/`）：

- `data/cms.sqlite3`：站点与应用设置、向导进度、草稿正文及发布记录
- `data/source` / `data/drafts` / `data/onboarding`：Hugo 工作副本、本地草稿图片及向导副本

> [!TIP]
> **迁移 / 备份极简流程**：先从系统托盘完全退出「博客 CMS」，直接复制整个 `data` 目录即可完成全量备份；换机恢复时先关闭程序，用备份替换 `data` 目录并按需重新授权 GitHub 即可。内置 Hugo 路径会自动适配新机器目录。

---

## 🛠️ 开发与打包

<details>
<summary><b>展开查看本地开发环境要求与构建命令</b></summary>

<br />

**环境要求**：Windows x64、PowerShell 7、Node.js 22.18+、Git for Windows、Rust MSVC 工具链、Visual Studio C++ Build Tools、Windows SDK、WebView2。

在仓库根目录执行：

```powershell
# 1. 安装前端依赖并下载官方 Hugo Extended 0.130.0（自动校验 SHA-256，支持 -Proxy 参数）
npm ci
pwsh -File scripts/prepare-hugo.ps1

# 2. 运行前后端测试
npm test
cargo test --locked --manifest-path src-tauri/Cargo.toml

# 3. 启动本地开发模式
npm run tauri dev

# 4. 构建 Windows x64 NSIS 安装包
npm run tauri build -- --bundles nsis
```

默认安装包输出目录：`src-tauri/target/release/bundle/nsis/`（若设置了 `CARGO_TARGET_DIR`，则在对应目录的 `release/bundle/nsis/` 中查找）。

</details>

---

## 📄 开源许可

- **HugoBlogCMS** 源码基于 [MIT License](LICENSE) 开源。
- 随安装包分发的 **Hugo Extended** 保留其 [Apache 2.0 License](src-tauri/licenses/Hugo-LICENSE)。

<div align="center">
  <br />
  <sub>如果这个工具帮你找回了写博客的乐趣，欢迎点一颗 ⭐ Star 支持！</sub>
</div>
