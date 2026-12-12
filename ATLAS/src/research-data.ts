import { t } from "./locale";

export type ResearchView = "gallery" | "workbench";
export type ResearchState = {
  selected: number;
  view: ResearchView;
  expanded: boolean;
  module: number;
  sampleStep: number;
  parameter: number;
  compare: boolean;
  reduced: boolean;
  dark: boolean;
};

export type ResearchProject = {
  id: string;
  slug: string;
  title: string;
  english: string;
  category: "model" | "system" | "experiment";
  categoryLabel: string;
  mode: string;
  question: string;
  description: string;
  object: string;
  method: string;
};

/** These four studies extend the existing sample archive, not personal credentials. */
const includeLegacyStudies = import.meta.env.DEV || import.meta.env.MODE === "wallpaper";
export const researchProjects: ResearchProject[] = includeLegacyStudies ? [
  {
    id: "AT-009", slug: "geometry-study", title: t("几何装置", "Geometry Study"), english: "GEOMETRY STUDY",
    category: "model", categoryLabel: t("几何模型", "Geometric model"), mode: t("模型观察台", "Model observatory"),
    question: t("同一个形体，从不同方向看，会留下怎样的轮廓？", "How does a change in viewpoint change the shape we see?"),
    description: t("从顶点、连线与遮挡出发，观察三维结构如何形成二维投影。", "Start with vertices, edges and occlusion to explore how a spatial structure becomes a projection."),
    object: t("顶点与连线 · 空间骨架", "Vertices & edges · spatial framework"),
    method: t("以线框保留结构关系。这里展示的是空间构型示意；切面计算与数学推导尚未接入。", "A wireframe preserves structural relationships. This is a spatial illustration; section calculations and mathematical derivations are not connected yet."),
  },
  {
    id: "AT-010", slug: "system-architecture", title: t("系统架构", "System Architecture"), english: "SYSTEM ARCHITECTURE",
    category: "system", categoryLabel: t("软件系统", "Software system"), mode: t("模块实验台", "Modular workbench"),
    question: t("一行数据，如何成为一份可以抽取、阅读的档案？", "How does a data record become an object you can lift and read?"),
    description: t("沿着数据、索引、模型、交互和阅读，拆开这座网站的五个环节。", "Take this website apart through five stages: data, indexing, geometry, interaction and reading."),
    object: t("五个模块 · 一条阅读路径", "Five modules · one reading path"),
    method: t("模块表达本网站的职责分工。示例流程用于解释关系，不执行额外的数据处理。", "The modules describe responsibilities within this website. The sample explains these relationships; it does not run an additional processing pipeline."),
  },
  {
    id: "AT-011", slug: "data-analysis", title: t("数据分析", "Data Analysis"), english: "DATA ANALYSIS",
    category: "experiment", categoryLabel: t("统计实验", "Statistical experiment"), mode: t("实验观察台", "Experimental observatory"),
    question: t("只改变一个观测值，均值与中位数会如何响应？", "What happens to the mean and median when just one observation changes?"),
    description: t("固定前四个数，移动第五个数。在同一尺度下比较统计量与样本。", "Keep four values fixed and move the fifth. Compare the sample and its statistics on a shared scale."),
    object: t("五个观测值 · 一项可控变量", "Five observations · one variable"),
    method: t("教学样本 [1, 2, 3, 4, x]。均值为 (10 + x) / 5；当 x ≥ 5 时，中位数始终为 3。", "Teaching sample [1, 2, 3, 4, x]. The mean is (10 + x) / 5; for x ≥ 5, the median remains 3."),
  },
  {
    id: "AT-012", slug: "lab-notebook", title: t("实验手记", "Lab Notebook"), english: "LAB NOTEBOOK",
    category: "experiment", categoryLabel: t("观察记录", "Observation log"), mode: t("观察记录台", "Observation desk"),
    question: t("改变一次观察条件，哪些差异值得记录？", "Change one viewing condition. Which differences deserve a note?"),
    description: t("以观察对象、条件、差异和限制组织一份可复查的实验记录。", "Organize a reviewable observation around its subject, conditions, differences and limitations."),
    object: t("观察条件 · 差异记录", "Viewing conditions · recorded differences"),
    method: t("选取同一物体的两个机位，记录接缝的消失与边缘的分离。当前为观察方法示例，尚未收录实际实验日志。", "Observe one object from two viewpoints and record disappearing seams and separating edges. This is a method example; no actual experiment log has been entered."),
  },
] : [];

export const researchModules = includeLegacyStudies ? [
  { name: t("输入", "Input"), short: "INPUT", title: t("从一条内容记录开始", "Begin with a content record"), body: t("标题、摘要和正文以独立数据保存。展示对象与阅读页面引用同一个编号。", "Titles, summaries and text live in content records. The exhibit and the reading page refer to the same identifier."), example: t("输入：AT-010 · 系统架构", "Input: AT-010 · System Architecture") },
  { name: t("索引", "Index"), short: "INDEX", title: t("给内容一个稳定的位置", "Give the content a stable address"), body: t("分类、父级目录和链接把记录组织成可检索的路径。进入方式变化，记录身份保持一致。", "Sections, parent collections and links organize records into searchable paths. The record keeps its identity across entry points."), example: t("路径：研究中心 / 系统架构", "Path: Research / System Architecture") },
  { name: t("模型", "Geometry"), short: "GEOMETRY", title: t("把索引映射为空间对象", "Map the index to a spatial object"), body: t("档案编号关联到模型槽位。材质、几何和内容各司其职，让同一记录能够进入不同展示场景。", "The record identifier maps to a model slot. Materials, geometry and content remain separate so one record can enter different scenes."), example: t("映射：内容编号 → 展示对象", "Mapping: record ID → exhibit") },
  { name: t("交互", "Interaction"), short: "INTERACTION", title: t("选择动作改变展示状态", "Selection changes the presentation"), body: t("点击、键盘与导航更新当前选择。模型移动与页面路由随之同步，返回时保留浏览位置。", "Pointer, keyboard and navigation input update the selection. Motion and routing follow that state, preserving your position on return."), example: t("动作：选择 → 靠近 → 打开", "Action: select → approach → open") },
  { name: t("阅读", "Reading"), short: "READING", title: t("回到稳定、可读的正文", "Arrive at a stable reading surface"), body: t("空间展示帮助定位内容，阅读页面呈现正文和关联链接。直接链接也能到达同一份记录。", "The spatial exhibit helps locate the content; the reading surface presents its text and related links. Direct links reach the same record."), example: t("输出：正文与相关档案", "Output: text and related records") },
] : [];
