# Android 独立发布文件

Android 当前独立版本为 **1.0.0**，与桌面 12.0 分别管理。交接包中保留在 `release/android/1.0.0/`，包含 APK、发布 ZIP、发布说明、许可、签名摘要及 SHA-256 清单。

本仓库是桌面端源码仓库，不包含 Android 原生构建工程或签名密钥；Android 工程原件仍保留在所有者的本机归档中。使用 `Mystery-Android-1.0.0.apk` 安装，详细状态以附件中的 `release-manifest.json` 为准，其中 `device_tested` 为 false。

Mac 交接和最终归档工具会原样保留这些 Android 附件，不会将 Android 版本改成桌面版本或重新签名。
