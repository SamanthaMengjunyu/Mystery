# 桌面沉浸界面与逐级阅读 · 2026-11-09

本轮按用户确认的[六屏效果稿](../output/design-preview-2026-11-09/mystery-six-screen-concept-v1.png)和[命盘细节稿](../output/design-preview-2026-11-09/mystery-astrology-concept-v1.png)实现桌面源码。重点是让主场景保持在窗口内，用明确的操作打开下一层内容，并以短程反馈增强互动感。

## 实际界面

以下均为当前源码与真实桌面 HTTP 后端运行截图。人物、出生信息、记录和备注使用隔离的虚构演示数据。

- [星云首页](validation/immersive-desktop-2026-11-09/showcase/01-home.png)
- [完整命盘与当前解读](validation/immersive-desktop-2026-11-09/showcase/02-astrology.png)
- [塔罗洗牌阶段](validation/immersive-desktop-2026-11-09/showcase/03-tarot.png)、[选牌阶段](validation/immersive-desktop-2026-11-09/showcase/07-tarot-picking.png)
- [生日簿地球与人物列表](validation/immersive-desktop-2026-11-09/showcase/04-birthday-atlas.png)
- [星迹](validation/immersive-desktop-2026-11-09/showcase/05-records.png)
- [设置分类](validation/immersive-desktop-2026-11-09/showcase/06-settings.png)

## 设计与交互

| Before | After | Why |
| --- | --- | --- |
| 设置、命盘和模块入口沿一张长页面展开 | 工作区和主要面板固定在视口内；长资料在主动打开的阅读层内查看 | 保持背景与操作位置稳定，降低网页下滚感 |
| 结果先呈现标题与长说明，图形或当前解读落到下方 | 完整图形、核心指标和选中解读处于同一屏；更多说明通过「展开当前解读」进入原生模态浮层 | 让用户先理解当前结果，再决定深入的方向 |
| 阅读导航用 scrollIntoView 移动整片内容 | 阅读页签切换五行、四柱、星体、宫位、大运和结构；当前只显示一个阅读层 | 保持空间连续性，避免跳到一段长文中的某处 |
| 设置同时展示五组长内容 | AI、空间动效、本机数据、定位提醒和关于采用分类页签；备用模型折叠在 AI 分类内 | 降低初始信息量；表单与处理状态留在原分类 |
| 长表单与生日编辑需要连续下滚 | 计算表单分为短步骤，生日编辑分为基本资料／地点／代表色与备注；切换方式保留步骤与草稿 | 让一个阶段对应一个明确任务 |
| 多个隐藏步骤同时触发必填校验时可能把焦点带到不可见处 | 只揭示第一个无效字段所在的步骤，随后使用原生校验和焦点 | 隐藏内容保持完整可提交，同时能定位错误 |
| 星迹行随记录数量不断向下延伸 | 根据当前可用高度分组；上一组／下一组与全库筛选都可使用，分别显示匹配数和本组数量 | 全部记录可达，主舞台不随库大小增长 |
| 返回快捷键可能直接离开整个功能页 | Escape 优先收起说明、地图筛选或侧栏，再返回；Home/End 保留页签、选择器与阅读区自身的行为 | 让退出方向与进入层级对应 |
| 按钮反馈单薄，原场景波纹持续 880ms | 细微可中断物理弹簧按压，内容进场 220ms、侧栏 240ms、桌面路由波纹 280ms | 反馈即时，同时说明空间与状态变化 |
| 抽牌阶段主要依赖文字状态 | 塔罗和雷诺曼展示洗牌／切牌／选牌／揭示进度，由真实 ritualState 更新 | 显示当前可执行的动作，不允许跳过洗牌与取牌规则 |

保留银灰星云、深色透明阅读表面、香槟重点色和图形各自的语义配色。命盘与解读使用真实计算数据；完整数据、时间依据、规则和回放继续可达。新增样式与控制器只在桌面入口启用。

主界面适配一屏；原始数据、长篇 AI 解读和用户主动展开的高级项在各自有边界的阅读区内滚动。窄窗口会收敛辅助文案，并保留完整阅读浮层。

## 动效实现

- 新增依赖为零，继续使用项目现有原生 HTML/CSS/JavaScript、Three.js 与原生 dialog。
- 物理按压采用 stiffness 560、damping 32 的弹簧，按下目标 scale 0.975；松开与再次按压从当前位置及速度续接。
- 动效只改变合成属性：按压 scale、进退 transform 与 opacity；不逐帧改变宽高或边距，不动画大面积模糊。
- 键盘触发即时响应；应用的「减少动态效果」和系统 prefers-reduced-motion 都会抑制新增位移动效。原有场景画质与动效偏好继续由既有设置控制。
- 按压、浮层、路由与阅读切换各自有明确目的；不增加无操作目的的循环弹跳。

采用 `D:/project/ui-ux-ai-skills/` 中 `interface-design` 的间距、层级与现有组件复用原则，以及 `emil-design-eng` 的频率、时长、弹簧、可中断性和减少动效原则。继续以原生控件、展开状态、焦点恢复及键盘可达性检查收尾。

## 验证结果

- [沉浸桌面回归](validation/immersive-desktop-2026-11-09/report.json)：11 组检查通过，312 次布局测量，8 张验收截图，无页面 JavaScript 错误。
- 覆盖 1000×700、1440×940、1920×1080，以及 800×640 的缩放宽度；六个主目的地、十种分步骤表单、四种真实命盘及所有阅读层、五类设置均有检查。
- 主工作区、页面壳、输入面板、结果容器与主命盘阅读区均检查无整体滚动；首个输入步骤无须下滚。测试还覆盖完整星迹分页、筛选重置、原位星体选择、深入阅读与 Escape 返回。
- 原生生日弹窗实际填写并保存地点和备注；检查隐藏步骤的必填项、离线地点选择、保存与关闭后的焦点恢复。
- 弹簧实际测量按压缩放与释放归位；验证键盘路由和系统减少动态效果跳过位移。设置内自定义选择框的 Home/End 与 Escape 有独立检查。
- [既有桌面 UI 回归](validation/immersive-desktop-2026-11-09/ui-regression/report.json)：7 组通过，覆盖表单错误、页签、模态隔离与焦点恢复、空筛选和跳转内容入口。
- [问事交互回归](validation/immersive-desktop-2026-11-09/ritual-regression.json)：5 组通过，覆盖真实洗牌提交、切牌与选牌、丢包重试、逐掷六爻、取消和回放、正常动效生命周期。
- Python 离线测试：134 项通过。新增及修改 JavaScript 语法检查通过。
- [主页与地图细节检查](validation/immersive-desktop-2026-11-09/showcase/layout-details.json)：主页探索入口与底部操作区保留间隔；地图图例避开打开的人物列表。

复现主要回归：

```powershell
New-Item -ItemType Directory -Force .cache/immersive-ui | Out-Null
.cache/desktop312/Scripts/python.exe run_desktop.py --serve --data-dir .cache/immersive-ui/test-data --ready-file .cache/immersive-ui/ready.json
# 在另一终端按顺序运行，使用隔离数据，勿指向个人资料目录：
node scripts/check_immersive_desktop.cjs .cache/immersive-ui/ready.json
$env:MYSTERY_UI_DESKTOP_ONLY='1'
node scripts/check_ui_quality.cjs .cache/immersive-ui/ready.json
node scripts/check_ritual_interactions.mjs .cache/immersive-ui/ready.json
.cache/desktop312/Scripts/python.exe scripts/check_desktop.py
```

本轮在不同隔离数据服务上并行执行各回归组。实际图形与交互通过 Chrome 访问桌面后端验证；未将其标记为原生 WebView 窗口通过。此前环境的 WebView 启动限制仍在，macOS、Android、屏幕阅读器人工验收和安装／升级流程不属于本次验证。EXE 和安装器尚未重打包，版本号保留 0.11.4，本次为未发布源码更新。

## 代码位置

桌面呈现与步骤控制集中在 `desktop/web/desktop-experience.js` 和 `desktop-experience.css`；桌面入口显式加载。`app.js` 接入分类、分页、表单与弹窗；`natal-charts.js` 保留计算结果和图形交互，并为桌面阅读层提供切换事件；`transitions.js` 接收桌面专用时长，其他界面继续沿用原默认值。
