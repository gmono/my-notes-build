# 笔记手机与Web构建

此仓库仅提供GitHub Actions构建定义，通过专用只读部署密钥拉取私有源码仓库的完整SHA。macOS runner编译Expo / React Native真机arm64未签名IPA；Ubuntu runner编译Android arm64 APK，并提供独立Web生产导出。统一使用pnpm冻结安装，先验证类型与核心测试，artifact保留7天。

Web产物包含pnpm资源路径中的隐藏目录，随附文件长度与SHA-256清单；浏览器回归在本机可见Chromium上通过CDP和C# xUnit执行。

证书、描述文件和口令仅用于本机下载后的签名，不上传CI。此仓库不保存私有源码或二进制安装包。一次性锁文件转换流程已经移除。
