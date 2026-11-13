# 贡献指南（CONTRIBUTING）

> 本仓库是内网团队私有资产（`@a3d/a3d-components`，`license: UNLICENSED` 语义）。
> 对外分发只走编译产物（dist + d.ts），**源码不出本仓库**。

## 新增 / 修改组件的作者协议

新组件合入前必须满足四条，缺一会被同步脚本门禁拦下：

### 1. 类头部 TSDoc：summary + @example

```ts
/**
 * 组件名 —— 一句话定位。
 *
 * （可选）设计要点 / 与原生 three.js 的差异 / 坐标系约定等。
 *
 * @example
 * ```ts
 * import { MyComponent } from '@a3d/a3d-components/core';
 * // 最小可运行用法：构造 → scene.add → 每帧 update（如需要）
 * ```
 */
export class MyComponent extends THREE.Group { … }
```

要求：

- `@example` 必须是**最小可运行**代码：import 语句 + 构造 + 挂场景 + （如需要）每帧调用
- 示例里的 options 用真实字段名与真实默认值

### 2. Options 接口：每字段 TSDoc + @default

```ts
export interface MyComponentOptions extends ComponentOptions {
  /** 一句话说清字段做什么、单位/坐标系约定。 @default 0.5 */
  speed?: number;
}
```

要求：

- 每个字段都要有 TSDoc（哪怕一句话）
- 有默认值的字段必须写 `@default <值>`；省略语义（undefined 时引擎行为）写在描述里
- 枚举/联合类型在描述里列出可选值
- **`@default` 只写单行值**（如 `@default 0.5`，不要写多行 code block）——它会被
  sync 脚本注入 markdown 表格单元格，多行/带围栏会被压缩成首行丢信息；需要解释默认值
  由来时写进字段描述正文

### 3. Barrel 导出

- 组件类 export 到所属域的 `index.ts`（如 `src/core/index.ts`）
- Options 接口同处导出（消费方类型提示依赖它）
- `src/index.ts` 汇总出口保持同步

### 4. 同步组件资产到 skill

组件改完（含文档注释），在**本仓库根目录**执行：

```bash
node <generate-3d-scene skill 路径>/scripts/sync-components.mjs --src .
# 例：node D:\cyc\project\octo\gts\test\ep-coder\skills\generate-3d-scene\scripts\sync-components.mjs --src .
```

脚本自动做四步：`npm run build` → `npm pack` 出 tgz → tgz 拷入 skill `vendor/` →
typedoc 从源码 TSDoc 生成两级 md（`component-catalog.md` + `component-docs/<Name>.md`）。

**门禁**：导出面组件缺类文档或 `@example` 时脚本非零退出并列出清单——补齐注释重跑即可。
vendored 三方组件不补文档，加入脚本头部 `VENDORED` 豁免名单。

## 版本与发布

- 当前（验证期）：版本停留在 `0.1.0`，skill 以 tarball（`file:` 依赖）分发产物，
  每次组件变更重跑 sync 脚本刷新 skill 内 tgz。
- 未来（npm 私仓）：`npm publish` 到内网 registry；产物工程改版本号依赖。
  发布前移除 `private: true`，确认 `files` 白名单只含 `dist`（已排除 `*.map`）与
  `docs/components.json`。
- 组件有行为级变更时手动递增 version（ semver：breaking 升 minor——0.x 阶段
  minor 即 major）。

## 禁止事项

- 不把源码 src/ 加入任何对外产物（tgz 由 `files` 白名单保证只含 dist）
- 不手改 skill 内生成的 md 文档（`sync-components.mjs` 会覆盖）
- 不绕过 TSDoc 门禁强行合入无文档组件
