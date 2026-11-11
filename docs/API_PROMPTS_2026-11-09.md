# API 与提示词导出检查 · 2026-11-09

本次检查包含真实外部调用、本地 HTTP 协议回归和桌面界面操作。只使用人工测试样例，Key 从已有配置读入内存；没有将 Key 复制到源码、记录、导出文件或检查报告，也没有修改原配置。未重新构建 EXE、安装包或 APK。

## 真实调用结果

| 服务 / 模型 | 模型列表 | 文本对话 | 流式响应 |
|---|---|---|---|
| SiliconFlow / DeepSeek-V4-Pro | 99 个，模型存在 | 通过 | 通过 |
| SiliconFlow / DeepSeek-V4-Flash | 同上 | 通过 | 通过 |
| SkyEngine / gemini-3.1-pro-preview | 303 个，模型存在 | 两次均 HTTP 500 | 两次均通过 |
| SkyEngine / doubao-seed-1-6-250615 | 同上 | 两次均通过 | 两次均通过 |

Gemini 非流式接口返回 `pick account fail` / `no available account after smart route health filtering`。这是本次收到的上游错误；流式接口可用不能证明非流式路由正常，因此报告保留两次失败。应用解读使用流式接口，设置测试会分别展示两项状态。

SiliconFlow 主模型的八字、西方占星、紫微、印度占星、六爻、梅花、塔罗、雷诺曼，逐项完成完整解读和带同模块对照记录的追问，共 16 个实际任务，全部返回非空文本、保存历史且不修改计算结果。故意使用无效主模型后的速览回退也通过。它们证明本次配置在检查时可调用，不代表服务今后持续可用。

原始检查数据（均不含凭据）：

- [SiliconFlow 全流程](validation/api-prompts-2026-11-09/siliconflow-live.json)
- [SkyEngine 首次检查](validation/api-prompts-2026-11-09/skyengine-live.json)
- [SkyEngine 失败项复测](validation/api-prompts-2026-11-09/skyengine-recheck.json)

## 修改内容

- 八类结果页顶栏、AI 解读区、追问区均提供“导出提示词”。太阳时与答案之书没有 AI 解读，不增加无效入口。
- 使用本机原有提示词构造器，导出内容与在线调用的消息一致；追问包括当前结果、已有解读、历史对话、当前问题和最多四份对照记录。无须 API Key，无外部请求。
- 原生弹窗预览完整内容，支持复制和 TXT 下载；剪贴板权限失败时尝试系统复制，仍失败则选中全文提示手动复制。关闭弹窗保留追问草稿和对照选择。
- 导出预览为固定窗口内的独立阅读区，不增加页面整体滚动。Android 的源文件入口也已同步，但未声称 Android 真机验证通过。
- 设置增加“测试连接”，使用当前表单配置，分别验证文本与流式响应，不自动应用配置。
- 修复空白 SSE、流内错误对象和 JSON 冒充 SSE 被当作成功；连接提前结束和长度截断会报错，已有文本保留并标记不完整。
- 当服务明确拒绝 `stream_options` / `include_usage` 参数时，只去掉该选项重试一次；401 等错误不会触发这次重试。读取超时和连接中断转换为可读提示，错误回显隐藏 Key。

## 验证

- Python 全套：140 项通过。新增本地真实 HTTP 服务覆盖协议成功、拒绝、空响应、错误事件、截断、用量参数兼容及八类导出与在线消息一致性；也验证非流式失败而流式可用的情况。
- 桌面导出交互：八类模块逐项验证首次与追问导出、实际剪贴板、对照和历史；TXT 内容与预览一致，复制权限失败时全文可手动复制。800×640、1000×700、1440×940 的导出弹窗均在窗口内，无整体滚动。
- [导出交互检查数据](validation/api-prompts-2026-11-09/ui-report.json)与[实际预览截图](validation/api-prompts-2026-11-09/prompt-preview.png)。
- 桌面沉浸布局回归：11 组、312 次布局测量、8 张截图全部通过，覆盖 800×640 至 1920×1080；未产生页面错误。[布局检查数据](validation/api-prompts-2026-11-09/immersive-regression/report.json)。

复查命令：

```powershell
.cache/desktop312/Scripts/python.exe scripts/check_desktop.py
node scripts/check_ai_exports.cjs .cache/api-audit/ready.json .cache/api-audit/provider.json
```

界面检查需要运行独立桌面预览服务和本地测试 Provider。真实外部检查使用 `scripts/check_llm_live.py --settings <已有私有配置路径> --report <报告路径>`，可指定 `--provider` 或 `--smoke-only`；这些检查会实际调用服务并产生用量，不应作为离线自动测试运行。
