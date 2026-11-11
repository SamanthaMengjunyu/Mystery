<p align="center">
  <img src="docs/assets/mystery-cover-art.png" alt="Mystery — 星云、轨道与一束微光" width="100%">
</p>

<h1 align="center">Mystery · 星云之间</h1>

<p align="center">给好奇心，留一个小空间。</p>
<p align="center">命盘 · 抽牌 · 生日簿 · 音乐与专注</p>

<p align="center">
  <a href="#为什么做-mystery">项目缘起</a> ·
  <a href="#在里面做些什么">看看界面</a> ·
  <a href="#安装与运行">安装与运行</a> ·
  <a href="README.en.md">English</a> ·
  <a href="https://github.com/SamanthaMengjunyu">Made by SaSa</a>
</p>

---

Android 独立版本为 **1.0.0**，发布文件随交接包保留，见 [Android 发布说明](docs/ANDROID_RELEASE.md)。

Mystery 是我做的一款星云主题桌面应用。你可以在里面展开一张命盘，洗牌、切牌、翻开一页答案，也可以把朋友的生日留在一颗离线地球上，放一点音乐，安静地待一会儿。

它把传统排盘、问事和日常记录放进同一个可探索的三维空间。计算在本机完成，AI 解读按需开启。**当前功能版本为 12.0。** 最新界面调整见 [沉浸界面与逐级阅读](docs/IMMERSIVE_DESKTOP_2026-11-09.md)，此前改进见 [UI/UX 自检报告](docs/UI_UX_AUDIT_2026-10-26.md)。

## 为什么做 Mystery

先坦白：我有点儿神棍。命理、占卜这些东西，是我的一个爱好。

但不少软件在排盘、解读这些事情上都要收费，所以我就想，干脆自己做一个集成的小玩具，和朋友们一起玩。

本地就能排盘，也能顺手记下朋友的生日；抽个牌、翻翻答案之书，或者在专注做事的时候，把它当作一个播放歌曲的播放器。

Mystery 就是这样来的：把自己的爱好和这些日常小需要，装进同一片星云里。

## 在里面做些什么

### 在星云里，找到一个入口

拖动视角、展开星轨，沿着微光进入不同的功能。也可以直接使用顶部导航；动效与画质可以在设置中调整。

![Mystery 星云首页，通透银灰磨砂导航轻轻浮在星云上方](docs/assets/mystery-home-silver.jpg)

### 让一张命盘，变得可以慢慢读

四柱八字、西方占星、紫微斗数和印度占星各有自己的图形结构。点选星体、宫位或四柱，可以沿着提示逐步阅读；计算依据与原始数据也保留在结果里。

![西方占星的黄道轮、相位线和日月升，使用银灰阅读面板](docs/assets/mystery-natal-silver.jpg)

### 从洗牌开始，而不只看一个结果

塔罗与雷诺曼支持洗牌、切牌、选牌和翻牌；六爻可以逐次投掷铜钱；梅花易数逐步展开卦象；答案之书可以翻开实体书页。

![塔罗三维操作台，牌背沿烛光围成一圈](docs/assets/mystery-tarot-silver.jpg)

### 把相遇，留在世界上

在离线地球上保存朋友的出生地与现居地，给每个人选一种代表色，记下一点小事。生日提醒会参考朋友所在地的时区，在应用打开时提醒你。

![生日簿地球、朋友光点与通透磨砂地图工具栏](docs/assets/mystery-atlas-silver.jpg)

也可以选择本地音乐文件夹或音频直链，进入自转星云／地球的专注模式。资料和星迹保存在本机，方便之后回来看看。

<sub>以上为当前源码的实际界面截图，人物、生日和问题均为虚构演示数据。顶部封面为 AI 生成的品牌插画。</sub>

## 功能一览

| 想做的事 | 对应功能 |
| --- | --- |
| 展开命盘 | 四柱八字、西方占星、紫微斗数、印度占星 |
| 探索一个问题 | 六爻、梅花易数、塔罗、雷诺曼、答案之书 |
| 留住人与地点 | 多人生日簿、离线城市搜索、地图备注、跨时区生日提醒 |
| 留一点声音 | 本地音乐、音频直链、星云／地球沉浸专注 |
| 回来看一看 | 本地星迹、记录导入导出、支持的问事结果回放 |
| 按需深入 | 可选 AI 解读与追问、独立真太阳时工具、Python 算法 API |

## 安装与运行

### Windows

使用发行文件 `Mystery-12.0-setup.exe` 安装。安装包已内置 Python、Node.js 和离线资源，无需另外安装开发环境。

需要 Windows 10/11 x64、[Microsoft Edge WebView2 Runtime](https://developer.microsoft.com/microsoft-edge/webview2/) 和支持 WebGL 2 的显卡驱动。操作说明见 [DESKTOP.md](DESKTOP.md)。

### macOS

已提供源码适配与构建脚本，**Mac 安装包仍需在 Mac 上构建和验收**。打包步骤、架构选择及签名公证见 [macOS 构建说明](docs/MACOS_BUILD.md)。

### 从源码运行

需要 Python 3.10+ 和 Node.js 18+。Windows 已验证 Python 3.12；Node 仅用于本地紫微引擎，运行时不需要 npm 安装。

```sh
python -m venv .venv
```

Windows PowerShell：

```powershell
.venv/Scripts/python -m pip install -r requirements-desktop.txt
.venv/Scripts/python run_desktop.py
```

macOS 终端：

```sh
.venv/bin/python -m pip install -r requirements-macos.txt
.venv/bin/python run_desktop.py
```

只调用算法可使用 `python -m pip install .`，详见 [算法 API 与示例](docs/ALGORITHMS.md)。

## 关于本地数据和 AI

排盘、抽牌、离线地图和生日簿可在本机使用，无需注册账号。生日、星迹、偏好和音乐目录保存在本机，API Key 不写入应用偏好。

如果主动开启 AI 解读，相应问题、命盘和对话数据会发送给你配置的服务。系统定位需要授权，网络音频会连接所填地址。具体位置和用途见 [隐私说明](docs/PRIVACY.md)。

## 给想看看实现的人

界面使用 Three.js，桌面宿主使用 pywebview，计算与数据层使用 Python 和 SQLite。核心算法可以脱离桌面程序单独调用。

| 入口 | 内容 |
| --- | --- |
| [算法文档](docs/ALGORITHMS.md) | API、规则、输入输出与示例 |
| [桌面使用说明](DESKTOP.md) | 交互、设置、数据和快捷键 |
| [发布与构建](docs/RELEASING.md) | Windows 构建、Mac 交接及源码对应 |
| [验证记录](docs/VALIDATION_0.11.2.md) | 134 项 Python 离线测试、逐掷随机与交互洗牌验证范围 |
| [贡献说明](CONTRIBUTING.md) | 复现问题、修复与资源来源要求 |

运行 Python 验证：`python scripts/check_desktop.py`。前端的对应检查位于 `scripts/check_*.mjs`。

项目自有代码和文档采用 [AGPL-3.0-only](LICENSE)，版权署名为 SaSa (SamanthaMengjunyu)。第三方代码、运行时和素材保留各自许可与署名，见 [第三方声明](THIRD_PARTY_NOTICES.md) 与 [COPYRIGHT](COPYRIGHT)。

在 Mac 上接收交接包后，按 [GitHub 发布指南](docs/GITHUB_PUBLISH.md) 推送源码并上传 Release 附件。

## 关于作者

Hi，我是 **SaSa**，做 AI 产品，也做些带着好奇心的小实验。Mystery 是其中一个。

如果你对它感兴趣，欢迎留下使用反馈、分享给朋友，或给项目点一颗 Star。若在界面、交互或算法上遇到问题，也欢迎带着可公开的最小示例来讨论。

[GitHub](https://github.com/SamanthaMengjunyu) · [我的互动桌面](https://samanthamengjunyu.github.io/Samantha-creative.github.io/)

<p align="center"><sub>留一点微光，陪伴此刻。</sub></p>
