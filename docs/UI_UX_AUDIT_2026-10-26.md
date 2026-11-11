# UI/UX 自检与优化 · 2026-10-26

适用版本：Windows 桌面 0.11.3、Android mobile 第 7 版（versionCode 1107）。macOS 共用桌面源码，但本轮没有 macOS 运行环境。

## 范围与采用的规范

本轮覆盖桌面与移动端的星云／首页、命盘、问事、生日簿、星迹、设置、音乐入口、通用弹窗，以及十种算法输入和四种真实命盘结果。保留桌面的三维星云与银灰磨砂表面，移动端沿用已确认的日间「月白银紫」和夜间「深紫星夜」。不更换 UI 框架。

使用 `D:/project/ui-ux-ai-skills/` 中的以下规范：

- `01-design-knowledge/ui-ux-pro-max-skill/.claude/skills/ui-ux-pro-max/SKILL.md`：先无障碍、触摸与反馈，再布局、字体和颜色；查询 `keyboard focus modal --domain ux`，核对本地 quick-reference 与 pro-rules。
- `04-ui-quality-review/ui-skills/skills/fixing-accessibility/SKILL.md`：导航和页签状态、键盘操作、模态焦点、控件标签和错误反馈。
- `04-ui-quality-review/ui-skills/skills/baseline-ui/SKILL.md`：采用可读性、焦点和操作面积检查；沿用现有原生 HTML/CSS/JS 组件，不引入 React/Tailwind。
- `05-motion-interaction/emilkowalski-skills/skills/mobile-native/SKILL.md`：核对移动安全区、动态视口、原生表单、触摸和键盘视口。

目录中其余营销、研究、新建视觉风格和特定框架技能不适用于本轮现有产品修复，未作为强制改造依据。

## 已验证的问题与修复

| 问题与证据 | 修复 | 覆盖范围 |
| --- | --- | --- |
| 通用弹窗使用普通 section 和手写 Tab 循环；背景仍可获得焦点，普通删除弹窗没有通用焦点恢复 | 改用原生 `dialog.showModal()`；关闭时恢复触发控件，屏蔽弹窗打开时的场景快捷键；保留原有取消／确认流程 | 两端通用弹窗、生日编辑、删除、导出 |
| 桌面自定义下拉框原本挂在 body，在原生模态层下不可操作 | 下拉层挂到所属的已打开 dialog；Escape 先收起选项，再关闭弹窗 | 桌面表单与生日编辑 |
| 桌面导航只有 active 样式；结果按钮没有页签语义和键盘切换 | 同步 `aria-current`；页签提供 tablist/tab/tabpanel、选中状态及方向键/Home/End；添加跳到内容链接 | 两端导航与所有结果 |
| 计算失败主要依赖会消失的 Toast | 在原表单旁保留可聚焦的 alert，保存输入并提供重试 | 四种命盘及太阳时的计算表单 |
| 有记录但筛选无匹配时仍显示「还没有留下星迹」 | 区分真正空库和筛选无匹配，给出调整筛选的提示；状态区播报总数及当前数量 | 两端星迹 |
| 桌面说明多为 10–11px，首页／音乐部分小按钮的高度不足 24px | 提升相关说明至 13px、输入至 14px、按钮操作区域至至少 32px；保留密集命盘图形的独立字号 | 桌面表单、设置、模块列表、首页和音乐 dock |
| 移动端模块说明和首页卡片描述偏小，复选项只有小方框容易点击 | 描述使用 14px，复选项整行至少 48px；增加按压反馈 | Android 首页、模块列表与设置 |
| 日间错误 Toast 的背景被共享配色覆盖，形成低对比的红字／深粉底 | 显式使用主题表面和各主题错误文字色，独立检查两种主题 | Android 全局错误提示 |

共用修复集中在 `desktop/web/ui-quality.js` 与 `ui-quality.css`，两端入口明确加载。Android 打包脚本显式包含这两个文件，验证已签名 APK 的实际根入口和源文件一致。

## 验证证据

- [UI 浏览器回归](validation/ui-ux-2026-10-26/report.json)：使用实际 EXE 本地 HTTP 服务与 Android APK 提取资源，覆盖十种表单、四种命盘、六个导航目的地、计算失败、无匹配记录、弹窗隔离与焦点恢复、键盘页签、桌面 1000/1440/1920px，以及移动 320/375/390/430/768px 和 844×390 横屏。移动端分别验证两种主题的辅助文字、主按钮及错误提示对比度。
- [Android 既有流程回归](validation/ui-ux-2026-10-26/mobile-regression/report.json)：主题记忆／跟随系统、四种真实命盘、五种问事、摇动与点按接管、取消、回包丢失重试、保存和回放，10 组检查与 40 张截图。
- [Android 导出回归](../Android/validation/revision-7/exports/export-report.json)：8 项检查，包含取消、失败／重试、写入中状态、提示词和 JSON 字节、最近导出、刷新及无桥接的预览。
- Python `tests/`：134 项通过；Android 后端及 DEX 链接测试 16 项通过，另执行 JVM 摇动波形检查。
- 桌面原有问事浏览器回归：塔罗、雷诺曼洗牌与选牌，六爻逐掷生成／丢包重试，取消和回放等 5 组通过。
- [Android 发布审计](../Android/validation/revision-7/release-report.json)：验证 APK 签名／对齐、versionCode、实际 DEX 层级、入口、当前资产，以及算法、WASM、轮子、星历和图片资源的保留。
- [交付核对](validation/ui-ux-2026-10-26/delivery.json)：将当前 EXE 和 APK 哈希、包内 UI 资源一致性、EXE 后端自检及本轮证据绑定。

复现命令和测试入口为 `scripts/check_ui_quality.cjs`、`Android/tools/check-mobile-r6.cjs`（保留历史脚本名，可通过环境变量指定新报告目录）、`check-mobile-r3.cjs`、`verify_theme_release.py`。

## 验证边界

本轮 Windows 原生 WebView 窗口自检多次返回 `Main window failed to start`，旧版 0.11.2 在相同环境也失败。没有把浏览器访问 EXE 本地服务的结果记为原生窗口验证通过。EXE 后端自检与包内资源核对单独记录。

Windows 安装器已编译并核对所含 EXE 的哈希；隔离目录下的动态安装测试在注册阶段返回 `RegCreateKeyEx` 错误 5（拒绝访问），安装器随后回滚。没有将安装／升级／卸载全流程记为通过；完整日志保留在 `.cache/ui-ux-audit/installer-verification/install.log`。

没有 Android 真机或模拟器验证；传感器、系统文件选择器及系统栏相关流程采用浏览器桥接模拟、Java 波形或静态检查。没有 macOS 实机运行、TalkBack／VoiceOver／NVDA 人工验收、系统最大字号或真实 IME 验证。浏览器窄视口不等于真机验证。本轮是有范围的一次自检，不声称完整的 WCAG 合规认证。
