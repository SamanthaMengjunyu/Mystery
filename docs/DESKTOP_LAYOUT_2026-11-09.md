# 桌面边距与可收起导航检查 · 2026-11-09

本轮修改桌面源码，沿用银灰磨砂、星云场景与以色面和留白分组的既有设计。未重新打包 EXE 或安装器。

## 检查依据

按用户指定的 `D:/project/ui-ux-ai-skills`，采用与现有桌面工具界面相关的规则：

- `03-product-interfaces/interface-design/.claude/skills/interface-design/SKILL.md`：4/8px 基础间距、内边距一致性、现有设计复用、内容层级和实际截图检查。
- `04-ui-quality-review/ui-skills/skills/baseline-ui/SKILL.md`：间距、控件尺寸、焦点、浮层可达性，以及避免过渡布局属性。
- `04-ui-quality-review/ui-skills/skills/fixing-accessibility/SKILL.md`：原生按钮、可访问名称、展开状态、隐藏内容的键盘隔离、焦点恢复和模态操作隔离。
- `01-design-knowledge/ui-ux-pro-max-skill/.claude/skills/ui-ux-pro-max/SKILL.md` 与 `references/quick-reference.md`：固定导航避让、文字重排、键盘导航和焦点不被遮挡；本地查询 `desktop spacing navigation disclosure --domain ux -n 5`。

使用现有 HTML/CSS/JavaScript 和原生 dialog，不为这些规则迁移框架。间距值是本项目的设计约定，不将某一像素值称为所有桌面应用的强制标准。

## 发现与修复

| 问题 | 修复 |
| --- | --- |
| 顶栏、工作区、地图工具栏和底栏各自使用 20/28/36px、3%/5% 等不同边距 | 桌面公共布局集中到 `desktop/web/desktop-layout.css`；大窗口外边距 32px，1200px 及以下 24px。内容阅读面保持最大 1100px 居中 |
| 页面、表单、结果标题／页签／正文及侧栏的内边距不一致 | 采用 4px 基础间距；常用控件间距 8/12/16px，分区与面板间距 24/32/40/48px；结果各部分共用阅读内边距 |
| 切换页面后工作区沿用上一页滚动位置，页面标题的顶部留白可能被截去 | 页面切换重置工作区滚动位置；收起导航时保留当前阅读位置 |
| 顶部导航和底部播放器占位分别硬编码，改变状态后内容没有同步避让 | 工作区与顶栏、底栏保持 24px 间隔；根据顶栏实际高度更新顶部占位，收起后内容向上扩展。地图、问事操作和侧栏共用占位变量 |
| 原自动隐藏仅添加 `asleep`，后加载的 chrome 和 palette 样式把它覆盖成仍可见、可点击 | 增加明确的收起按钮和顶部「唤出导航」入口；整体隐藏顶栏，设置 `inert` 和 `aria-hidden`，同步 `aria-expanded` |
| 导航缺少可靠的手动收起／唤出和键盘路径 | 支持点击、Enter、Alt+N，以及鼠标移到窗口顶边中央唤出；恢复至当前页面导航焦点；保留固定显示选项 |
| 隐藏计时器不检查操作状态；设置里切换固定状态不会立即重算计时 | 未固定时在鼠标与焦点离开后 3.5 秒收起；指向、键盘操作、模态和专注期间不收起；设置变化立即同步 |
| 旧减少动效规则给所有元素设置过渡时长，意外创建了可见性和布局过渡；导航完成一帧隐藏后，唤出时立即设置焦点会失败 | 桌面减少动效状态显式取消 transition-property；顶栏可见性即时切换。专注模式同时隔离新导航入口 |
| 问事标题仍为位于同一角落的重置按钮预留右侧空间，实际重置按钮已在右上角，窄窗口出现单字换行 | 沉浸操作台标题取消多余右侧内边距并平衡换行；缩放视口的操作台高度与窗口同步 |

## 验证

- [布局与导航报告](validation/desktop-layout-2026-11-09/report.json)：10 组检查、101 次布局测量、11 张截图，无页面 JavaScript 错误。
- 覆盖六个目的地、十种模块表单、四种实际计算命盘及沉浸模式、塔罗沉浸操作台、生日编辑／筛选／侧栏、音乐面板和专注模式。
- 视口为 1000×700、1280×800、1440×940、1920×1080，另补查 800×640 的缩放宽度。检查横向溢出、边距、末尾内容滚动可达性、浮层按钮位置、播放器避让。
- 导航验证点击收起、点击／Enter／Alt+N／顶边鼠标唤出、焦点恢复、隐藏内容隔离、鼠标／焦点保护、自动收起、固定设置即时生效，以及模态／专注模式隔离。
- [既有桌面 UI 回归](validation/desktop-layout-2026-11-09/ui-regression/report.json)：7 组通过，包括四种真实命盘、页签键盘操作、表单错误、筛选空状态、模态焦点隔离／恢复、自定义选择框和跳转内容链接。
- Python 离线测试：134 项通过。JavaScript 语法检查通过。
- 人工查看了设置页、命盘结果、生日弹窗、导航收起态和沉浸塔罗的实际浏览器截图。

复现时应使用隔离数据目录：

```powershell
New-Item -ItemType Directory -Force .cache/desktop-spacing | Out-Null
.cache/desktop312/Scripts/python.exe run_desktop.py --serve --data-dir .cache/desktop-spacing/data --ready-file .cache/desktop-spacing/ready.json
# 在另一终端运行：
node scripts/check_desktop_layout.cjs .cache/desktop-spacing/ready.json
.cache/desktop312/Scripts/python.exe scripts/check_desktop.py
```

## 验证范围

浏览器检查访问当前源码的实际桌面 HTTP 后端，使用独立测试数据，不是静态页面模拟。Windows 原生 WebView 自检本轮仍返回 `Main window failed to start`；未将浏览器检查记为原生窗口通过。没有执行新安装包构建、安装／升级、macOS 实机或屏幕阅读器人工验收。Android 入口不加载新增的桌面布局文件，本轮不作为 Android 交付。
