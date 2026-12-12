import { lang, t } from "./locale.ts";

/** Confirmed profile details supplied by the site owner. */
export const personalProfile = {
  name: "████",
  affiliation: { zh: "北京大学", en: "Peking University" },
  major: { zh: "████", en: "████" },
  role: { zh: "████", en: "████" },
  enrollmentYear: "████",
} as const;

export const dossierId = "AT-001";
export const dossierSlugs = [
  "identity", "biography", "education", "experience", "research-interests",
  "methodology", "skills", "now", "connection",
] as const;
export type DossierSlug = typeof dossierSlugs[number];

export interface DossierEntry {
  label: string;
  detail: string;
  href?: string;
  copy?: string;
}

export type DossierBlock =
  | { kind: "prose"; heading?: string; paragraphs: string[] }
  | { kind: "fields" | "timeline" | "steps" | "topics" | "links"; heading?: string; entries: DossierEntry[] };

interface DossierEdition {
  title: string;
  summary: string;
  marks: string[];
  blocks: DossierBlock[];
}

export interface DossierDocument extends DossierEdition {
  id: string;
  parentId: typeof dossierId;
  slug: DossierSlug;
  order: number;
  status: "published" | "draft";
  updatedAt?: string;
  searchText: string;
}

type DossierSource = Record<DossierSlug, Record<"en" | "zh", DossierEdition> & {
  number: number;
  status?: DossierDocument["status"];
  updatedAt?: string;
}>;

const source: DossierSource = {
  identity: {
    number: 1,
    status: "published",
    updatedAt: "2026-12-11",
    en: {
      title: "Identity",
      summary: "Peking University · ████ · ████",
      marks: ["Name", "Affiliation", "Education"],
      blocks: [
        { kind: "fields", entries: [
          { label: "Name", detail: personalProfile.name },
          { label: "Affiliation", detail: personalProfile.affiliation.en },
          { label: "Major", detail: personalProfile.major.en },
          { label: "Current role", detail: personalProfile.role.en },
          { label: "Year of entry", detail: String(personalProfile.enrollmentYear) },
        ] },
      ],
    },
    zh: {
      title: "基础身份",
      summary: "北京大学 · ████ · ████",
      marks: ["姓名", "所属机构", "教育"],
      blocks: [
        { kind: "fields", entries: [
          { label: "姓名", detail: personalProfile.name },
          { label: "所属机构", detail: personalProfile.affiliation.zh },
          { label: "专业", detail: personalProfile.major.zh },
          { label: "当前身份", detail: personalProfile.role.zh },
          { label: "入学年份", detail: `${personalProfile.enrollmentYear} 年` },
        ] },
      ],
    },
  },
  biography: {
    number: 2,
    status: "published",
    updatedAt: "2026-12-11",
    en: {
      title: "Biography",
      summary: "I came to research through sociology and economics, then began exploring the mathematics, statistics and computing behind them.",
      marks: ["Sociology", "Mathematics", "Research"],
      blocks: [
        { kind: "prose", heading: "How my interests developed", paragraphs: [
          "I began exploring academic research through sociology and economics. I became curious about the mathematical models, statistical methods and computational techniques behind those fields. That curiosity led me to take courses across departments, including mathematical analysis, linear algebra, probability and statistics, and econometrics.",
          "My work in AI ecosystem operations, venture capital and campus entrepreneurship made me ask how a technical idea becomes a product and creates value. As AI tools have developed, I have begun exploring how individuals and small teams can do research across disciplines and learn outside a conventional course sequence. My interests now center on statistics, computer science, AI and empirical finance. I remain curious about social institutions, economies and human behavior.",
        ] },
        { kind: "prose", heading: "What I look for in a question", paragraphs: [
          "I often learn best when I have a concrete problem in mind. When I encounter a result, I want to know how it was obtained, what assumptions it relies on and where it stops holding. This draws me to theoretical work that explains the mechanisms behind a phenomenon or establishes what a method can achieve.",
          "I also value talking to practitioners, whose judgments often depend on details I would miss in a textbook. AI gives me more ways to explore unfamiliar subjects. I want to keep developing my own judgment and taste as I use those tools, while staying open to different disciplines, cultures and ways of living.",
        ] },
        { kind: "prose", heading: "Why I keep this archive", paragraphs: [
          "I see myself as someone still learning. I use this site to record what I know, how my ideas change and the questions I keep returning to. I want it to hold unfinished work and ideas I later revise, alongside the results I can already explain.",
        ] },
      ],
    },
    zh: {
      title: "个人叙事",
      summary: "我从社会学与经济学接触研究，逐渐开始探索它们背后的数学、统计与计算方法。",
      marks: ["社会学", "数学", "研究"],
      blocks: [
        { kind: "prose", heading: "我的兴趣怎样形成", paragraphs: [
          "我从社会学与经济学开始接触学术研究。学得越多，我越好奇这些研究里的数学模型、统计方法和计算技术是怎样运作的。于是我开始跨院系学习数学分析、线性代数、概率统计和计量经济学。",
          "在参与人工智能生态运营、风险投资和校园创业活动的过程中，我开始追问一项技术怎样从理论走到产品，又怎样在产业中产生价值。随着 AI 工具的发展，我也开始尝试以个人或小团队的形式做跨学科研究，探索课程之外的学习路径。我的兴趣逐渐集中到统计学、计算机科学、人工智能和实证金融，也继续关注社会制度、经济运行与人类行为。",
        ] },
        { kind: "prose", heading: "我怎样看待一个问题", paragraphs: [
          "我往往从一个具体问题开始学习。看到一个结论，我想弄清它是怎样得出的，依赖哪些假设，到了什么条件下会失效。这也是我对理论研究感兴趣的原因。我想知道一种现象背后有什么机制，以及一种方法究竟能做到哪一步。",
          "我也重视和实际从业者交流。他们作判断时在意的许多细节，在课本里很难遇到。AI 给了我更多进入陌生学科的机会，我也希望在使用这些工具的过程中锻炼自己的判断力和审美。对不同的学科、文化和生活方式，我愿意继续保持开放。",
        ] },
        { kind: "prose", heading: "为什么做这个网站", paragraphs: [
          "我愿意把自己看作一个还在学习的人。这个网站记录我积累的知识、反复追问的问题，以及想法随时间发生的变化。我希望这里既有已经能解释清楚的成果，也有尚未完成的研究和后来被自己修正的观点。",
        ] },
      ],
    },
  },
  education: {
    number: 3,
    status: "published",
    updatedAt: "2026-12-11",
    en: {
      title: "Education",
      summary: "Peking University · ████ · ████",
      marks: ["Peking University", "████", "████"],
      blocks: [
        { kind: "fields", entries: [
          { label: "Institution", detail: personalProfile.affiliation.en },
          { label: "Major", detail: personalProfile.major.en },
          { label: "Level of study", detail: personalProfile.role.en },
          { label: "Year of entry", detail: String(personalProfile.enrollmentYear) },
        ] },
      ],
    },
    zh: {
      title: "教育背景",
      summary: "北京大学 · ████ · ████",
      marks: ["北京大学", "████", "████"],
      blocks: [
        { kind: "fields", entries: [
          { label: "院校", detail: personalProfile.affiliation.zh },
          { label: "专业", detail: personalProfile.major.zh },
          { label: "培养层次", detail: personalProfile.role.zh },
          { label: "入学年份", detail: `${personalProfile.enrollmentYear} 年` },
        ] },
      ],
    },
  },
  experience: {
    number: 4,
    status: "published",
    updatedAt: "2026-12-11",
    en: {
      title: "Experience",
      summary: "My experience in AI operations, early-stage investing and campus initiatives, alongside independent research and coursework.",
      marks: ["Internships", "Campus initiatives", "Research projects"],
      blocks: [
        { kind: "timeline", heading: "Internships", entries: [
          { label: "████ · AI operations", detail: "████" },
          { label: "████ · Venture capital", detail: "████" },
        ] },
        { kind: "timeline", heading: "Campus initiatives", entries: [
          { label: "████ · Campus initiatives", detail: "████" },
          { label: "████ · Campus initiatives", detail: "████" },
          { label: "████ · Campus initiatives", detail: "████" },
        ] },
        { kind: "topics", heading: "Independent research and coursework", entries: [
          { label: "StudentBench", detail: "I study AI education resource allocation through finite-population sampling and minimax statistical decision theory. I am checking the theory for a working paper." },
          { label: "Market microstructure", detail: "I use high-frequency trade data to study the relationship between order flow and price impact. The empirical analysis and learning are ongoing." },
          { label: "Digital asset markets", detail: "I am exploring whether changes to funding-rate settlement times affect trading behavior within event windows." },
          { label: "Financial Agent", detail: "I am designing a course prototype that structures financial reports, checks supporting evidence and uses an AI agent for financial analysis." },
          { label: "Econometrics experiments", detail: "In coursework, I explored regression models, statistical simulations and estimators such as least absolute deviations (LAD)." },
          { label: "Medical data analysis", detail: "In a group course project, I worked on the relationship between measurable residual disease and relapse risk in patients with acute myeloid leukemia (AML)." },
          { label: "Public company financial analysis", detail: "In coursework, I used financial statements to examine company operations and value." },
          { label: "Personal research website", detail: "I am building this site to organize my profile, knowledge base and research notes and make them easier to explore." },
        ] },
        { kind: "prose", paragraphs: [
          "I use AI in some of these projects to help with study design, code, computational experiments and drafting. I am still learning and checking the underlying theory and methods.",
        ] },
      ],
    },
    zh: {
      title: "实践经历",
      summary: "我的 AI 生态运营、早期投资和校园实践，以及自主研究与课程项目。",
      marks: ["实习", "校园实践", "研究项目"],
      blocks: [
        { kind: "timeline", heading: "实习", entries: [
          { label: "████ · AI 相关实践", detail: "████" },
          { label: "████ · 投资相关实践", detail: "████" },
        ] },
        { kind: "timeline", heading: "校园实践", entries: [
          { label: "████ · 校园实践", detail: "████" },
          { label: "████ · 校园实践", detail: "████" },
          { label: "████ · 校园实践", detail: "████" },
        ] },
        { kind: "topics", heading: "自主研究与课程项目", entries: [
          { label: "StudentBench", detail: "我从有限总体抽样和最小最大统计决策的角度研究 AI 教育资源分配，目前在核验工作论文中的理论。" },
          { label: "市场微观结构研究", detail: "我使用高频成交数据研究订单流与价格冲击之间的关系，正在学习并推进实证分析。" },
          { label: "数字资产市场研究", detail: "我在探索资金费率结算时间变化后，事件窗口内的市场行为是否发生变化。" },
          { label: "Financial Agent", detail: "我在设计课程项目原型，尝试把财报结构化、证据核验和基于 AI Agent 的金融分析连在一起。" },
          { label: "计量经济学实验", detail: "我在课程中探索回归模型、统计模拟和最小绝对偏差（LAD）等估计方法。" },
          { label: "医学数据统计分析", detail: "我在小组课程项目中分析急性髓系白血病（AML）患者微小残留病灶与复发风险之间的关系。" },
          { label: "上市公司财务分析", detail: "我在课程中用财务报表分析上市公司的经营状况与企业价值。" },
          { label: "个人研究网站", detail: "我正在开发这个网站，用它整理个人档案、知识库和研究记录，并探索交互式展示。" },
        ] },
        { kind: "prose", paragraphs: [
          "在部分项目中，我用 AI 辅助研究设计、代码编写、计算实验与文稿整理，相关理论和方法还在持续学习与核验。",
        ] },
      ],
    },
  },
  "research-interests": {
    number: 5,
    status: "published",
    updatedAt: "2026-12-11",
    en: {
      title: "Research Interests",
      summary: "I am interested in how we make decisions under uncertainty, how AI changes research, and how markets and technologies develop.",
      marks: ["Statistics", "AI systems", "Financial markets", "Innovation"],
      blocks: [
        { kind: "prose", heading: "Statistics and decision theory", paragraphs: [
          "I am interested in how we can make reliable inferences and decisions with limited information or resources. How can we learn about a population from a sample? When does an adaptive decision improve on a fixed one, and where do the theoretical limits lie?",
          "I want to understand how sampling and experimental design improve decisions, and how mathematical proofs, computational experiments and real data can help us judge whether a method that is optimal in theory works in practice.",
        ] },
        { kind: "prose", heading: "Artificial intelligence and computational systems", paragraphs: [
          "I want to understand how AI changes what an individual or small team can learn and investigate. How can AI agents carry out tasks and verify the results? What would make an AI-assisted research process traceable and reproducible?",
          "I am also interested in what AI can contribute to mathematical proofs and scientific discovery, where its abilities differ across digital and physical settings, and what roles human judgment, creativity and taste play in research and education.",
        ] },
        { kind: "prose", heading: "Financial markets and empirical research", paragraphs: [
          "I want to understand how prices form and how information, liquidity and order flow affect them. Which patterns in high-frequency trades are stable enough to explain market behavior, and how do we tell those patterns from artifacts of data mining?",
          "I also want to see how changes to trading rules affect participants, how discretionary judgment relates to statistical patterns, and where AI might change financial research and trading systems.",
        ] },
        { kind: "prose", heading: "Technological innovation and commercialization", paragraphs: [
          "I am interested in how scientific results become products and businesses. What makes a technology commercially viable? How do founders and investors judge when a technology is ready to build a company around?",
          "I want to understand how technical advances, demand, capital and regulation shape innovation across regions, and which developments in AI, robotics, biomedicine, semiconductors and renewable energy may matter over the long term.",
        ] },
      ],
    },
    zh: {
      title: "研究兴趣",
      summary: "我关心如何在不确定性下作出判断、AI 如何改变研究，以及市场和技术如何演变。",
      marks: ["统计决策", "AI 系统", "金融市场", "技术创新"],
      blocks: [
        { kind: "prose", heading: "统计学与决策理论", paragraphs: [
          "我关心在信息有限或资源受约束时，怎样作出更可靠的推断和决策。无法观察整个总体时，我们能从样本中知道什么？自适应决策在什么条件下优于固定方案，又有哪些无法突破的理论极限？",
          "我想理解抽样和实验设计怎样改善决策，以及怎样通过数学证明、计算实验和真实数据，检验一个理论上最优的方法在现实中是否有效。",
        ] },
        { kind: "prose", heading: "人工智能与计算系统", paragraphs: [
          "我想了解 AI 会怎样改变个人或小团队能学习和研究的问题。AI Agent 怎样执行任务并验证结果？怎样让 AI 辅助研究的过程可追溯、可复现？",
          "我也关心 AI 能为数学证明与科学发现做什么，在数字世界和物理世界各有哪些能力边界，以及人在研究和教育中如何发挥判断力、创造力和审美能力。",
        ] },
        { kind: "prose", heading: "金融市场与实证研究", paragraphs: [
          "我想弄清价格如何形成，以及信息、流动性和订单流如何影响价格。高频成交中有哪些足够稳定、能解释市场行为的规律？怎样识别数据挖掘产生的假象？",
          "我也关注交易规则变化如何影响参与者、主观判断与统计规律如何相互参照，以及 AI 可能在哪些环节改变金融研究和交易系统。",
        ] },
        { kind: "prose", heading: "技术创新、产业与商业化", paragraphs: [
          "我对科学成果怎样变成产品和业务感兴趣。一项技术需要具备什么条件才有商业价值？创业者和投资人如何判断一项技术到了适合创业的时间点？",
          "我想理解技术进展、市场需求、资本和监管怎样塑造各地的创新环境，也关注人工智能、机器人、生物医药、半导体和新能源领域的哪些变化会产生长期影响。",
        ] },
      ],
    },
  },
  methodology: {
    number: 6,
    status: "published",
    updatedAt: "2026-12-11",
    en: {
      title: "Methodology",
      summary: "How I learn from problems, build models, and check evidence.",
      marks: ["Questions", "Models", "Evidence"],
      blocks: [
        { kind: "prose", heading: "Learning from a question", paragraphs: [
          "I usually start with a concrete question or a project. It helps me see what I need to learn in mathematics, statistics, or computing. Using an idea gives me some intuition before I study its theory in more depth. Some foundations also need sustained study beyond any one project.",
        ] },
        { kind: "steps", heading: "From observation to model", entries: [
          { label: "Define the question", detail: "I first describe what is happening and what I want to explain." },
          { label: "Build a model", detail: "I identify relevant variables, relationships, and constraints, then state the assumptions and examine whether they hold in practice." },
          { label: "Work through the model", detail: "I use a derivation, a statistical analysis, or a computational experiment, depending on the question." },
          { label: "Return to the original question", detail: "I ask what the result explains and where it can be applied." },
        ] },
        { kind: "prose", heading: "Reading and understanding", paragraphs: [
          "When I read a paper, I first look for its question, assumptions, main result, and practical significance. Then I work through the details and proofs. I try to explain the ideas in my own words or build intuition from related problems in economics, risk analysis, or algorithms. I keep a record of what I still find difficult and return to it as I learn more.",
        ] },
        { kind: "prose", heading: "Research with AI", paragraphs: [
          "I use AI to discuss ideas, find literature, design studies, write code, run experiments, and organize notes. I test proposals by questioning them, checking numerical examples, and comparing independent sources or results.",
          "I track which parts I can explain and verify myself. Proofs, conclusions, and factual claims generated by AI need checking. I’m working toward understanding the systems I use, guiding the process, and judging the results independently.",
        ] },
        { kind: "prose", heading: "Sources and judgment", paragraphs: [
          "I follow developments in technology, economics, finance, and politics through original papers, official data, company disclosures, and conversations with practitioners. I’m interested in the mechanisms behind events and their longer-term effects.",
          "I distinguish facts, inferences, forecasts, and value judgments. When accounts disagree, I compare their assumptions, evidence, and scope. New evidence can change my view.",
        ] },
      ],
    },
    zh: {
      title: "个人方法论",
      summary: "我正在形成的学习和研究习惯，从提出问题到建立模型、核查证据。",
      marks: ["问题", "模型", "证据"],
      blocks: [
        { kind: "prose", heading: "从具体问题学起", paragraphs: [
          "我通常从一个具体问题或项目出发。做下去就会发现自己在哪些地方缺少数学、统计或计算机知识。我先通过应用建立直觉，再回到理论中系统理解它。有些基础知识也需要在项目之外长期积累。",
        ] },
        { kind: "steps", heading: "从现象到模型", entries: [
          { label: "厘清问题", detail: "我先弄清现实中发生了什么，以及自己想解释什么。" },
          { label: "建立模型", detail: "我尝试找出相关变量、关系和约束，明确模型的假设，并判断这些假设在现实中是否成立。" },
          { label: "推导和检验", detail: "根据问题选择理论推导、统计分析或计算实验。" },
          { label: "回到原来的问题", detail: "我再判断结果能够解释什么、可以应用到哪里。" },
        ] },
        { kind: "prose", heading: "阅读与理解", paragraphs: [
          "读论文时，我先看研究问题、关键假设、主要结论和实际意义，再读技术细节与证明。我会试着用自己的话复述，也会借经济学、风险决策或算法里的类似问题建立直觉。暂时没看懂的地方先记下来，等掌握更多背景再重读。",
        ] },
        { kind: "prose", heading: "和 AI 一起做研究", paragraphs: [
          "我用 AI 讨论问题、查找文献、设计研究、写代码、做计算实验和整理笔记。我会追问方案的依据，做数值验证，并用其他来源或结果交叉检查。",
          "我尤其在意哪些环节自己能够解释和验证。AI 给出的证明、结论和事实陈述都需要核查。我希望逐渐理解所用的系统，能够掌握研究过程并独立判断结果。",
        ] },
        { kind: "prose", heading: "信息来源与判断", paragraphs: [
          "我通过原始论文、官方数据、企业披露和与从业者的交流，关注全球科技、经济、金融与政治的变化。我关心事件背后的机制和长期影响。",
          "我会区分事实、推断、预测与价值判断。遇到相互冲突的观点，我先比较它们的前提、证据和适用范围。新的证据也可能改变我的看法。",
        ] },
      ],
    },
  },
  skills: {
    number: 7,
    status: "published",
    updatedAt: "2026-12-11",
    en: {
      title: "Skills & Tools",
      summary: "The methods I’m learning and the tools I use in courses and projects.",
      marks: ["Research methods", "Tools", "Languages"],
      blocks: [
        { kind: "topics", heading: "Mathematics and research methods", entries: [
          { label: "Mathematical analysis", detail: "Studying systematically · Calculus, limits, and Taylor expansions." },
          { label: "Linear algebra", detail: "Studying systematically · Matrices, eigenvalues, vector spaces, and orthogonal projection." },
          { label: "Probability and mathematical statistics", detail: "Studying systematically · Probability models, statistical inference, and data analysis." },
          { label: "Econometrics", detail: "Coursework and applied foundations · Regression, panel data, and model testing." },
          { label: "Microeconomics and macroeconomics", detail: "Coursework foundations · Economic models and behavior." },
          { label: "Statistical decision theory", detail: "Exploring through research · Minimax risk and adaptive sampling." },
          { label: "High-frequency financial data analysis", detail: "Learning through practice · Order flow, price impact, and market microstructure." },
          { label: "Financial statement analysis", detail: "Coursework foundations · Financial and operating analysis of listed companies." },
          { label: "Social science research methods", detail: "Disciplinary foundations · Social phenomena, institutions, and survey research." },
        ] },
        { kind: "topics", heading: "Programming and technical tools", entries: [
          { label: "Python", detail: "Building on the basics · AI-assisted programming, data analysis, and statistical simulation." },
          { label: "ChatGPT", detail: "Frequent use · Learning, research, programming, and project design." },
          { label: "OpenAI Codex", detail: "Frequent use · Software projects, website development, and code collaboration." },
          { label: "Gemini", detail: "Regular use · Information analysis and research support." },
          { label: "GitHub", detail: "Basic use · Finding open-source projects and technical references." },
          { label: "LaTeX", detail: "AI-assisted use · Equations, papers, and research documents." },
          { label: "AI agents", detail: "Learning through design · Financial analysis systems and automated workflows." },
          { label: "SQLite, JSONL, and Parquet", detail: "Project exposure · Data storage and structured processing." },
          { label: "Web development", detail: "AI-assisted development · This website and its interactive displays." },
        ] },
        { kind: "prose", heading: "Technical subjects I’m focusing on", paragraphs: [
          "I’m focusing on data structures and algorithms, computer systems, databases and data engineering, and software engineering. I’m also studying machine learning, scientific computing, and systems for quantitative research and trading.",
        ] },
        { kind: "fields", heading: "Languages", entries: [
          { label: "Chinese", detail: "My main language for communication, study, and writing." },
          { label: "English", detail: "I use English to read textbooks, papers, technical documentation, and international news. I’m working on academic reading, writing, and speaking." },
        ] },
      ],
    },
    zh: {
      title: "技能与工具",
      summary: "我在课程和项目中学习的方法、使用的工具，以及各自的进度。",
      marks: ["研究方法", "编程工具", "语言"],
      blocks: [
        { kind: "topics", heading: "数学与研究方法", entries: [
          { label: "数学分析", detail: "系统学习中 · 微积分、极限与泰勒展开。" },
          { label: "线性代数", detail: "系统学习中 · 矩阵、特征值、向量空间与正交投影。" },
          { label: "概率论与数理统计", detail: "系统学习中 · 概率模型、统计推断与数据分析。" },
          { label: "计量经济学", detail: "有课程与应用基础 · 回归分析、面板数据与模型检验。" },
          { label: "微观与宏观经济学", detail: "有课程基础 · 经济模型与经济行为分析。" },
          { label: "统计决策理论", detail: "研究探索中 · 最小最大风险与自适应抽样。" },
          { label: "高频金融数据分析", detail: "学习与实践中 · 订单流、价格冲击与市场微观结构。" },
          { label: "财务报表分析", detail: "有课程基础 · 上市公司财务与经营分析。" },
          { label: "社会科学研究方法", detail: "有学科基础 · 社会现象、制度与社会调查研究。" },
        ] },
        { kind: "topics", heading: "编程与技术工具", entries: [
          { label: "Python", detail: "有基础，正在强化 · AI 辅助编程、数据分析与统计模拟。" },
          { label: "ChatGPT", detail: "经常使用 · 学习、研究、编程与项目设计。" },
          { label: "OpenAI Codex", detail: "经常使用 · 软件项目、网站开发与代码协作。" },
          { label: "Gemini", detail: "日常使用 · 信息分析与辅助研究。" },
          { label: "GitHub", detail: "基础使用 · 检索开源项目与技术参考。" },
          { label: "LaTeX", detail: "借助 AI 使用 · 数学公式、学术论文与研究文档。" },
          { label: "AI Agent", detail: "通过设计实践学习 · 金融分析系统与自动化工作流程。" },
          { label: "SQLite、JSONL、Parquet", detail: "项目中接触 · 数据存储与结构化处理。" },
          { label: "网页开发", detail: "借助 AI 开发 · 个人网站与交互式展示。" },
        ] },
        { kind: "prose", heading: "正在重点学习的技术", paragraphs: [
          "我正在重点学习数据结构与算法、计算机系统、数据库与数据工程、软件工程，也在学习机器学习、科学计算，以及量化研究与交易系统。",
        ] },
        { kind: "fields", heading: "语言", entries: [
          { label: "中文", detail: "我的主要交流、学习与写作语言。" },
          { label: "英语", detail: "我用英语阅读教材、研究论文、技术文档与国际资讯，也在系统提升学术阅读、写作与口语能力。" },
        ] },
      ],
    },
  },
  now: {
    number: 8,
    status: "published",
    updatedAt: "2026-12-11",
    en: {
      title: "Now",
      summary: "What I’m learning and working on in December 2026, along with my plans for the first half of 2027.",
      marks: ["December 2026", "Learning", "Projects"],
      blocks: [
        { kind: "prose", heading: "What I’m learning", paragraphs: [
          "My current studies include mathematical analysis, linear algebra and geometry, probability and mathematical statistics, and econometrics. I’m also studying high-frequency data and trading, financial statement analysis, international trade, and AI’s role in industrial change.",
        ] },
        { kind: "prose", heading: "What I’m working on", paragraphs: [
          "I’m developing a study of AI education resource allocation and statistical decision theory, analyzing high-frequency data for research on market microstructure, and working on Financial Agent as a course project.",
          "I’m testing ways to use AI in research and building this site and my knowledge base.",
        ] },
        { kind: "prose", heading: "Plans for January to June 2027", paragraphs: [
          "I want to build a stronger foundation in computer science and programming, with practice reading code independently, implementing algorithms, understanding systems and debugging. ████",
          "I plan to continue mathematical analysis, higher algebra, probability and mathematical statistics, and work through the proofs and statistical methods behind my current research so I can check the results more carefully. I’m also working on my English for study and research.",
          "I’m looking for practical experience in technology startups, venture capital, quantitative research or data analysis. I plan to keep developing my knowledge base as a way to organize what I learn over time.",
        ] },
        { kind: "prose", heading: "What I’d like to discuss or work on together", paragraphs: [
          "I’d like to meet people working across statistics, mathematics and computer science, including AI-assisted research and education, interdisciplinary learning, and AI agents built for real tasks. I’m also interested in market microstructure, quantitative research, technology startups and commercialization, as well as open-source projects, independent research and experimental products.",
        ] },
        { kind: "prose", heading: "Questions I keep coming back to", paragraphs: [
          "How far can AI extend what an individual can learn and investigate? As knowledge becomes easier to access, which skills matter more? How can we cultivate judgment, creativity and taste?",
          "How can I stay broadly curious while developing depth in a few areas? I’m interested in how mathematical theory and computing can meet concrete problems, and how to organize what I learn so that it remains useful as technology changes.",
        ] },
      ],
    },
    zh: {
      title: "当前状态",
      summary: "2026 年 12 月的学习和项目进展，以及 2027 年上半年的计划。",
      marks: ["2026 年 12 月", "学习", "项目"],
      blocks: [
        { kind: "prose", heading: "正在学习", paragraphs: [
          "我目前在学习数学分析、线性代数与几何、概率论与数理统计，以及计量经济学。我也在学习高频数据与高频交易、财务报表分析、国际贸易，以及人工智能如何影响产业变革。",
        ] },
        { kind: "prose", heading: "正在推进", paragraphs: [
          "我正在推进 AI 教育资源分配与统计决策理论研究，用高频数据做市场微观结构的实证分析，并继续开发 Financial Agent 课程项目。",
          "我也在尝试不同的 AI 辅助研究流程，建设这个网站和个人知识库。",
        ] },
        { kind: "prose", heading: "2027 年 1 月至 6 月的计划", paragraphs: [
          "我想系统补充计算机科学与编程基础，练习独立阅读代码、实现算法、理解系统和排查错误。████",
          "我会继续学习数学分析、高等代数、概率论与数理统计，深入理解现有研究用到的数学证明和统计方法，逐步核验和完善结果。我也会继续提升英语能力，适应英文学习与研究环境。",
          "我希望寻找科技创业、风险投资、量化研究或数据分析相关的实践机会，并持续完善个人知识库，用它组织长期积累的资料和想法。",
        ] },
        { kind: "prose", heading: "希望交流与合作的方向", paragraphs: [
          "我希望和关注统计学、数学与计算机科学交叉问题的人交流，尤其是 AI 辅助研究、跨学科学习和 AI Agent 的实际应用。我也愿意交流市场微观结构、量化研究、科技创业与商业化，以及有趣的开源项目、独立研究与实验性产品。",
        ] },
        { kind: "prose", heading: "一直在想的问题", paragraphs: [
          "借助 AI，一个人的学习和研究能走多远？当知识更容易获取时，哪些能力会变得更重要？判断力、创造力和审美能怎样培养？",
          "我也在想，怎样在保持好奇心的同时，在少数领域做得足够深入。怎样把数学和计算方法用在现实问题上，又怎样组织自己的知识，使它在技术不断变化时依然有用？",
        ] },
      ],
    },
  },
  connection: {
    number: 9,
    status: "published",
    updatedAt: "2026-12-11",
    en: { title: "Contact", summary: "████", marks: ["████"], blocks: [
      { kind: "fields", entries: [
        { label: "Email", detail: "████" },
        { label: "Phone", detail: "████" },
        { label: "WeChat", detail: "████" },
      ] },
    ] },
    zh: { title: "联系方式", summary: "████", marks: ["████"], blocks: [
      { kind: "fields", entries: [
        { label: "邮箱", detail: "████" },
        { label: "手机", detail: "████" },
        { label: "微信", detail: "████" },
      ] },
    ] },
  },

};

function editionText(edition: DossierEdition) {
  return [edition.title, edition.summary, ...edition.marks, ...edition.blocks.flatMap(block => [
    block.heading ?? "",
    ...(block.kind === "prose" ? block.paragraphs : block.entries.flatMap(entry => [entry.label, entry.detail])),
  ])];
}

export const dossierDocuments: readonly DossierDocument[] = dossierSlugs.map((slug, index) => {
  const entry = source[slug];
  const id = `P-${String(entry.number).padStart(3, "0")}`;
  return {
    ...entry[lang], id, parentId: dossierId, slug, order: index + 1,
    status: entry.status ?? "draft", updatedAt: entry.updatedAt,
    searchText: [id, slug, ...editionText(entry.en), ...editionText(entry.zh)].join(" ").toLowerCase(),
  };
});

export const dossier = {
  id: dossierId,
  kind: "personal-dossier",
  title: t("个人综合档案", "Personal Dossier"),
  documents: dossierDocuments,
};

const legacySlugs: Record<string, DossierSlug> = {
  "AT-002": "education",
  "AT-003": "research-interests",
  "AT-004": "biography",
};

export function legacyDossierSlug(value: string | null | undefined): DossierSlug | undefined {
  return value && Object.hasOwn(legacySlugs, value.toUpperCase()) ? legacySlugs[value.toUpperCase()] : undefined;
}
