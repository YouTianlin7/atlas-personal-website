# You · 个人档案馆

个人网站设有档案、时间之环和思想手稿三个平级空间。默认进入三维档案大厅。知识库保留七个学科档案和原有三维检索台，个人档案沿用现有封面、九页环和纸质阅读。时间之环以日轮、月弧和岁轨浏览连续日期，思想手稿按四个方向收录研究笔记与站内作品。

## 本地运行

需要 Node.js 22.12 或更新版本。推荐使用支持 WebGL 2 的浏览器。

```sh
npm ci
npm run dev
```

打开终端打印的地址。构建用 `npm run build`，输出到 `dist/`。可用 `npm run preview` 核对构建结果。

- 左右方向键或 1–3 选择档案分区，上下方向键和滚轮翻阅。也可以拖动阵列或点击实体档案。
- 点另一只实体档案盒以选中它，再点一次即可打开。也可以按 Enter 或点击「展开档案」。Esc 返回大厅。在正文旁可开启 360° 查看器，旋转、缩放、平移、拆解和重组档案盒。
- 按 / 或点击「检索」可以按名称、关键词和档案编号检索。浏览器不支持 WebGL 时会转入文本索引，也可以使用 `/?text=1`。
- 首次访问默认英文。右上角的地球图标可以切换语言，保存语言偏好并保留当前档案。用 `/?lang=en` 或 `/?lang=zh` 可以直接进入某个版本。
- 右下角显示下一个空间的名称和箭头。点击或聚焦后按 Enter、空格，依次从档案大厅前往时间之环、思想手稿，再回到大厅。手稿目录和正文都可以直接回到大厅。开启系统减少动效设置会跳过首次开场。详见[空间切换](docs/PARALLEL-SPACES.md#下一站)。
- 按 **Y** 从头重播开场并回到档案大厅，也可以点击档案的「设置 → 重播开场 (Y)」。启用减少动效时直接回到大厅并显示提示。
- 本地开发的 `/reference/review.html` 支持参考图、A/B 对照、逐帧对照、慢速播放、机位固定及材质微调。

进入知识库后，沿「数学 → 线性代数 → 正交性与投影 → 正交投影」浏览完整演示。顶部路径和 Esc 按目录返回，正文可换阅同目录笔记。关联索引提供前置、应用与相关笔记，「返回来源笔记」恢复来源及阅读位置。已有课程链接继续打开相应目录或笔记。

- `/research?lang=zh` 打开思想手稿。点击篇名展开正文，左上角或 Esc 收回目录。`/research/studentbench?lang=zh` 可直达阈值决策。见 [手稿内容和转场](docs/MANUSCRIPTS.md)。
- `/research?gallery=1&lang=zh` 打开原项目展厅，`/research/phase-field?view=demo&lang=zh` 直接打开作品演示入口。
- `/memory?lang=zh` 打开时间之环。顺时针拖动前进，逆时针后退。按 Tab 选择日轮、月弧或岁轨，再用左右方向键调整日期。时间模型和过场见 [时间之环实现记录](docs/TIME-RING.md)。

- `/?scene=knowledge&path=mathematics/linear-algebra` 直接打开线性代数检索台。
- `/?file=AT-023` 直接阅读「正交」。加上 `text=1` 可以使用纯文本导航。
- `/?course=linear-algebra-demo` 打开课程演示；`/?file=AT-025&entry=entry-at-050` 从课程入口读取同一篇投影正文。
- 添加新集合或中英文正文见 [知识库内容格式](content/README.md)。

## 工程与验收

在 Profile 选中 AT-001 后点「调取个人档案」，可以查看封面并打开九份纸质文件。环形浏览支持拖动、滚轮、方向键和 1–9。进入阅读后可以直接翻阅前后文件，按 Esc 逐层返回。个人资料模板在 `src/dossier-data.ts`。

- `/?dossier=overview` 查看总览，`/?dossier=orbit` 查看环形档案，`/?dossier=research-interests` 直接阅读研究兴趣。也支持 `/profile`、`/profile/orbit` 和 `/profile/<slug>`。
- 本地开发的 `/reference/dossier-review.html` 可转动环形展架、慢放开盒或合盒、检查手机构图及导出真实渲染关键帧。

| 位置 | 用途 |
| --- | --- |
| `content/archives.json` | 既有档案记录与旧入口数据 |
| `src/atlas-shell.ts`、`src/atlas.css` | 大厅界面、导航与响应式布局 |
| `src/scene-manager.ts`、`src/spatial-renderer.ts`、`src/input-manager.ts` | 场景注册、共享画布与环境光、输入分发 |
| `src/camera-director.ts`、`src/motion-engine.ts` | 大厅镜头定位、帧步进与选档波纹 |
| `src/archive-shelf.ts`、`src/archive-route.ts` | 子展架的槽位与集合、正文的直接访问链接 |
| `src/main.ts`、`src/archive-loop.ts`、`src/scene.ts` | 页面状态、逻辑档案映射、实时渲染、镜头与运动 |
| `src/brand.ts`、`src/you-intro.ts` | You 标志、刻线与开场时间线 |
| `src/atlas-cassette.ts`、`src/atlas-materials.ts` | 档案盒的三维模型和材质定义 |
| `src/model-viewer.ts` | 360° 档案模型与拆解操作 |
| `reference/` | 本地审阅工具与运动对照基线 |

见 [设计规范](DESIGN.md)、[模型说明](docs/CASSETTE.md)、[上游与许可](docs/UPSTREAM.md) 和 [验证记录](docs/VALIDATION.md)。保留 LBEILC 的 [MIT 许可](LICENSE)。MiSans 字体许可位于 `public/fonts/MiSans-license.pdf`。

公式排版使用 KaTeX。[KaTeX 许可](public/licenses/katex.txt)

知识台实现与浏览器验证见 [知识库实现记录](docs/KNOWLEDGE.md)。
