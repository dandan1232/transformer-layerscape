# Transformer LayerScape｜层境

跟着 14 步中文课程，看 Transformer 如何拆分 `The sky is deep and blue`、分配注意力并预测下一个词块。

[在线体验](https://150.158.48.172/tl/) · [实验室](#在实验室里动手试) · [3D 注意力短片](#试一试-3d-注意力短片) · [本地运行](#本地运行)

[![层境工作台第 1 步，左侧是中文课程，中间是三维模型，右下角的二维图选中了 deep](./docs/assets/transformer-layerscape-overview.png)](https://150.158.48.172/tl/?step=0&mode=guided)

## 第一次观察注意力

1. 点上图进入第 1 步。在电脑上选中右下角二维图里的 `deep`，左侧课程会显示它是第 4 个词块，三维空间里的 `T4` 也会亮起。
2. 打开「3D 注意力短片」，点「遮住未来」。读到 `deep` 时，为什么后面的 `and` 和 `blue` 变暗了？
3. 点「分配权重」，从 Head 1 切到 Head 2。观察权重最高的词块如何从 `deep` 变成 `is`。[对照两张截图](#试一试-3d-注意力短片)

这条路线使用预置教学数据，无需下载模型。想换成自己的英文句子时，再按提示下载约 87 MB 的 DistilGPT-2。模型在浏览器里运行，每句最多 12 个词块。

## 在实验室里动手试

[直接进入 KV 缓存实验](https://150.158.48.172/tl/?lab=cache)。本地运行时，在开发地址末尾加上 `?lab=cache` 即可。用实验室顶部的「复制实验链接」分享当前主题，链接只带实验名，不附带输入、回答或个人配置。未知主题会回到课程。

点击工作台顶部的「实验室」（手机上是烧瓶图标）。六个主题都有示例，无需下载模型。关闭实验室会回到原来的课程位置。下方截图可以点开看大图。

### 语义宇宙

选中 `cat`，在这组示例词里，最接近它的是 `dog`。把「观察层」从词嵌入切到第 1～6 层，看看近邻排名会不会变。

[![语义宇宙中，cat 与 dog、tiger、lion 相连，右侧按相似度列出三个近邻](./docs/assets/lab-space.png)](./docs/assets/lab-space.png)

拖动画面可以旋转，滚轮可以缩放。三维投影会丢失部分信息，近邻排名按原始向量的余弦相似度计算。

### 拆开模型，看它怎样预测下一个词

| 模型解剖 | KV 缓存 |
| --- | --- |
| [![拆开的第 1 层。两条虚线绕过多头注意力和前馈网络，接到两处加号](./docs/assets/lab-anatomy.webp)](./docs/assets/lab-anatomy.webp) | [![先输入 8 个词块再追加 8 个，全部重算累计 108 次，开启缓存累计 16 次](./docs/assets/lab-cache.webp)](./docs/assets/lab-cache.webp) |
| 拖动「展开程度」，沿虚线找到两处加号，看看原来的输入在哪里加回去。 | 输入 8 个词块再追加 8 个，开启缓存后，键和值的计算从累计 108 次降到 16 次。 |

| 一词之差 | 接力写作 |
| --- | --- |
| [![把 The cat likes to 里的 cat 换成 dog，比较第 5 层的注意力和下一词概率](./docs/assets/lab-compare.webp)](./docs/assets/lab-compare.webp) | [![第 4 轮写作中，example 的概率为 10%，实际抽中的是概率为 9.8% 的 place](./docs/assets/lab-writing.webp)](./docs/assets/lab-writing.webp) |
| 把 `cat` 换成 `dog`，下一个词是 `eat` 的概率从 12.4% 降到 8.4%。 | 第 4 轮里，概率最高的是 `example`，实际抽中的却是 `place`。 |

在「KV 缓存」里调整输入长度、追加次数和缓存精度，观察计算次数和内存占用的估算值。实际提速还取决于硬件和其他运算。

在「一词之差」里逐层比较最后一个位置的注意力。单看注意力差异无法解释最终预测。「接力写作」支持单步和连续生成，随时可以停下回看。

「一词之差」和「接力写作」的示例由 DistilGPT-2 预先计算。加载真实模型后，可以换成自己的英文输入，在浏览器本地推理。每句最多 12 个词块，写作时请为下一词留位置。

### 视频工厂

用当前工作台的输入制作第一人称短片，也可以在其他主题点「制作视频」。选横屏或竖屏、30 / 60 / 90 秒，再决定是否加上中文配音。

[![视频工厂预览 blue 如何分配注意力，右侧选中横屏、30 秒和中文配音](./docs/assets/lab-video.png)](./docs/assets/lab-video.png)

预览时静音。录制时请保持页面可见，完成后可以回放、保存。切换主题或关闭实验室会取消录制。格式随浏览器而定，字幕和画面中的输入会保留在成片里。

六条普通话讲解由 [Kokoro-82M](https://huggingface.co/hexgrad/Kokoro-82M) 的 `zf_xiaobei` 音色离线合成，合计约 2.7 MB。生成带配音的视频时，浏览器仅加载对应主题的音频。旁白解释原理，输入和实验结果显示在画面上。配音再生成说明见 [lab-voice.mjs](./scripts/lab-voice.mjs)。

## 试一试 3D 注意力短片

1. 在三维空间点击「3D 注意力短片」。手机上先切换到「三维空间」。短片沿用已选的词块和注意力头。没有选择时，预置案例从句子中间的 `deep` 和 Head 1 开始。
2. 点击「遮住未来」。读到 `deep` 时，后面的 `and` 和 `blue` 还不能参与计算。
3. 点击「分配权重」，再把 Head 1 切换到 Head 2。前者给 `deep` 的权重最高，为 38%。后者给 `is` 的权重最高，为 55%。「汇总信息」展示如何按这些权重组合各位置的信息。
4. 点击「导出 MP4」或「导出 WEBM」，保持页面可见，录制完整短片后点击「保存」。视频在浏览器本地生成，包含画面里出现的输入词块。关闭短片会取消未完成的录制，并保留工作台原来的课程位置和选择。

| Head 1 最关注 `deep` | Head 2 最关注 `is` |
| --- | --- |
| [![读到 deep 时，第一个注意力头给 deep 分配了 38% 的权重，后两个词块被遮住](./docs/assets/attention-head-1.webp)](./docs/assets/attention-head-1.webp) | [![同一位置切到第二个注意力头，is 的权重升至 55%，deep 降至 20%](./docs/assets/attention-head-2.webp)](./docs/assets/attention-head-2.webp) |

短片与二维图共用当前轨迹的注意力权重。预置案例采用教学示例，加载真实模型后使用所选层的推理数据。开启系统的减少动态效果选项时，短片默认暂停，可逐个查看静态镜头。

## 跟着最后一个词块穿越模型

点击三维空间的「Token 穿越」，用 25 秒跟随镜头经过词块、注意力、前馈、候选和揭晓五个阶段。镜头固定跟随输入的最后一个词块，因为预测下一个词块时读取的是这个位置的输出。切换注意力头可以比较同一位置从各个词块读取的信息。

真实模型模式下，注意力和前馈镜头展示选定层的数据，候选来自完整模型的最终输出。候选镜头最多展示概率最高的三项，揭晓镜头展示实际抽中的结果。可以先在二维采样实验里换一个 Seed，再打开短片对比结尾。导出的视频会包含输入文字和抽取结果。

## 当前状态

项目已完成 **M4：发布完善**。完整预置课程、浏览器真实模型、响应式体验、无障碍整改、跨浏览器质量门禁和生产 CI/CD 均已交付。

- React、Vite、TypeScript 基础工程已建立。
- 产品边界、需求、实施路线和测试验收方案已经固化。
- M1 的测试基线、中文工作台、统一 `ModelTrace`、共享 Store、中文课程、二维计算、三维空间、完整联动、能力检测、错误恢复和综合验收已经完成。
- 当前页面可以学习 Token、Embedding、LayerNorm、Q/K/V、Attention、Residual、MLP 与 Output 共十四项中文课程，在二维图中查看位置编码相加、归一化分布、三路投影、跨 Head 差异、两条残差旁路、`8→32→8` 前馈网络和完整词表概率，并通过 Temperature、Top-k、Top-p 与 Seed 实验可复现的采样结果；自由探索台支持跨步骤选择算子、Token、Block 与 Head，同时保留返回课程锚点的入口。三维空间同步展示 CONCAT、Pre-Norm、MLP 与 Block 输出链路。移动端按窄屏、粗指针和内存能力切换简化三维，横竖屏变化后会恢复当前课程、二维视图和共享选择；系统同时保存本地进度，并在数据、子视图或 WebGL Context 失败时保持核心课程可用。
- 分享链接可以直接恢复指定步骤与学习模式；没有分享参数时继续上次的本地进度。课程与二维说明跟随当前模型更新，高维向量图明确标出展示范围。四章末尾均提供可跳过的小练习和答题解释，顶部帮助入口支持术语查询、快捷键说明与重新查看引导。
- 三维空间新增 **3D 注意力短片**，用 20 秒展示一个词块如何读取上下文。可以暂停、拖动进度、切换词块和注意力头，也可以在支持录制的浏览器里导出带中文字幕的无声视频。
- M4 验收时的自动化基线为 216 条单元/组件测试；生产构建已通过 Chrome 桌面/移动发布门禁、8 条产品冒烟、2 条性能预算和 9 条视觉回归。GitHub Actions 还会在部署前自动验证 Chromium、Firefox、WebKit、Pixel 7 与 iPhone 15 配置。
- 真实模型候选固定为 DistilGPT-2 的不可变 Revision，预计主动下载 87.02MB；文件哈希、加载覆盖项和许可证边界见 [真实模型资源基线](./MODEL_RESOURCES.md) 与 [第三方声明](./THIRD_PARTY_NOTICES.md)。
- 插桩图通过 Node CPU 与浏览器 WASM 实测，81 个额外输出覆盖 Embedding、Q/K/V、Attention、Residual 与 MLP，完整下载仍约 87.03MB；方案与数值校验见 [插桩 ONNX 技术探针](./MODEL_INSTRUMENTATION.md)。
- [模型 Worker 协议](./MODEL_WORKER_PROTOCOL.md)已覆盖握手、加载进度、推理、取消、释放、结构化错误和张量 Transferable，后续下载与缓存实现复用同一请求关联机制。
- [真实模型下载与缓存](./MODEL_DOWNLOAD_CACHE.md)已实现下载前确认、流式进度、取消、重试、SHA-256 校验和按 Revision 隔离的 Cache Storage；浏览器实测从缓存读取 87,020,477 字节并在 Worker 内完成插桩与 WASM Session 初始化，主线程保持响应。
- [真实模型轨迹适配器](./MODEL_TRACE_ADAPTER.md)把所选 DistilGPT-2 层映射为 22 个语义张量，并与预置适配器复用同一运行时契约；浏览器第 6 层实测覆盖 12 Heads、50,257 个词表候选，概率和 Attention 归一化及残差/MLP 数值校验均通过。
- [真实模型参数实验](./MODEL_EXPERIMENTS.md)支持英文输入、Layer 1～6、Temperature、Top-k、Top-p 与 Seed；精确 GPT-2 Token 数在 ONNX 执行前限制为最多 12，合法结果可切入工作台并随时恢复预置案例。
- [真实模型性能与内存](./MODEL_RUNTIME_PERFORMANCE.md)只请求所选层必需输出，分块构建可取消摘要，并提供显式 Session 释放；12 Token Trace 的 Transferable 预算不超过 1.3MB，真实浏览器恢复预置后 Worker 数回到基线。

## 目标体验

- 桌面端同屏展示中文课程、二维计算图、三维模型和统一时间轴。
- 移动端提供完整二维课程以及按能力降级的简化三维视图。
- 2D、3D、课程和时间轴读取同一份 `ModelTrace`，支持双向选中与同步播放。
- 预计算案例随站点提供，首次访问无需下载模型即可学习。
- 真实模型由用户主动下载，并在浏览器本地运行。
- 默认讲通俗中文，公式、张量形状和伪代码作为可展开的深入内容。
- 不接入账号、后端、云同步或使用统计。

## 里程碑

| 里程碑 | 目标 | 状态 |
| --- | --- | --- |
| M0 | 工程、需求、实施与测试基线 | 已完成 |
| M1 | Token→Attention→Output 联动垂直切片 | 已完成 |
| M2 | 完整预置 Transformer 课程 | 已完成 |
| M3 | 浏览器真实模型模式 | 已完成 |
| M4 | 跨浏览器、性能、无障碍与发布完善 | 已完成 |

## M4 验收摘要

| 验证项 | 结果 |
| --- | --- |
| 单元与组件测试 | 29 个文件、216 个用例通过 |
| 覆盖率 | Statements 85.47%、Branches 76.51%、Functions 79.79%、Lines 86.94% |
| Chrome 生产构建 E2E | 发布/无障碍 5 / 5、产品冒烟 8 / 8、性能 2 / 2、视觉 9 / 9 |
| 自动跨浏览器门禁 | Chromium、Firefox、WebKit、移动 Chrome、移动 Safari 配置，全部通过后才部署 |
| 生产依赖审计 | 0 个已知漏洞（`npm audit --omit=dev`） |
| 生产态性能 | 首交互 705ms；3D 就绪 952ms；步骤反馈 9.2ms；桌面约 43.7 FPS；无外部请求 |

详细证据见 [M3 验收报告](./docs/testing/reports/m3-acceptance.md) 与 [M4 验收报告](./docs/testing/reports/m4-acceptance.md)。

## 技术栈

| 领域 | 技术 |
| --- | --- |
| 前端 | React 19、Vite 8、TypeScript |
| 二维可视化 | React SVG、D3 |
| 三维可视化 | Three.js、React Three Fiber、Drei |
| 状态与动效 | Zustand、GSAP |
| 浏览器模型 | Hugging Face Tokenizers、ONNX Runtime Web |
| 质量验证 | oxlint、Vitest、Playwright |

## 本地运行

建议使用 Node.js 22.12 或更高版本及 npm。在仓库根目录运行

```bash
npm ci
npm run dev
```

打开 Vite 输出的本地地址即可学习预置课程，无需单独启动后端服务。想复现上面的操作，可在本地地址后加上 `?step=0&mode=guided`。

## 当前可用命令

```bash
# 本地开发
npm run dev

# 静态检查
npm run lint

# TypeScript 检查并生成生产构建
npm run build

# 本地预览生产构建
npm run preview

# 交互式单元测试
npm test

# 单次运行单元测试
npm run test:run

# 生成覆盖率报告
npm run test:coverage

# 运行 Playwright 端到端测试
npm run test:e2e

# 发布级跨浏览器、无障碍与响应式门禁
npm run test:e2e:release

# 生产依赖安全审计
npm run audit:production

# 验证真实模型缓存、Worker 插桩和 WASM 初始化（需本地固定模型缓存）
npm run verify:model:download

# 验证真实第 6 层到统一 ModelTrace 的完整链路
npm run verify:model:trace
```

首次运行 Playwright 前，需要安装测试浏览器：

```bash
npx playwright install
```

生产 CI/CD 已配置在 GitHub Actions；其部署密钥只保存在 GitHub Secrets 中。

## 生产部署

推送到 `main` 后，GitHub Actions 会依次执行 lint、单元/组件测试、生产构建、生产依赖审计、五组跨浏览器/设备发布与无障碍检查，以及 Chromium 产品冒烟和性能预算。全部通过后，工作流通过 SSH 和 `rsync` 增量同步生产静态文件，在服务器上用固定的运行时基础镜像构建带 Commit SHA 的 Docker 镜像，并在替换 8080 端口上的现有容器前启动临时容器完成健康检查。替换后的健康检查失败时会自动恢复上一个镜像。

工作流需要在 GitHub `production` Environment 或仓库 Actions Secrets 中配置：

- `DEPLOY_HOST`：生产服务器地址；
- `DEPLOY_USER`：SSH 用户；
- `DEPLOY_SSH_KEY`：仅用于部署的私钥；
- `DEPLOY_KNOWN_HOSTS`：固定的 SSH 主机公钥记录。

生产入口为 <https://150.158.48.172/tl/>。部署工作流也可以从 GitHub Actions 页面手动触发。

容器仍在根路径提供页面。构建产物使用相对地址，OpenResty 转发时去掉 `/tl/` 前缀。将以下规则放进现有的 IP 站点，保留站点的 HTTPS 跳转与证书配置。

```nginx
location = /tl { return 308 https://150.158.48.172/tl/$is_args$args; }
location ^~ /tl/ {
    proxy_pass http://127.0.0.1:8080/;
}
```

## 开发与提交规范

实施以单个工作包为最小交付单位：

1. 开始前确认工作树和需求范围。
2. 实现最小闭环并添加相应测试。
3. 至少通过 lint、相关测试和生产构建。
4. 只暂存当前工作包涉及的文件。
5. 每个工作包独立 Commit，并在验证后 Push。
6. Commit 使用 Conventional Commits 前缀和清晰的中文描述。

删除文件、大规模重构、修改 Git 历史、修改 CI、环境配置或数据库前必须单独确认。

## 隐私与许可证

- 真实模型在浏览器本地处理输入。导出视频时，画面中出现的输入文字也会保留在视频里，分享前请检查。
- 第三方依赖、字体和模型必须保留各自要求的许可证信息。
- 项目自身使用 [MIT License](./LICENSE)，版权所有者为“念安/waitu1232”。
