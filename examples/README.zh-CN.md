# Fictionwick 短篇创作指南

[![English](https://cdn.jsdelivr.net/gh/liaowu-alex/Fictionwick@aaaffae553370d6f031e9f66e384a90165c0519d/lang-en.svg)](../README.md "Switch to English") [![简体中文](https://cdn.jsdelivr.net/gh/liaowu-alex/Fictionwick@aaaffae553370d6f031e9f66e384a90165c0519d/lang-zh-active.svg)](#fictionwick-短篇创作指南 "简体中文") &nbsp; ![经典版工作台 · Node.js 22.13+ · Python 3.10+ · 许可证 AGPL-3.0-only](https://cdn.jsdelivr.net/gh/liaowu-alex/Fictionwick@aaaffae553370d6f031e9f66e384a90165c0519d/badges.zh-CN.svg "经典版工作台的运行要求。新版前端预览需要 Node.js 24 或更高版本。")

**[打开网页版](https://fictionwick.com/)**　·　[读示例故事](https://fictionwick.com/?view=sample)　·　[预览新版前端](#预览新版前端)　·　[运行经典版](#快速开始)

https://github.com/user-attachments/assets/0e8b63b5-4074-46d5-98a9-00fa0629927a

Fictionwick 是一间写短篇小说的 AI 工作室。从一句开头写起，和创作总监讨论人物与情节，边读边改，最后由你决定哪些句子留下来。本指南用中文介绍新版英文界面。下图来自本地预览，线上版本可能有所不同。

[![海岸首页，点一下风景就能写下故事的第一句。](https://cdn.jsdelivr.net/gh/liaowu-alex/Fictionwick@9aef837973f597c42d8b3c04e3e4c39566b0b342/examples/screens/coast-en.jpg)](https://fictionwick.com/)

## 一封还没拆开的信

在[《迟到十年的信》](https://fictionwick.com/?view=sample)里，林夏收到自己十年前寄出去的信。作者想让她到第三章才拆信，第二章的初稿却先交代了信里的内容。

> **初稿**　信里说，父亲没有上船。
>
> **试读意见**　“封口还在，她怎么知道？”
>
> **定稿**　她把信翻过来，封口那道蓝线还严丝合缝。父亲那天，真的上船了吗？

打开[创作过程](https://fictionwick.com/?view=process)，在第三步点 **Compare drafts**，再[回到成稿原段](https://fictionwick.com/?view=sample&at=edit)。林夏能看到的是封口的蓝线。至于父亲那天到底去了哪里，留给读者往下读。

<details>
<summary>查看初稿、试读意见和定稿的对照截图</summary>

![《迟到十年的信》创作过程，第三步展开修改对照。](https://cdn.jsdelivr.net/gh/liaowu-alex/Fictionwick@9aef837973f597c42d8b3c04e3e4c39566b0b342/examples/screens/revision.png)

</details>

[再读六篇短篇小说](README.md)

## 自己写一个开头

在[本地预览](#预览新版前端)的首页轻点风景，保留 **Brainstorm** 模式，输入这句开头。

> The tape recorder in the shop window was playing my voice.

按回车进入工作台，打开样稿 *Eleven Seconds*。修理师傅重放磁带的最后几秒，杂音里传来一个孩子的声音。接下来谁会走进修理铺？试着在右侧 **Draft** 中写下这个人进门的场景。

![工作台演示，左侧是作品列表，中间是创作对话，右侧是可编辑的样稿。](https://cdn.jsdelivr.net/gh/liaowu-alex/Fictionwick@9aef837973f597c42d8b3c04e3e4c39566b0b342/examples/screens/studio.png)

要保存作品或继续之前的稿件，请[登录网页版](https://fictionwick.com/#login)。**桌面安装包暂未发布**，后续可在 [GitHub Releases](https://github.com/liaowu-alex/Fictionwick/releases) 下载。

## 预览新版前端

准备 Node.js 24 或更新版本和 npm，运行以下命令。

```sh
git clone https://github.com/liaowu-alex/Fictionwick.git
cd Fictionwick/modules/product/fictionwick-web
npm ci
npm run dev
```

打开 [127.0.0.1:5199](http://127.0.0.1:5199/)，即可体验新版首页、阅读和访客编辑器。[本机预览](../modules/product/fictionwick-web/)使用本地样例，无需密钥，不调用模型。关闭标签页前请复制想保留的文字。网页版不会自动接收本机草稿。线上后端、账号数据和部署配置不随仓库发布。

## 经典版工作台

以下说明适用于配有本机服务的经典版。它保留了原有界面，可以接入自己的模型服务，作品与网页版分开存储。已克隆仓库的读者可直接从仓库根目录进入 `modules/product/talewick-gui/`。

## 可以做什么

- **讨论与写作**：通过对话表达题材、人物、冲突、篇幅与结局要求，进入需求整理、故事规划和逐章写作。
- **审阅与修订**：生成独立审稿意见，支持整稿、定向和选段修订；候选与差异单独呈现，由你采纳。
- **保护已有稿件**：支持编辑、版本对比和恢复；生成期间手动修改了正文时，模型结果另行保留。
- **保存与恢复任务**：保存阶段产物、任务状态和完成的章节，支持取消、中断后恢复与刷新后找回进度。
- **使用创作资料**：导入 TXT/Markdown、管理知识与风格资料；数据模块提供资料分析、检索和相关性筛选能力，实际可用内容取决于本机资料库。
- **导出作品**：在工作台中导出 TXT 或 Markdown。

## 快速开始

为兼容已有配置，经典版保留目录名 `talewick-gui` 和环境变量前缀 `TALEWICK_`。

### 1. 准备环境

- Node.js **22.13 或更新版本**，以及 npm。
- Python **3.10 或更新版本**；确认终端执行 `python3 --version` 能显示版本。全文辅助检查只使用 Python 标准库。
- 下载本仓库 ZIP 并解压，或使用 Git 克隆仓库。
- 准备模型服务的 API 地址、模型名称与 API Key。默认 Agent 流程需要模型支持工具调用。

使用 Git 时，可先执行：

```sh
git clone https://github.com/liaowu-alex/Fictionwick.git
cd Fictionwick
```

请保留整个仓库的目录关系，产品服务会引用同级的数据、创作和验证模块。以下命令从仓库根目录开始执行：

```sh
cd modules/product/talewick-gui
npm ci
cp .env.example .env.local
```

Windows PowerShell 可用 `Copy-Item .env.example .env.local` 复制配置文件。

### 2. 配置模型

编辑刚复制的 `.env.local`，填写：

```dotenv
TALEWICK_API_BASE_URL=https://api.deepseek.com
TALEWICK_MODEL=your-model-id
TALEWICK_API_KEY=your-api-key
TALEWICK_PORT=4326
TALEWICK_ENGINE=ai-sdk
```

将 `your-model-id` 替换为你所使用服务实际提供的模型名称，将 `your-api-key` 替换为自己的密钥。示例文件里的模型名称也需要核对，不是可用性保证。其余超时配置可先保留示例值。

代码提供 DeepSeek 和 OpenAI-compatible 适配。使用其他服务时，修改基础地址和模型名称；具体模型对工具调用、结构化输出和输出长度的支持需要实际验证。

如需使用固定创作流程，可设置 `TALEWICK_ENGINE=fixed`。它只改变新创作任务的执行引擎，已有任务继续使用原引擎恢复；不表示对话入口及所有功能都不再需要工具调用。修改配置后重启服务。

### 3. 构建并启动

仍在 `modules/product/talewick-gui` 目录执行：

```sh
npm run build
npm start
```

打开 [http://127.0.0.1:4326](http://127.0.0.1:4326)。例如发送：

> 请写一篇约 3000 字的中文短篇：一位即将退休的邮递员收到一封寄给三十年前自己的信。以悬疑开场，重点写父女关系，结尾克制，不要用梦境解释。

完成后可以直接编辑，或选中一段并提出具体修改要求。需要通读全稿调整时，点击稿件页的「整稿修订」，填写目标，启动后查看方案、候选和复读风险，再决定采纳或保留原稿。只打开修订弹窗不会调用模型。

公开版不附带内部小说样本、拆解数据或旧发布包。六篇完整作品见 [阅读示例](README.md)，其中最新两篇交付于 2026-10-09；它们不自动进入资料库。

## 数据和模型调用

界面与服务在本机运行，模型生成会向你配置的模型服务发送本次任务需要的需求、稿件和资料，可能产生该服务的 API 费用。一次创作包含多次模型调用。新稿保存后的辅助检查通常另外请求两次；手动重查也可能产生费用。可在全文辅助检查面板取消检查。整稿修订的诊断、规划、场景修改和复读也会分别调用模型，次数随方案与失败恢复情况变化。

- API Key 由服务端读取，保存在本机 `.env.local`，不应提交到仓库。
- 任务和生成产物默认保存在产品目录的 `.local-runs/`，可通过 `TALEWICK_RUNS_DIR` 修改。
- 浏览器也保存项目和编辑状态。清除浏览器数据不会删除磁盘上的任务文件，但目前没有完整的项目一键重建界面。
- 重要作品请及时导出，并备份浏览器数据及任务目录。提交 Issue 或 PR 时，请移除密钥、私人稿件和个人路径。

## 当前边界

| 项目 | 当前情况 |
| --- | --- |
| 使用方式 | 本机网页工作台；源码服务默认监听 `127.0.0.1` |
| 创作引擎 | 默认 AI SDK ToolLoopAgent；保留固定流程 |
| 质量检查 | 模型审稿、全文状态与跨章事件链检查、独立 C01–C06 辅助检查；历史完整 Full15 平台未启用，公开规则版本的真实提供商验证仍有限 |
| 辅助检查范围 | C05 仅在明确要求四五章切口时适用；产品未连接参考语料，C06 显示未评估 |
| 资料库 | 需要本机导入或配置；开发记录中的样本数量不代表新安装自带相同资料 |
| 交互模式 | 一键成稿、定向修订和整稿修订已接入；轻度参与、专业审稿的完整逐阶段交互尚未完成 |
| 其他能力 | 风格训练、完整产品账号系统、原生桌面安装程序尚未完成 |
| 作品交付 | 工作台提供 TXT/Markdown；当前公开版未提供 PDF/ZIP 导出 |

任务成功或工程测试通过，不等于作品已经达到发表标准，也不证明某种写作方法一定改善文学质量。最终稿件仍需要作者判断和编辑。

## 项目结构

```text
modules/
  product/fictionwick-web/          # 新版前端访客预览
  product/talewick-gui/             # React 界面与 Node.js 本机服务
  creation/runtime/                # 需求、规划、正文、审稿与修订
  creation/novel-review/            # Python 辅助检查、公开规则与合成测试
  creation/write-short-fiction-candidate/references/  # 创作流程规则
  data/                            # 资料、来源、分析与知识供应
  validation/                      # 基础检查和实验验证工具

examples/                          # 六篇作品，含最新两篇修订稿，仅供阅读展示
licenses/                          # 第三方许可声明
```

经典版开发入口是 `modules/product/talewick-gui/`，模块分工见 [模块说明](../modules/README.md)。数据处理代码随项目公开，内部数据集不公开；新安装的资料库为空。

## 参与开发

欢迎通过 Issue 提交问题和建议，通过 Pull Request 改进项目。适合参与的方向包括安装体验、模型适配、任务恢复、资料检索、编辑交互、测试和文档翻译。

### 本地开发

先完成模型配置和 `npm ci`，然后在产品目录打开两个终端：

```sh
# 终端一：后端
npm start
```

```sh
# 终端二：前端开发服务器
npm run dev -- --port 4323
```

打开 [http://127.0.0.1:4323](http://127.0.0.1:4323)。Vite 默认把 `/api` 转发到 `4326`；如果修改了后端端口，也需要调整 `vite.config.ts` 中的代理。

提交前先在仓库根目录运行 `node tools/check-public.mjs`，再进入产品目录运行相关检查：

```sh
npm run test:runtime
npm run test:ui
npm run test:review
npm run build
```

`test:runtime` 覆盖包脚本指定的服务端、创作与资料采用流程、叙事观察、连续性与整稿修订协议、辅助检查任务和界面状态测试；`test:review` 运行 Python 检查协议测试。两者并非整个仓库的全部实验。测试通过也不能替代真实模型兼容性与作品质量验证。

### 提交建议

1. Bug 报告请包含复现步骤、预期与实际结果、系统和 Node.js 版本，以及脱敏的模型配置与错误信息。
2. 较大的功能或架构调整，先用 Issue 说明问题和方案，便于讨论范围。
3. PR 聚焦一个问题，说明改动、验证方式和已知限制；界面变更附截图。
4. 修改界面前阅读 [产品开发约定](../modules/product/talewick-gui/AGENTS.md)。改动应保留稿件保护、用户采纳和任务恢复行为。
5. 请勿提交 `.env.local`、私人运行目录、未获授权的文本或与改动无关的生成文件。

## 进一步阅读

- [产品运行入口](../modules/product/talewick-gui/README.md)
- [模块说明](../modules/README.md)
- [全文辅助检查](../modules/creation/novel-review/README.md)
- [文件式资料库](../modules/data/runtime/FILE-LIBRARY.md)
- [阅读示例](README.md)
- [第三方声明](../THIRD_PARTY_NOTICES.md)

## 许可证与第三方材料

本项目的原创代码采用 [GNU Affero General Public License v3.0（AGPL-3.0-only）](../LICENSE)。允许使用、修改和商业使用；分发受许可覆盖的作品时，须遵守相应的源码提供和许可证保留要求。如果修改本程序并通过网络供用户交互使用，须按许可证要求向这些用户提供该修改版本的对应源码。完整权利与义务以 [LICENSE](../LICENSE) 为准。

第三方代码、字体、图片和文本材料仍遵循各自的许可或授权说明，不因本项目采用 AGPL-3.0 而被重新授权。贡献者保留其贡献的版权，原创贡献按 AGPL-3.0-only 提供；如未来需要额外商业授权，将另行协商。参与方式见 [贡献指南](../CONTRIBUTING.md)。
