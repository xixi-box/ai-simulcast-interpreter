# AI Simulcast Interpreter

题目二：AI 同声传译助手。

本项目面向英语演讲、技术分享、国际会议和网课场景，将单向外语音频流实时、流畅地转换为中文字幕，并展示自动修正、术语表、会后总结和字幕导出能力。

## Demo

Demo 视频链接：待录制后补充。

当前版本提供内置技术演讲流，不依赖外部 API，评委可以直接复现核心效果：

- 点击“开始同传”，系统逐条生成中文字幕。
- 第二条字幕先以低延迟草稿出现，随后根据上下文自动修正。
- 术语表会把 `latency`、`RAG`、`vector database` 等术语稳定成指定中文译法。
- 页面展示平均延迟、修正次数、稳定字幕比例和中文字幕字数。
- 支持中文语音播报和 WebVTT 字幕导出。
- 可切换到 Qwen Omni 麦克风实时流，通过阿里百炼免费额度模型做真实语音识别和翻译。

## 运行方式

```bash
npm install
npm run dev
```

## 接入阿里 Qwen Omni 实时语音

真实麦克风模式使用阿里百炼 DashScope Qwen Omni realtime WebSocket。为了不把 API Key 暴露在浏览器里，项目提供本地 Node 代理：

1. 复制环境变量文件。

```bash
cp .env.example .env
```

Windows PowerShell：

```powershell
Copy-Item .env.example .env
```

2. 在 `.env` 中填写：

```bash
DASHSCOPE_API_KEY=你的阿里百炼 DashScope API Key
QWEN_PROXY_PORT=8787
VITE_QWEN_PROXY_HOST=127.0.0.1:8787
```

3. 启动 Qwen 代理。

```bash
npm run qwen:proxy
```

4. 另开一个终端启动前端。

```bash
npm run dev
```

5. 页面中把“输入源”切换为“Qwen Omni 麦克风”，选择 realtime 模型后点击“开始同传”。

项目根目录已经提供本地 `.env` 填写位：

```bash
DASHSCOPE_API_KEY=
QWEN_PROXY_PORT=8787
VITE_QWEN_PROXY_HOST=127.0.0.1:8787
```

把 Key 填到 `DASHSCOPE_API_KEY=` 后面即可。`.env` 已被 `.gitignore` 忽略，不会提交到公开 GitHub。

当前模型白名单和页面展示包含你指定的全部 8 个模型：

- `qwen3.5-omni-plus-2026-03-15`
- `qwen3.5-omni-plus-realtime`
- `qwen3.5-omni-flash`
- `qwen3.5-omni-plus-realtime-2026-03-15`
- `qwen3.5-omni-flash-realtime-2026-03-15`
- `qwen3.5-omni-flash-realtime`
- `qwen3.5-omni-plus`
- `qwen3.5-omni-flash-2026-03-15`

其中麦克风实时同传只能选择带 `realtime` 的模型，因为普通 plus / flash 模型更适合 HTTP 多模态请求，不适合浏览器实时音频流。页面会展示全部 8 个模型，但会禁用非 realtime 模型并标注“非 realtime”。

官方参考：

- 阿里云百炼模型列表：<https://help.aliyun.com/zh/model-studio/models>
- Qwen realtime 多模态 API：<https://docs.qwencloud.com/api-reference/real-time-multimodal>

构建和测试：

```bash
npm test
npm run build
```

## 技术栈与依赖

- React：前端交互和状态管理。
- TypeScript：领域模型和工程约束。
- Vite：开发服务器和构建工具。
- Vitest：核心字幕逻辑测试。
- lucide-react：按钮和面板图标。
- ws：本地 Qwen Realtime WebSocket 代理。

原创功能主要位于：

- `src/domain/captionEngine.ts`：字幕插入、修订、术语重渲染和指标计算。
- `src/domain/glossary.ts`：术语表替换。
- `src/domain/exporters.ts`：WebVTT 导出。
- `src/domain/summary.ts`：会后总结生成。
- `src/providers/qwenOmni.ts`：Qwen 模型白名单、Realtime session 配置和事件映射。
- `src/providers/qwenRealtimeClient.ts`：浏览器麦克风采集和 Qwen Realtime 客户端。
- `server/qwenProxy.mjs`：本地 WebSocket 代理，负责把前端连接安全转发到 DashScope。
- `src/App.tsx`：同传控制台、字幕时间轴、修正轨迹、术语表和总结界面。

当前版本保留确定性的 mock 同传事件流，便于公开评审稳定复现；同时支持通过 Qwen Omni realtime 模型接入真实麦克风语音识别和翻译。

## 核心设计

### 实时但可修正

同传字幕不是一次性写死，而是以 `segment id + revision` 管理。系统可以先输出 draft caption，等上下文更充分时用更高 revision 覆盖旧字幕，同时保留历史版本和修正原因。

这直接对应题目要求中的“系统需具备修正能力，能够自动纠正之前识别或翻译的错误”。

### 低延迟与稳定优先

页面提供两种模式：

- 低延迟：更快显示草稿字幕，适合跟上现场节奏。
- 稳定优先：节奏稍慢，但字幕更稳定，适合课程和会议。

### 术语表

技术分享中最容易出现专有名词误译。术语表允许用户提前配置英文术语和中文译法，字幕渲染时自动应用，提高一致性。

### 可量化反馈

页面实时展示：

- 平均延迟。
- 自动修正条数。
- 稳定字幕比例。
- 中文字幕字数。

这些指标用于证明系统不只是“能翻译”，还关注跟听效率和输出质量。

## 比赛交付策略

仓库采用持续 PR 的方式开发，每个 PR 只做一件事。详细计划见 [docs/pr-plan.md](docs/pr-plan.md)。

推荐 PR 节奏：

1. 初始化项目与规划文档。
2. 实现同传事件模型。
3. 实现实时字幕控制台。
4. 实现自动修正轨迹。
5. 实现术语表。
6. 实现会后总结和导出。
7. 接入真实 AI 服务接口。
8. 补充 Demo 视频和最终文档。

## Demo 视频录制脚本

1. 展示 README，说明选题和运行命令。
2. 打开页面，介绍“低延迟字幕 + 可修正字幕”的设计目标。
3. 点击开始同传，展示字幕逐条出现。
4. 等待第二条字幕自动修正，点击该字幕展示 revision history。
5. 新增一个术语，展示字幕译法即时更新。
6. 打开中文语音播报，展示字幕转语音。
7. 展示指标面板、会后总结和 VTT 导出。
8. 说明后续真实 ASR/翻译/TTS provider 的接入计划。

## 知识产权与学术诚信

本项目从零创建，核心业务逻辑和界面代码为原创实现。第三方依赖已在“技术栈与依赖”中列明。若后续引入新的第三方库、复用历史代码或外部片段，应在对应 PR 描述和 README 中说明来源、用途和原创功能边界。
