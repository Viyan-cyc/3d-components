# DXF 离线转换 · v1 契约草案

当前为测绘预览工具 0.7.0。下方 P3.1–3.4 为阶段记录，最新入口及退出规则见末节。没有实图准确率结论。类型见 [contracts.ts](../../src/cad/contracts.ts)，夹具见 [L01](../../tests/cad/fixtures/)。

## 支持矩阵与输入限制

| 输入 | P3.2 读取目标 | P3.3 重建条件 |
|---|---|---|
| 文本 AC1015，模型空间，ASCII 或严格 UTF-8 | 首个验证版本，先读 HEADER、TABLES、ENTITIES、BLOCKS | 单位明确且二维基准可靠 |
| LINE、二维 POLYLINE/LWPOLYLINE | 端点及图层，非零 bulge 单独记录 | 直墙、已标明的开口，曲段未处理必须提示 |
| ARC、TEXT、MTEXT、DIMENSION | 保留几何、文本及原始引用 | 仅作线索，文字尺寸冲突需确认 |
| INSERT、BLOCK | 实例路径、基点、嵌套、镜像与旋转 | 未解析变换阻断相关结构 |
| 二进制、其他版本或编码、布局、三维实体、外参 | 首轮范围外，外部文件不读取 | 不能静默丢弃关键结构 |

初始保护上限为输入 16 MiB、原始实体 100000、展开后 250000、嵌套 16 层、单行 64 KiB。等于上限可继续，超出报 LIMIT_EXCEEDED，拒绝循环引用。P3.2 验证边界及内存成本后再调整。无单位或比例冲突需确认。显式标定两点不得重合，实际距离必须有限且大于零。

## 选型

| 候选 | 覆盖与成本 | 决策 |
|---|---|---|
| [dxf-parser](https://github.com/gdsestimating/dxf-parser) | README 列出二维实体、块和图层。字符串整图读入，需要预检和内存测试 | P3.2 优先验证实体句柄、编码入口与层继承 |
| [dxf](https://github.com/bjnortier/dxf) | 提供展开块及折线输出。需核实展开是否保留来源，SVG 不覆盖所有文字和尺寸 | 作为块变换对照，不直接采用 SVG 作为标注 |
| 自研有限读取器 | 无额外运行依赖，实体及编码测试成本最高 | 外部依赖不满足要求时再评估 |

两候选仓库标示 MIT。尚未锁定、安装、复制或分发。版本、原始许可声明、传递依赖、离线体积、编码及重新分发条件均待实际选用前核验。当前外部解析依赖数为零。

## 固定数据

L01 的 XY 毫米按 XZ 米映射，北向为负 Z。六元组 [a,b,c,d,e,f] 表示 (ax+by+c, dx+ey+f)。墙段 offset 从墙起点至洞口近边。sources 的 measured 仅指原图端点，墙厚与高度来源见 assumptions。ID 根为 L01，实体句柄 A0 至 A3。重跑须保持 ID。原始字节以 LF 固定，输入和选项分别取 SHA-256。

预期结果按目录映射为 report.json、building.json、sources.json、overlay.svg。退出值由进程提供，0 ready 必须齐全，2 needs-confirmation、3 unsupported、4 failed 不得携带 building。负例是对同一请求模拟的返回状态，不表示 L01 自身损坏。工具未写出报告时消费者仍须停止。不得将未验证报告注入工程。

## 标注 v1

每份标注按图号关联输入摘要。逐层记录 elevation、基准原点、墙中线 wallsXZ、开洞前墙多边形 wallPolygonsXZ（不重复首点）、门窗 openingSpans（所属墙 ID、起止米数）、openingKinds、关键尺寸 dimensions（标签、长度米）和通道 passages（两个 XZ 点及最小净宽米）。墙、洞口数组顺序与各自 ID 顺序相同。空数组表示明确无此项，未知项用 null 和原因，不能记为命中。L01 只覆盖单层，以人工指定厚度形成矩形，不能用来验收墙厚识别。实图标注由独立人员测量，争议项由第二人或用户复核并保留版本。

## 验证

在组件仓执行 node node_modules/typescript/bin/tsc --noEmit --skipLibCheck --module esnext --target es2022 --moduleResolution bundler --strict src/cad/contracts.ts 和 node node_modules/eslint/bin/eslint.js src/cad/contracts.ts。两仓并列时，从 A 运行 node --test tests/generate-3d-scene/cad-contract.test.mjs。该测试使用本仓已构建的 CJS 与 A 正式归档比对。

## P3.2 · 本地诊断预览

已实现有限范围的自研读取器，使用 Node 24 直接运行 TypeScript，无新增解析依赖。上文“没有转换命令”为 P3.1 历史状态。优先保留原组码与实例来源，以便验证，不需要引入完整绘图与渲染库。未做候选库性能比较。暂不提供正式分发包。

在 B 根执行 `node tools/cad/cli.mjs convert tests/cad/fixtures/L01.dxf --out ./L01-review --options tests/cad/fixtures/options.json`。父目录必须存在，输出目录必须全新。正常预览也返回 2。3 为不支持或输入超限，4 为读取或参数失败。若输出目录不可写，仅提供错误退出。保留上次结果，修正时另选输出目录。

- readDxf(bytes, limits) 读取文本 AC1015。drawing.json 保留模型空间原实体的组码值、所在行与块定义，去除首尾空白和注释，不用于无损回写。非 UTF-8、二进制、外参或未知版本拒绝。单行按字节限制，另限 150 万组码。原始记录上限含表记录和顶点，展开上限含 INSERT。附加预算 100 万输出点、300 万次字段和顶点累计、1600 万引用和文本字符，选项 1 MiB。未知实体、曲线 bulge、多行多列块插入、非二维数据等写入问题列表，不保证覆盖任意 CAD 导出变体。
- normalizeDrawing(drawing, options) 按块基点、缩放、旋转、插入点逐层组合，0 层继承父层。sources.json 为预览用 Shape 数组，points 是展开后的 XZ 坐标，instances 为外到内的句柄链，未提供句柄时用行号。预览阶段尚无建筑 ID，不可当作 P3.3 建筑来源映射。方向保持原图向上为北。ARC 每段最多 2°，仅供预览。文字和尺寸仅展示锚点文字。未还原字体、线型及标注样式。
- report.json 的 model 变换仅对应模型空间原始 XY 与 XZ，不为每个块提供独立逆矩阵。metresPerUnit 是实际采用的倍率，null 表示保留原始单位并仅翻转纵轴。headerUnit 单列图头单位。levels 仅列出用户给定值。entities 统计展开后的可用、排除及未解析对象，忽略图层以淡色显示。overlay.svg 展示原图和包围范围，具体问题在报告中。
- 两点标定优先于指定单位，再次为图头。若倍率相对差超过 0.000001，未确认时禁止标为米。核实后 options.json 可显式增加 confirmScale 为 true，报告仍保留冲突警告。未给单位时可只给两点与实长。层映射、建筑语义和墙体生成不在本阶段。

## P3.3 · 自制样例重建

独立开发命令为 `node tools/cad/reconstruct.mjs <input.dxf> <options.json> <新目录>`。先按 P3.2 读取和归一，再调用 reconstruct(plan, options)。此命令要求本仓已构建的 architecture 入口。成功退出 0，写入 v1 建筑、报告、原图 SVG 和来源映射。结构不确定退出 2，结果不含建筑。文件读取或非法 JSON 可能直接报错，生产统一错误协议留待 P3.4。既有 convert 仍为纯诊断。

- options 传入稳定 id、wallWidth、levels、heightDefaults、layerMap。支持 wall 中线、edge 双边、door 或 window 洞口线、boundary 楼板轮廓和 annotation。stair、well 进入人工核对。多层按 frames 中各图层的 levelId 与归一化 XZ 米制 origin 平移，核对西南角。单层 fragment 仅用于明确指定的局部墙段。报告记录请求字节摘要，来源点按原图 XY 反算，几何不含编辑器属性。
- 首轮仅接受可辨识为 mm、cm、m、in、ft 的倍率。单层单类结构最多 1000 条不重复直线段。重线容差 1 mm，双边要求平行且端点投影对齐，间距 60–600 mm，交点吸附 10 mm。保留墙体原有直线，交点不拆分 ID。门窗必须完全位于同一段且不被相邻墙体阻塞。楼板为有连续外墙的轴对齐矩形，厚 0.18 m。楼层平移不推断竖向交通，不支持任意旋转配准、楼梯重建和混线语义推断。
- 评分命令 `node tools/cad/evaluate.mjs <building.json> <truth.json>`。只针对本阶段规范化单段直墙。按垂直扫描线计算开洞前投影并集和交并比，同层同向重叠墙段关联后合并跨度。门窗在同类同墙、中心差 ≤ 10 cm 的候选中求最大匹配并最小化总距离。缺门、堵门、关键墙缺失、错层和尺寸超限独立判失败。无样本的类别返回 null。输入示例与自测说明见 A 的 benchmarks/cad-architecture-p3/p33/README.md。

## P3.4 · 本地离线分发 0.4.0

在 B 根目录使用 Node 24，现有构建环境已含 esbuild 0.25.12 和 three 0.185.1。执行 `node tools/cad/package.mjs <全新输出路径.json.gz>`。使用独立路径，输出文件若同名会被覆盖。标准输出为归档 SHA-256。执行 `node --test tests/cad/package.test.mjs` 验证相同环境下重复打包和临时目录独立运行。

归档包含固定清单、Node ESM、项目许可说明和 Three.js 声明。打包时以本库 src/architecture/validate.ts 替代浏览器组件入口，构建工具不进入运行时。协议版本和建筑 schema 均为 1，适配正式组件 0.1.1。不修改现有组件包，不发布到 npm。分发同步命令在 A 的 Skill 根执行 `node scripts/sync-cad.mjs <归档路径> <独立核对的SHA256>`。只接收可信构建的工具。摘要用于完整性验证，不提供签名认证。

解包后的 cli.mjs 使用 preview 或 convert，参数均为 <input.dxf> --out <全新目录> [--options <文件>]。preview 保持诊断。convert 在参数与结构齐备时返回 0 并写 building.json、object-sources.json，sources.json 仍是展开线段。2、3、4 为待确认、不支持、失败。原始工具链保留本地记录，实际交付请仅使用主题的离线输出。

## P3.5.2 · 本机 Python 读取，Node 生成

从本仓库根目录执行。Node ≥24，首批环境为 Windows x64 CPython 3.12。用 python -m venv 在工程外新建虚拟环境，设置 SCENE3D_CAD_PYTHON 为该环境 Scripts/python.exe 的绝对路径。用此解释器执行 `-m pip install --only-binary=:all: --require-hashes -r tools/cad/python/locks/win32-x64-cp312.txt` 和 `-m pip check`。离线可追加 --no-index --find-links 加本地目录。依赖许可见 python/NOTICES.txt。普通组件包不需要 Python。

CLI 与 reconstruct.mjs 通过 read-model.mjs 预检、快照和启动独立 Python 进程。读取文本 AC1015、AC1032 模型空间，输出桥接模型 v1 与可达块。布局不进模型。变换和建筑语义仍由 TS 处理。原 readDxf 仅供旧夹具对照。使用句柄和实例链追踪，line=0 表示未知原始行号。图块属性只统计不建模。未知单位需要标定，非平面、曲段、退化实体和外参无法自动重建。预览不保证实体完整。适用范围以诊断为准。

运行 `node --test tests/cad/*.test.mjs`。执行 `node tools/cad/package.mjs <新归档路径>` 生成工具协议 2，附独立 Python 脚本、锁与声明，不含解释器和第三方 wheel。由 A 的 sync-cad.mjs 核对外部可信摘要再同步。建筑与报告协议仍为 v1。回退需配套恢复 0.4.0 工具目录与对应的 A 脚本。

### 0.7.0 · 受控展示配方

打包 CLI 增加 survey <input.dxf> --out <new-dir> --options <recipe.json>。使用 src/cad/recipe.mjs 校验来源摘要、米制比例、区域、楼层及字段，调用 tools/cad/survey.mjs 做平行墙边、窗线及门弧候选计算，沿用建筑数据自洽检查。只写 candidate.json 和 trace.json，状态为 needs-confirmation，退出 2。与正式 convert 保持隔离。未解实体和图纸假设均需复核。src/cad/grid-scale.mjs 仅用于有明确网格命名的实验图纸推断，不在 CLI 自动启用。

### 0.7.0 平面证据

- LINE 与 ELLIPSE 允许不超过 1e-7 原单位且不超过 1e-7 米的 Z 残差。椭圆按 WCS 长轴、轴比、法向和弧度区间采样，负法向反转短轴。曲线须满足圆拟合误差 5 mm，且只有一侧有径向门扇线，才输出 swing。angle 为 Three.js 局部 Y 旋转弧度。
- 展示配方新增 stairs 和 outline-polyline。后者只选 LWPOLYLINE。前者在平面中按平行、宽度和间距分组，至少四个不同来源，保留端点和引用。连续线、重线及平台边缘仍可能误判。输出仅供审阅，不能替代层间关系。原有墙线预算及 ready 条件保持。

### 可选 PDF 预处理

python/pdf_vectors.py 是生成端可选预处理，独立于 0.7.0 DXF 包。修改后同步 Skill scripts/lib/pdf_vectors.py 并复测。用锁定的 pypdf 6.10.0 wheel 与已有 ezdxf 读取指定页，输出米制 DXF 及来源映射。不得把线宽直接当图层语义。仅矢量描边，填充、剪裁蒙版及图像不还原。

### 无配方自动草案

src/cad/auto.mjs 使用归一化 sources 与 report。按图层族、空间连通分区和同类点平移匹配推断，不读取历史配方。运行 node tools/cad/pack-auto.mjs <Skill目录>/scripts/lib/auto-survey.mjs 更新独立生成端模块。其组件接口沿用 validateBuilding 和 surveyCandidate，Three.js 声明随现有 CAD 工具提供。测试见 tests/cad/auto.test.mjs。
