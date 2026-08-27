# figma-overlay-check

[English](./README.md) | 中文

## 简介

支持两种目标输入方式：用户可以发送网页模块截图，也可以在 Cursor、Codex、浏览器工具或其他 AI 环境中直接选中已渲染的 DOM 节点。AI 随后从 Figma 中匹配对应的 Frame、Component、Instance 或 Section，只对该目标进行叠图。

DOM 选中模式直接使用所选元素，不要求截图。截图模式中，截图不必裁得完全准确：多带的一小部分邻接内容会被排除，少截的一小部分会依据完整 DOM 模块和完整 Figma 节点恢复。截图只用于定位，不会被拉伸后冒充设计稿，也不会进入产品代码。

## 工作流程

1. 解析当前选中的 DOM 节点、selector、浏览器 locator 或截图输入。
2. DOM 模式保留所选渲染元素作为目标；截图模式根据视觉特征定位最小完整语义模块。
3. 仅在截图模式中处理边界：多截时排除邻接内容，少截时恢复完整 DOM 模块。
4. 根据文字、层级、子节点、图像和尺寸等证据在 Figma 中匹配完整模块节点，并导出该节点。
5. 按 Figma 逻辑尺寸渲染模块图，并将左上角与网页模块左上角严格对齐。
6. 完成一次自动 UI 修正并重新验证。
7. 保留叠图供用户复核；确认后点击 `Delete Overlay`，安全移除叠图引用与临时目录，保留所有 UI 修复。

如果当前工具没有把 DOM 选中状态暴露给 AI，AI 会要求用户提供稳定 selector 或截图。源码中选中的组件如果存在多个渲染实例，会先结合路由和浏览器实例定位；仍有歧义时再请用户选择，不会静默猜测。

## 生成文件

```text
<项目根目录>/
├── .gitignore                              # 包含 .figma-overlay-check/
├── .figma-overlay-check/
│   ├── .figma-overlay-state.json           # 清理状态与模块匹配证据
│   ├── __figma_overlay__.ts                # 唯一叠图源码文件
│   ├── user-module.png                     # 用户原始截图（可获得本地路径时）
│   ├── normalized-target.png               # 边界纠正后的完整网页模块
│   ├── design.png                          # Figma 精确模块节点导出图
│   └── ...                                 # 页面截图、差异图和诊断裁图
└── <浏览器页面入口>                         # 一段带标记的副作用 import
```

## 环境要求

- 可以在本地运行的网页项目。
- [Figma MCP](https://developers.figma.com/docs/figma-mcp-server/)，用于读取节点和导出模块图片。
- 浏览器自动化能力，用于页面状态控制、截图和 DOM 测量。
- Node.js，用于内置注入、图片处理和安全清理脚本。

## 使用示例

- “我发的是价格模块截图，帮我在页面里定位，并和 Figma 对应组件叠图。”
- “直接使用我在 Cursor/Codex 中选中的 DOM 节点，与对应 Figma 组件叠图。”
- “对当前浏览器中检查的元素进行 Figma 叠图，不需要截图。”
- “截图多带了下一段的一点内容，请自动去掉，只对目标模块叠图。”
- “截图少了卡片组底部，请补齐完整模块后再和 Figma 对比。”

## 核心约束

- 每次只比较一个已渲染目标。
- 支持截图定位，以及 Cursor、Codex、浏览器工具和其他 AI 环境提供的 DOM 选中节点。
- 已选 DOM 元素是权威边界，并会转换为刷新后仍可定位的 selector 和结构指纹。
- 最终边界由完整 DOM 元素和完整 Figma 节点定义，而不是用户截图边缘。
- 多截与少截只依据真实结构纠正，不使用生成式补图猜测。
- 叠图尺寸严格使用 Figma 逻辑尺寸，网页实现的尺寸偏差会被保留并暴露。
- 普通 UI 必须继续使用真实组件、HTML 和 CSS，禁止用截图扁平替代。
- 所有对比文件都隔离在 `.figma-overlay-check/` 中。
- 控制面板保留 `Hide Image`、`Opacity Overlay`、`Show Image`、几何指标、拖动、收起和二次确认清理。
- AI 自动完成一轮修正后交还用户，不计算像素差异百分比。

## 安装

```bash
npx skills add dengshangli/dsl-skills --global --agent universal --skill figma-overlay-check
```

完整的模块匹配、边界恢复、叠图、验证和清理约定请查看 [SKILL.md](./SKILL.md)。

## 许可证

此 Skill 采用仓库根目录中的 [MIT License](../LICENSE)。
