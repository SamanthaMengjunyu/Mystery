# 上传 Mystery 12.0 到 GitHub

交付目录中，`github/` 是仓库根目录，`release/windows/12.0/` 是发行附件。整理过程只准备本地文件。

## 上传代码

在 `github/` 中初始化或接入 Git 仓库，确认 Git 身份已配置，检查暂存文件后提交：

```sh
cd github
git init -b main
git status --short
git add .
git diff --cached --stat
git commit -m "Release Mystery 12.0"
```

使用自己的 GitHub 账号创建或选择远程仓库，将当前目录推送到远程。若目标仓库已有提交，先克隆已有仓库，再复制 `github/` 内容并提交，保留已有历史。

仓库保留根目录的 LICENSE、COPYRIGHT、第三方声明、离线素材、依赖和构建脚本。`.env.example` 仅含占位示例。个人配置、Key、数据库、开发环境以及发行二进制均不属于代码上传内容。

## 发布附件

在 GitHub 为相应提交创建标签 `v12.0` 和 Release 草稿，使用 `docs/RELEASE_NOTES_12.0.md` 作为发布说明，上传 `release/windows/12.0/` 的文件：

- `Mystery-12.0-setup.exe`：Windows 安装包。
- `Mystery-12.0.exe`：Windows 便携版。
- `Mystery-12.0-source.zip`：与本次程序对应的源码。
- `pyswisseph-2.10.3.2.tar.gz` 与 `source-manifest.json`：对应上游源码及来源校验。
- `Mystery-12.0-windows-licenses.zip`：第三方许可。
- 使用说明、构建清单、Windows 验证报告和 SHA256SUMS.txt。

核对版本、附件和校验文件后再发布。此交付没有创建远程仓库、推送代码或发布 Release。

## Mac 构建后的最终交付

依照 [MACOS_BUILD.md](MACOS_BUILD.md) 构建并验收后，用 `scripts/package_submission.py --final` 生成最终 ZIP。解压后，`github/` 的内容用于代码提交；`release/macos/12.0/<架构>/` 的 DMG、对应源码、许可与记录用于 Mac 发行附件。Mac 公证附票完成后再归档，避免使用旧哈希。

Android 仍使用独立版本 1.0.0，原始附件在 `release/android/1.0.0/`；发布时单独标明 Android 版本，避免误标为桌面 12.0。最终交接清单记录实际包含的 Mac 架构和签名、公证状态，不会自动执行上传。

参考：[GitHub：导入本地仓库](https://docs.github.com/en/migrations/importing-source-code/using-the-command-line-to-import-source-code/adding-locally-hosted-code-to-github)、[创建 Release](https://docs.github.com/en/repositories/releasing-projects-on-github/managing-releases-in-a-repository)。
