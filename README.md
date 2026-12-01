100% ai 生成
# Canvas Extras

Obsidian 桌面版 Canvas 增强插件。选中一个节点后按 Alt + 方向键，即可在对应方向创建并连接文本卡片。向左创建父节点，其余方向创建子节点。重复创建会顺时针避让同一直接关系下的节点。按住 Ctrl 和鼠标中键上下拖动可以缩放画布。

在插件设置里可调整节点间距、缩放速度、自动调节文本卡片大小、最大外宽和编辑区滚动条占位。自动调高会计算正文、边框与上下留白。最大宽度包含滚动条占位。

## 本地开发

首次安装依赖运行 `npm ci`。运行 `npm run dev` 可监听源码改动。运行 `npm run build` 做 TypeScript 类型检查并在项目根目录生成 Obsidian 加载的 `main.js`。运行 `npm run lint` 检查源码。构建后在 Test 库的第三方插件设置中重新加载 Canvas Extras。

| 文件 | 职责 |
| --- | --- |
| src/main.ts | 插件生命周期、命令、键盘与窗口事件 |
| src/canvas.ts | Canvas 运行时接口 |
| src/nodes.ts | 节点创建、连线与避让 |
| src/zoom.ts | 中键拖动缩放 |
| src/resize.ts、src/neighbors.ts | 卡片尺寸、编辑器样式和相邻节点移动 |
| src/settings.ts | 配置读取、验证与设置页 |

自动调节功能沿用 Canvas Help 1.3.10 的行为。自动调整卡片尺寸参考了 [Quorafind 的 Node Auto Resize](https://github.com/quorafind/Obsidian-Node-Auto-Resize)。
