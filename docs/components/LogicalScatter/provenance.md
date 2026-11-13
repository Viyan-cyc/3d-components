# LogicalScatter 接入说明

原设计来源map-scatter；重新实现与验收来源：ep-coder/docs/create-3d-component/component-authoring-work/designer-deliveries/map-scatter。本入口提升的是已验收独立候选，不是把MapScatterLayer包装成从零创作。

cluster/data/pin/scatter算法保留，schema内联原preset/controls以支持发布构建；类型化门面增加释放后更新拒绝、合法zoom检查。业务默认data+空数组；演示必须显式mode=demo。来源候选不修改，不复制其交付工具或持久化代码。来源SHA见N8 scatter-provenance.json。

这是逻辑坐标Canvas，不是地图覆盖层：x/y与zoom均0–1。clusterDistance用于逻辑网格计算，不是米或屏幕邻接距离。半径/描边/字体/图钉宽度为CSS像素，DPR不改变其视觉尺寸。保持源主题、缩放分段、选择/键盘、减少动画语义。

宿主负责序列化snapshot、历史与保存；本类没有自动接入Bridge或SaveService。本批仅库入口验证，不能推导N8地图/热力、生成器或发布已经完成。demo.html（实际入口index.html）使用显式seeded demo，不代表业务数据。
