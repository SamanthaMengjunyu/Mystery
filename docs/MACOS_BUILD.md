# Mystery 12.0 macOS 构建与交接

交接包的 `github/` 是工程根目录；同级 `release/windows/12.0/` 和 `release/android/1.0.0/` 保留现有发布文件。Windows 安装包不能转换成 Mac 应用，需在 Mac 从此源码构建 `.app` 和 `.dmg`。

本次已在 Apple Silicon macOS 27.0.1 使用 Python 3.12.16 与 Node v24.14.1 完成 arm64 构建、ad-hoc 开发签名、157 项源码测试、9 组前端逻辑检查、14 项冻结功能自检和原生 WebView／WebGL 初始化检查。未做 Developer ID 公证、Intel 架构及干净 Mac 验收；完整交互验收状态以附件清单为准。Android 独立版本仍为 1.0.0。

Mac 原生检查使用 WKWebView 直接执行并序列化状态，避免 `eval` 被现有内容安全策略拦截；无需放宽 CSP。导航右侧的固定开关显示“固定／已固定”，提供点击提示，并与设置页的“固定显示浮动导航”双向同步。

## 准备环境

使用 Python 3.12、同架构的 Node.js，以及 Xcode Command Line Tools。Apple Silicon 对应 `arm64`，Intel 对应 `x86_64`。分别构建两种架构，不要把两个可执行文件拼成 universal2；最低系统版本以构建与实机测试结果为准。[PyInstaller 架构说明](https://pyinstaller.org/en/stable/feature-notes.html#macos-multi-arch-support)

终端进入解压后的 `Mystery-12.0-Mac-Handoff/`：

```sh
shasum -a 256 -c SHA256SUMS.txt
cd github
xcode-select --install  # 已安装时跳过这一行
python3.12 -m venv .venv
.venv/bin/python -m pip install --upgrade pip
.venv/bin/python -m pip install -r requirements-macos.txt
.venv/bin/python scripts/check_desktop.py
.venv/bin/python run_desktop.py
```

关闭应用后继续构建。依赖安装需要联网；不要使用 Windows 的 `requirements-desktop-lock.txt`，macOS 的 PyObjC 等依赖由 pip 按平台解析。[pywebview 安装说明](https://pywebview.flowrl.com/guide/installation.html)

资源、地理索引和本地紫微引擎已经随源码提供，无需 npm 安装、重新生图或生成资源。若 pyswisseph 没有对应 wheel，pip 需要本机编译工具。

## 构建应用和 DMG

准备实际使用的 Node 发行包 `LICENSE`、Python 发行版许可证文件及自己的稳定 Bundle ID。下面两处许可证路径和 Bundle ID 是占位值，必须替换；不要把 Windows Python/Node 二进制带到 Mac 使用。

```sh
.venv/bin/python scripts/build_macos.py \
  --node "$(command -v node)" \
  --node-license /absolute/path/to/node/LICENSE \
  --python-license /absolute/path/to/python/LICENSE \
  --bundle-id com.YOURDOMAIN.mystery \
  --swiss-source ../release/windows/12.0/pyswisseph-2.10.3.2.tar.gz
```

脚本会核对 Node 架构、上游源码哈希，收集离线资源、许可与对应源码，生成图标、运行 PyInstaller、检查签名并执行冻结算法自检。省略 `--identity` 使用 ad-hoc 开发签名；如已有 Developer ID Application 证书，增加 `--identity "Developer ID Application: YOUR NAME (TEAMID)"`。

产物位于 `output/macos/arm64/` 或 `output/macos/x86_64/`，包含 `Mystery.app`、`Mystery-12.0-macos-<架构>.dmg`、构建清单、依赖记录、`sources/` 和许可 ZIP。构建不等于已完成 macOS 验收。

## 原生验收

以下命令在 `github/` 执行。`ARCH` 使用当前 Python 的架构，避免 Rosetta 终端与硬件架构混淆。

```sh
ARCH="$(.venv/bin/python -c 'import platform; print(platform.machine())')"
mkdir -p "$PWD/.cache/mac-ui/$ARCH"
"$PWD/output/macos/$ARCH/Mystery.app/Contents/MacOS/Mystery" \
  --ui-test "$PWD/output/macos/$ARCH/ui-report.json" \
  --data-dir "$PWD/.cache/mac-ui/$ARCH"
.venv/bin/python -c 'import json, pathlib, platform; p=pathlib.Path("output/macos")/platform.machine()/"ui-report.json"; r=json.loads(p.read_text()); print(r); assert r.get("ok") is True'
```

然后从 DMG 拖入 Applications，以 Finder 启动并检查：

- 首页星云、导航收起与召唤、缩放、拖动、WebGL 和减少动态效果设置。
- 四类命盘、问事、抽牌、翻书、AI 提示词导出及复制。
- 生日簿、星迹、导入导出，重启后记录保留；个人资料只留在本机。
- 文件夹选择、本地音乐、系统定位同意与拒绝，以及空格和中文路径。
- 在未安装 Python/Node 的干净 Mac 启动，确认使用内嵌资源。

自动 UI 报告只证明原生窗口初始化成功，不能代替以上交互检查。数据目录为 `~/Library/Application Support/Mystery`。

## 公证（需要对外分发时）

使用已配置的 Developer ID 签名和自己的 Keychain profile。证书、密码和密钥不要放进交接目录。

```sh
xcrun notarytool submit "output/macos/$ARCH/Mystery-12.0-macos-$ARCH.dmg" \
  --keychain-profile YOUR_PROFILE --wait
xcrun stapler staple "output/macos/$ARCH/Mystery-12.0-macos-$ARCH.dmg"
xcrun stapler validate "output/macos/$ARCH/Mystery-12.0-macos-$ARCH.dmg"
```

仅在实际通过后，依据验收记录更新 `build-manifest.json` 的 `notarized`、`ui_verified`，并保留真实测试结果；脚本默认二者为 false。最终归档会重新计算 DMG 哈希，兼容公证附票后的文件变化。这是站外分发流程，非 Mac App Store 提交。[Apple 公证说明](https://developer.apple.com/documentation/security/notarizing-macos-software-before-distribution)

## 生成最终可提交 ZIP

完成构建和验收后，在 `github/` 执行：

```sh
.venv/bin/python -B scripts/package_submission.py --final
```

脚本自动查找 `output/macos/arm64/` 和 `output/macos/x86_64/`，要求每个已有架构的冻结算法自检、`ui-report.json` 均通过，并核对 Mac 对应源码与当前仓库一致。只有一台架构的 Mac 时可以先交付单架构，不会声称支持另一架构。

需要从另一台 Mac 合并架构时，复制那台机器的整个架构产物目录到本机 `output/macos/` 后执行同一命令。也可重复传入 `--macos-dir /absolute/path/to/arm64 --macos-dir /absolute/path/to/x86_64`。两台 Mac 必须使用同一份交接源码。

最终在交接根目录生成 `Mystery-12.0-Final-Submission.zip` 和 `.zip.sha256`，目录为：

```text
github/                              待提交仓库代码
release/windows/12.0/                原始 Windows 发布文件
release/android/1.0.0/               原始 Android 发布文件
release/macos/12.0/arm64/            已验证的 Mac arm64 附件（如有）
release/macos/12.0/x86_64/           已验证的 Mac Intel 附件（如有）
DELIVERY_MANIFEST.json               平台、验收状态和逐文件哈希
SHA256SUMS.txt                       解压后的完整性校验
```

不会打包 `.local/`、虚拟环境、缓存、个人数据库或签名资料，也不会上传或发布。现有文件不会被覆盖；需要再次归档时用 `--output /absolute/path/to/new-name.zip`。Windows 对应源码 ZIP 保留原样；当前仓库相对它的交接文档与工具变更列于 `DELIVERY_MANIFEST.json`，应用功能源码不因此改变。
