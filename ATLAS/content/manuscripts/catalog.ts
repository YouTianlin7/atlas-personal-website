import { t } from "../../src/locale.ts";

export const fields = {
  statistics: { number: "I", title: "Mathematical & Statistical Studies", zh: "数学与统计学研究" },
  economics: { number: "II", title: "Economic Studies", zh: "经济与金融研究" },
  computation: { number: "III", title: "Computational Studies", zh: "计算研究与工程实践" },
  venture: { number: "IV", title: "Venture Field Notes", zh: "创业与风险投资观察" },
};
export type Field = keyof typeof fields;
export type Manuscript = {
  slug: string;
  field: Field;
  title: string;
  status: string;
  margin: { title: string; note: string };
  materials?: { label: string; href: string }[];
};

export const manuscripts: Manuscript[] = [
  {
    slug: "studentbench", field: "statistics",
    title: t("StudentBench · 阈值决策", "StudentBench · Threshold Decisions"),
    status: t("工作论文 · 理论核验中", "Working paper · Checking the theory"),
    margin: {
      title: t("遗憾", "Regret"),
      note: t("如果事先知道全班的需求，我最多能少损失多少？信息有限时多付出的这份代价，就是这里说的遗憾。",
        "How much better could I have done if I had known the whole population in advance? That gap gives me a way to compare sampling strategies."),
    },
  },
  {
    slug: "market-microstructure", field: "economics",
    title: t("市场微观结构", "Market Microstructure"),
    status: t("高频成交数据 · 实证分析中", "High-frequency trades · In progress"),
    margin: {
      title: t("两个时钟", "Two clocks"),
      note: t("一秒钟内可能有很多笔成交，也可能一笔都没有。把横轴从秒数改为成交笔数，我在比较的对象也随之改变。",
        "One second might contain a hundred trades or none at all. Changing the horizontal axis from seconds to trades changes the comparison I am making."),
    },
  },
  {
    slug: "funding-rates", field: "economics",
    title: t("资金费结算时点", "Funding Payment Timing"),
    status: t("数字资产市场 · 问题探索", "Digital asset markets · Exploratory"),
    margin: {
      title: t("零点", "Time zero"),
      note: t("把每次结算记作零点，就能对齐距结算还剩同样时间的交易。日历时间仍值得留着，它能帮助识别一天之内反复出现的节奏。",
        "Aligning settlement times at zero puts trades at the same distance from the event side by side. Keeping clock time too helps me spot a daily rhythm."),
    },
  },
  {
    slug: "financial-agent", field: "computation",
    title: t("Financial Agent · 财报分析", "Financial Agent"),
    status: t("课程项目 · 原型设计中", "Course project · Prototype design"),
    margin: {
      title: t("证据的地址", "An address for evidence"),
      note: t("报告期、表名、行名、单位。少写一项，即使抄对了数字，下一次也可能很难复核。",
        "Period, statement, row, unit. Leave out just one and a correctly copied number can be surprisingly hard to check."),
    },
  },
  {
    slug: "studies-in-motion", field: "computation",
    title: t("运动习作", "Studies in Motion"),
    status: t("生成艺术 · 站内作品", "Generative art · Site projects"),
    margin: {
      title: t("改变线间距", "Line spacing"),
      note: t("试着增减线的数量。每一条弧线仍然很简单，它们靠拢时，纸面却开始有了深度。",
        "Vary the number of lines. Each curve stays simple, yet the sheet seems to gain depth as the lines draw together."),
    },
    materials: [
      { label: "Emergence · ████", href: "/research/emergence?view=demo" },
      { label: "The Migratory Clock", href: "/research/migratory-clock?view=demo" },
      { label: "Phase Field", href: "/research/phase-field?view=demo" },
      { label: t("全部作品", "Project gallery"), href: "/research?gallery=1" },
    ],
  },
  {
    slug: "commercialization", field: "venture",
    title: t("从技术到市场", "From Technology to Market"),
    status: t("创业观察 · 田野笔记", "Venture capital · Field note"),
    margin: {
      title: t("替代方案", "The alternative"),
      note: t("如果这个产品明天就消失，用户会回到什么做法？我想先看清那套已经在运作的办法，再判断新技术改变了什么。",
        "If the product disappeared tomorrow, what would people go back to doing? I want to understand the existing routine before judging what a new technology changes."),
    },
  },
];
