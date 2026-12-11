# 构建产物传输

公开构建仓库仅保存传输公钥。应用包、Web Bundle、原生运行档案与回归日志在上传前以随机AES-256-GCM密钥流式加密，再用RSA-OAEP-SHA256封装该密钥；每份产物使用独立随机数。公开截图仅来自隔离假数据，不包含用户笔记。

本工具只处理已编译产物，不读取或修改应用配置，不是打包注入机制，也不参与应用存储。Apple证书、描述文件及其口令仍只在本机签名时使用，不进入本仓库或CI。

```sh
node --test artifact-transport/seal.test.mjs
node artifact-transport/seal.mjs seal 输入.tar 输出.tar.sealed
node artifact-transport/seal.mjs open 输入.tar.sealed 输出.tar
```

解密默认读取本机`~/.local/share/my-notes/ci-artifacts/transport-private.pem`。在线原生测试仅在专用解密步骤读取`ARTIFACT_TRANSPORT_PRIVATE_KEY` Secret，并通过进程环境交给工具；不将其写入源码、命令参数、应用或日志。未认证的明文只存在于权限受限的临时文件，认证成功才原子发布，已有输出拒绝覆盖，失败清理本次临时文件。

该传输密钥不属于Apple签名材料或设备授权生产密钥。它保护公开CI的下载产物，不替代仓库权限、宿主笔记授权或应用安装包内配置的访问边界。
