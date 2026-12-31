# Todo List · 待办清单

为光匣开发的离线待办工具，支持新增、编辑、完成、删除、筛选和进度统计。移除任务可撤销，批量清理已完成任务前会确认。页面按浏览器语言显示中文或英文，并跟随系统浅色或深色模式。

## 安装与数据

在光匣「应用库 → 添加应用」上传 Release 的 `sunappbox-app.zip`。使用本地打包文件也可以安装。

任务保存在浏览器的 IndexedDB 数据库 `sunappbox-todo-list` 中。使用相同来源更新应用时保留原数据库。浏览器配置、访问地址或设备变化后，可通过右上角导入和导出迁移数据。导入有效备份后会询问是否替换当前清单。导出需要浏览器和宿主允许下载。

## 本地开发

在项目根目录运行 `python3 -m http.server 8040 --bind 127.0.0.1`，然后打开 http://127.0.0.1:8040/。运行环境只需浏览器，页面不发起外部网络请求。

```sh
node --test
python3 scripts/package.py --tag v1.0.0
```

打包产物为 `dist/sunappbox-app.zip` 和 `dist/sunappbox-app.zip.sha256`。

## 发布新版本

1. 保持 `sunappbox.todo-list` 和数据库名称稳定，更新 `app.json` 的 `version`，测试并提交。
2. 发布与 manifest 完全一致的稳定标签，例如 `git tag v1.0.0` 后 `git push origin v1.0.0`。
3. GitHub Actions 会运行测试、校验标签、打包站点并创建 Release，附件包括 ZIP 和 SHA-256 文件。使用新版本标签发布改动。已有 Release 时工作流会停止，保留原附件。

申请商店收录时，按光匣官方目录登记和校验规则准备发布物。[官方商店收录规范](https://github.com/SunAppBox/store#发布与申请收录)
