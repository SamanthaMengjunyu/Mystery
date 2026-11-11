# Mystery 12.0：目录与交付说明

当前 Windows 版本为 **12.0**。交付根目录按用途分开：

| 目录 | 内容与用途 |
| --- | --- |
| `github/` | GitHub 仓库根目录：源码、必要离线资源、文档、测试、构建脚本、许可与 GitHub 模板 |
| `release/12.0/` | GitHub Release 附件：Windows 安装包、便携版、对应源码 ZIP、上游源码、许可 ZIP、验证与校验清单 |
| `.local/original-workspace/` | 本机归档：旧版本、开发环境、缓存、Android 资料、历史预览和工作记录；不属于上传内容 |

提交代码时进入 `github/`，将该目录内容作为仓库根目录。发行附件取自 `release/12.0/`。根目录的 `HANDOFF_MANIFEST.json` 与 `SHA256SUMS.txt` 记录交付文件的大小及哈希。

Windows 安装包和便携版使用同一版本，安装程序显示 12.0；Windows 数字文件版本补齐为 12.0.0.0。源码 ZIP 与 `github/` 逐文件一致。准备与导出脚本会核对当前安装包、程序、对应源码和上游源码的哈希，扫描已知凭据模式，并排除数据库、缓存、WebView 资料、构建输出和私钥文件。

安装默认使用当前用户目录，个人生日簿、星迹和偏好独立保存。项目代码与文档采用 AGPL-3.0-only，署名 SaSa (SamanthaMengjunyu)；第三方素材和依赖保留各自许可，见 `github/THIRD_PARTY_NOTICES.md`。

上传步骤见 `github/docs/GITHUB_PUBLISH.md`。macOS 源码构建说明见 `github/docs/MACOS_BUILD.md`，本次交付产物为 Windows x64。
