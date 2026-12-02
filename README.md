# 笔记 iPhone 构建

此仓库仅提供 GitHub Actions 构建定义，通过专用只读部署密钥拉取私有源码仓库的完整 SHA。macOS runner 编译 Expo / React Native 真机 arm64 未签名 IPA；Ubuntu runner 编译Android arm64 APK。统一使用pnpm冻结安装，artifact保留7天。

证书、描述文件和口令仅用于本机下载后的签名，不上传 CI。此仓库不保存私有源码或二进制安装包。
