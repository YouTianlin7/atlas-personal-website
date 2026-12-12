import { t } from "./locale";
import type { Project } from "./project-content";

// Bundled only by the development opt-in. No example is a personal credential.
export function projectExamples(): Project[] {
  return [
    {
      slug: "demo-project-paper", title: t("二分检索的区间不变量", "The Binary Search Invariant"),
      kind: "paper", status: "teaching", publication: "draft", isDemo: true, medium: t("算法示例", "Algorithm example"),
      question: t("缩小检索区间时，怎样保证候选值没有被排除？", "How does a shrinking search interval retain a possible match?"),
      summary: t("普通论文版式的教学样例。以二分检索中的区间不变量为例，展示问题、方法、适用范围与补充阅读。", "An example of the lightweight paper layout using a search invariant to present the problem, method, scope and further reading."),
      method: { heading: t("维护候选区间", "Maintain a candidate interval"), paragraphs: [t("假设输入按升序排列。比较中点与目标后，仅保留仍可能包含目标的半区间。重复此步骤，直至命中或区间为空。", "Assume the input is sorted. Compare the midpoint value with the target and retain the half that can still contain it. Repeat until there is a match or the interval is empty.")] },
      results: { heading: t("适用条件", "Conditions"), paragraphs: [t("单次比较使候选数大致减半，比较次数随输入规模呈对数增长。这个结论假定支持按索引访问，且输入已排序。", "Each comparison roughly halves the number of candidates, so the comparison count grows logarithmically. The argument assumes an already-sorted input and indexed access.")] },
      related: [{ href: "/?file=AT-028", label: t("知识库：二分查找", "Knowledge: Binary Search") }],
    },
    {
      slug: "system-architecture", title: t("系统架构", "System Architecture"),
      kind: "software", status: "concept", publication: "draft", isDemo: true,
      workbench: {
        kind: "structure",
        description: t("概念演示 · 五个模块的职责与连接", "Concept demonstration · five modules and their connections"),
        modules: conceptModules(),
      },
      question: t("一行数据，如何成为一份可以抽取、阅读的档案？", "How does a data record become an object you can lift and read?"),
      summary: t("沿着数据、索引、模型、交互和阅读，拆开这座网站的五个环节。", "Take this site apart through five stages: data, indexing, geometry, interaction and reading."),
      method: { heading: t("结构拆解台", "Structure workbench"), paragraphs: [t("五个模块沿着同一装配轴线。展开后可以读取各自职责，逐步观看一条概念流程。", "Five modules share an assembly axis. Expand them to read each responsibility and step through a conceptual workflow.")] },
    },
    {
      slug: "data-analysis", title: t("数据分析", "Data Analysis"),
      kind: "experiment", status: "teaching", publication: "draft", isDemo: true,
      workbench: {
        kind: "observation",
        description: t("教学样本 · [1, 2, 3, 4, x]", "Teaching sample · [1, 2, 3, 4, x]"),
        fixed: [1, 2, 3, 4], minimum: 5, maximum: 100, baseline: 10,
        parameter: t("第五个值 x", "Fifth value x"),
      },
      question: t("只改变一个观测值，均值与中位数会如何响应？", "How do mean and median respond when one observation changes?"),
      summary: t("固定前四个数，移动第五个数。在同一尺度下比较统计量与样本。", "Fix four values and move the fifth. Compare the sample and its statistics on a shared scale."),
      method: { heading: t("单变量教具", "One-variable teaching sample"), paragraphs: [t("观察样本 [1, 2, 3, 4, x]。以 x = 10 为基准，逐一改变 x 并计算两种统计量。", "Observe the sample [1, 2, 3, 4, x]. Use x = 10 as the baseline, and calculate both statistics as x changes.")] },
      results: { heading: t("对离群值的敏感度", "Sensitivity to an outlier"), paragraphs: [t("这里的均值为 (10 + x) / 5。当 x 不小于 5 时中位数恒为 3。这个关系仅描述当前教学样本。", "The mean here is (10 + x) / 5. For x at least 5, the median remains 3. This relationship describes the current teaching sample.")] },
    },
    {
      slug: "geometry-study", title: t("几何装置", "Geometry Study"),
      kind: "study", status: "concept", publication: "draft", isDemo: true,
      question: t("同一个形体，从不同方向看，会留下怎样的轮廓？", "How does a change in viewpoint affect the shape we see?"),
      summary: t("从顶点、连线与遮挡出发，观察三维结构如何形成二维投影。", "Start with vertices, edges and occlusion to explore how a spatial structure becomes a projection."),
      method: { heading: t("线框示意", "Wireframe illustration"), paragraphs: [t("线框保留顶点之间的连线，便于观察同一组点在不同平面上的投影。", "The wireframe preserves connections between vertices, making it easier to observe projections of the same points onto different planes.")] },
      related: [{ href: "/?file=AT-025", label: t("知识库：正交投影", "Knowledge: Orthogonal Projections") }],
    },
    {
      slug: "lab-notebook", title: t("实验手记", "Lab Notebook"),
      kind: "experiment", status: "concept", publication: "draft", isDemo: true,
      question: t("改变一次观察条件，哪些差异值得记录？", "Which differences are worth recording after an observation condition changes?"),
      summary: t("以观察对象、条件、差异和限制组织一份可复查的实验记录。", "Organize a reviewable observation around its subject, conditions, differences and limitations."),
      method: { heading: t("观察记录方法", "Observation notes"), paragraphs: [t("选择同一物体的两个机位。分别记录边缘、遮挡和可见接缝，以便以后复查。", "Choose two viewpoints of the same object. Record edges, occlusion and seams for each so that the comparison can be revisited.")] },
    },
  ];
}

function conceptModules() {
  return [
    { name: t("输入", "Input"), body: t("标题、摘要和正文保存在同一份内容记录的各自字段中。", "A single content record carries the title, summary and text in separate fields.") },
    { name: t("索引", "Index"), body: t("分类、父级目录和链接把记录组织成可检索的路径。", "Sections, parent collections and links organize records into searchable paths.") },
    { name: t("模型", "Geometry"), body: t("档案编号关联到展位。材质、几何和内容各司其职。", "A record identifier maps to an exhibit slot. Materials, geometry and content remain separate.") },
    { name: t("交互", "Interaction"), body: t("点击、键盘与导航更新选择，页面随状态同步。", "Pointer, keyboard and navigation input update the selection and presentation.") },
    { name: t("阅读", "Reading"), body: t("阅读页面呈现正文与关联链接，直接链接也能到达同一份内容。", "The reading surface presents text and related links. Direct links reach the same content.") },
  ];
}
