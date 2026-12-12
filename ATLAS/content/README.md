# 档案内容

`archives.json` 保存五个主分区和目录条目；`knowledge.json` 单独保存知识正文元数据、学科配置、课程编排和关联关系。正文文件放在 `zh/` 与 `en/`。当前知识内容全部是明确标注的演示样例，不代表个人学习经历或成果。

## 内容与目录分离

- **笔记**：`knowledge.json` 的 `notes` 中维护唯一 `id`（如 `AT-025`）、标题、摘要、正文路径、标签、状态和默认入口 `homeEntryId`。一篇正文只维护一份。
- **目录**：`archives.json` 中 `kind: "collection"` 的记录。目录的父级只由 `parentId` 决定，不另写可独立修改的 children 树。显示索引由程序生成。
- **收录条目**：`archives.json` 中 `kind: "document"` 的知识记录，只保存唯一 `id`、`parentId`、`slug`、`noteId`、`order` 与可选 `contextLabel`。标题、摘要和正文从 `noteId` 指定的笔记加载。稳定入口 ID 为 `entry-` 加小写条目 ID，例如 `entry-at-050`。
- **关联**：`knowledge.json` 的 `relations` 保存前置、相关和应用关系，不用于决定目录父级。

保留 AT-001 等原有编号。AT-025 现在的默认位置为「数学 / 线性代数 / 正交性与投影 / 正交投影」；旧的 geometry/projections 链接仍可解析。`computation` 等旧路径也保留别名。

## 新增笔记

1. 在 `knowledge.json.notes` 追加尚未使用的笔记 ID，填写中英文 `title`、`summary`、`findings` 与 `content`。设置 `kind`、`tags`、`publication`、`visibility`、`revision`。
2. 在 `archives.json.records` 追加一个收录条目，选择唯一 AT 编号，填写 `parentId` 和 `noteId`。同一目录不能重复收录同一篇笔记；不同目录可以引用同一个 `noteId`。
3. 将笔记的 `homeEntryId` 设为该条目的入口 ID。移动或删除默认条目时，必须同时更新它；分享链接中的笔记 ID保持不变。
4. 在 `content.zh` 与 `content.en` 对应位置创建 Markdown 文件。正文从二级标题开始，支持文本、表格、代码和 KaTeX 公式。演示内容应明确标注；个人理解与真实研究结果只由本人填写。
5. 运行 `npm run check:content`，再运行 `npm run build`。

例如，最小二乘 AT-024 的四个收录条目分别位于数学、概率与统计、量化金融和演示课程；它们共享同一对 Markdown 文件。条目数量与唯一笔记数量分别计算，几何与线性代数重复收录投影也不会增加数学档案的唯一笔记数。

## 新增学科与目录

在 `knowledge.json.subjects` 中配置稳定 `id`、固定 `fileNumber`、`rootCollectionId`、`order`、`enabled` 和 `publication`。对应的根目录必须位于 `knowledge` 且不设置 `parentId`。大厅只登记启用的学科根，深层条目不会进入大厅。

本版七个启用学科使用 K–01 至 K–07；商业与管理保持 `enabled: false`，没有虚构正文。若将来启用，应添加根目录并调整七入口的阶段性校验。学科或分册尚无正文时，用 `status: "empty"` 标记，摘要说明“尚未录入”，不能伪装成完整学习资料。

同级顺序由 `order` 决定，遇到相同值以 ID 排序，保证结果可复现。目录可直接收录笔记，也可收录子目录，无固定深度。父子关系禁止循环。

## 课程视图

在 `knowledge.json.courses` 配置课程 ID、标题、`rootCollectionId` 与关联学科 `subjectId`。课程根目录不设置 `parentId`，但不会进入大厅。课程子条目引用已存在的 `noteId`，以 `order` 和可选 `contextLabel` 表达教学顺序，不复制正文，也不生成个人学习进度。

当前演示课程为 `linear-algebra-demo`，次序是内积、正交集、正交投影、最小二乘。课程条目与学科条目分别拥有入口 ID，供导航恢复来源。

## 关联关系

`prerequisite-of` 的方向固定为“前置知识 → 依赖它的知识”，严格禁止循环。`related` 是对称关系，只登记一次，允许正常的关系环。`applied-in` 可指向笔记或研究分区中的项目。关系不能指向自己、缺失条目或错误的目标类型。

正文链接继续支持 `?file=AT-025`。带目录来源的分享链接可加 `entry=entry-at-050`；入口必须确实引用这篇笔记，否则回到笔记的有效默认入口，不能让入口参数替换正文。

## 发布边界

`publication` 区分 `demo`、`draft`、`published`。已确认的个人资料使用 `published`，知识库等示例继续使用 `demo`；此标记不改变现有部署流程。`visibility` 不是前端权限控制。此静态内容管线发现 `private` 会阻止构建：先从公开清单和正文目录中移除私人资料，再构建发布；不要仅隐藏入口。私人正文、标题与元数据均不能放入公开源清单或被 Markdown glob 导入的目录。

## 编辑个人综合档案

`src/dossier-data.ts` 保存封面与八份内部文件，编号 P-001 至 P-008，封面固定 AT-001。身份和教育采用本人确认的信息。个人叙事、实践经历、研究兴趣、个人方法论、技能与工具、当前状态根据本人提供的第一批素材录入。经历日期、项目进度和技能程度以素材所述为准，持续更新时同步修改中英文版本。公开版中的身份字段已遮蔽。

`archives.json` 中的 AT-001 是大厅的独立入口，摘要与导出只保留姓名和教育信息，不写入手机、微信或邮箱。大厅的个人档案摘要保持隐藏。

## 验证与导出

- `npm run check:content`：目录、笔记引用、双语正文、唯一计数、旧路径、关系及来源校验。
- `node scripts/export-records.mjs`：更新 `public/archives/You-AT-xxx.zh.txt` 及英文版本，导出时通过 noteId 读取统一正文。
- `node scripts/check-dossier-data.mjs`：独立校验个人档案双语内容。

开发服务器启动与生产构建前都会执行正文导出。内容适配器 `src/knowledge-content.ts` 不保留第二套目录树；运行时 `records` 只是兼容既有场景与检索代码的展示投影。
