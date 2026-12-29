# Wireless / indoor-signal

公开入口 src/index.ts。依赖 Three peer，覆盖需浏览器 Canvas2D，传播可单独创建。仅一个楼层和一个信号源，楼层局部 XZ 米制。rooms 为简单多边形，walls 的 gaps 沿 a 到 b 按米计，zones 为有效圆形绕行范围，源必须在楼层内且在所有目标外。未声明的场景物体忽略。距离项为 max(0,1-d/range)^0.85，乘以每次穿越的 1-loss。接触同一点只计算一次。绕行不改信号。

    const field = new SignalField(data, {range: 8,loss: .51})
    const heat = new SignalCoverage({field, mode:'gradient'})
    const wave = new SignalPropagation({field})
    root.add(heat,wave)

可省略任一视觉对象及对应调用。宿主传入 invalidate 后负责触发 tick(dtSeconds)，按 needsFrame 调度。setViewport 传像素高度。bindWalls 只用于遮挡，配合宿主的半透明墙，换场景时用空数组解绑。共享场使用 setSource、setData 或 setOptions 原子更新。播放控制为 play、pause、replay。改参数后至少 tick(0) 一次。未提供墙体自动识别、设备模型或镜头。粒子缓冲上限 200 万。宿主销毁前分别 dispose 两个对象，再释放共享场。示例使用合成几何，参数面板不参与生产运行。

## 高度与传播

墙段与绕行区可独立指定局部米制 minY、maxY，边界计入，缺省方向不限。sample(x,z,y) 与覆盖 sampleHeight、波 height 默认均为 1 米。联动时为两层传同一高度，floorHeight 只控制地面贴图。水平切片忽略粒子视觉起伏，绕行只改变轨迹。演示墙高 1.6 米，设备在 0.6 至 1.2 米之间。
