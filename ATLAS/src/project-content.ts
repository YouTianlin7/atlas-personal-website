import { t } from "./locale";

export type ProjectKind = "installation" | "animation" | "study" | "paper" | "software" | "experiment";
export type ProjectStatus = "released" | "prototype" | "concept" | "teaching";
export type ProjectView = "overview" | "method" | "results" | "resources" | "demo";

export type ProjectLink = { href: string; label: string; note?: string };
export type ProjectSection = { heading: string; paragraphs: string[] };
export type ProjectStructure = {
  kind: "structure";
  description: string;
  modules: { name: string; body: string }[];
};
export type ProjectObservation = {
  kind: "observation";
  description: string;
  fixed: number[];
  minimum: number;
  maximum: number;
  baseline: number;
  parameter: string;
};
export type Project = {
  slug: string;
  title: string;
  kind: ProjectKind;
  status: ProjectStatus;
  publication: "public" | "draft" | "private";
  isDemo?: true;
  medium?: string;
  exhibit?: { glyph: "fold" | "wave"; description: string } | { image: string; description: string };
  question?: string;
  summary: string;
  method?: ProjectSection;
  results?: ProjectSection;
  resources?: ProjectLink[];
  demos?: ProjectLink[];
  workbench?: ProjectStructure | ProjectObservation;
  related?: ProjectLink[];
};

// The paths are also used by the already-published work pages. Keep the entries
// in display order, and include only material intended for the public site.
export function publicProjects(): Project[] {
  return [
    {
      slug: "emergence", title: "Emergence", kind: "installation", status: "released", publication: "public",
      medium: "WebGL / GLSL", exhibit: { glyph: "fold", description: t("围绕共同轴线展开的方形薄片。", "Square planes folding around a common axis.") },
      question: t("同一个几何形体，如何在不同空间中呈现？", "How does a single geometry change across different rooms?"),
      summary: t("一件由六个空间组成的数字装置。每个空间以同一几何形体为起点，重新组织形体与观看视角。", "A digital installation across six rooms. Each room recasts the same geometry through a different composition and viewpoint."),
      method: { heading: t("折叠表面", "Folded surface"), paragraphs: [t("作品从围绕共同轴线的多个薄片出发。六个空间各有独立构图，观众沿章节依次浏览。", "The installation starts with a set of planes around a common axis. Each room has its own composition, and the chapter index lets visitors move between them.")] },
      resources: [{ href: "/works/emergence/", label: t("原作品页", "Original work page") }],
      demos: [{ href: "/emergence/", label: t("进入数字装置", "Enter the installation"), note: t("WebGL 现场渲染，有静态图形后备。", "Live WebGL rendering with a static graphic fallback.") }],
    },
    {
      slug: "migratory-clock", title: "The Migratory Clock", kind: "animation", status: "released", publication: "public",
      medium: "SVG / JavaScript", exhibit: { image: "/assets/observatory-room.jpg", description: t("观测室的拱窗外是山谷。", "Arched observatory windows overlooking a mountain valley.") },
      summary: t("黎明的观测室里，一座时钟让一群鸟飞离窗外。", "In an observatory at dawn, a clock sets a flock in flight."),
      method: { heading: t("交互动画", "Interactive animation"), paragraphs: [t("观测室构成固定布景，时钟与鸟群随时间推进。点击舞台或按键开始播放。", "The observatory provides a fixed setting as the clock and flock advance in time. Click the stage or press a key to begin.")] },
      resources: [{ href: "/works/clock/", label: t("原作品页", "Original work page") }],
      demos: [{ href: "/works/clock/prologue.html", label: t("播放动画", "Play the animation"), note: t("交互动画。", "Interactive animation.") }],
    },
    {
      slug: "phase-field", title: "Phase Field", kind: "study", status: "released", publication: "public",
      medium: "Canvas / Vector fields", exhibit: { glyph: "wave", description: t("由平行波形线条组成的曲面。", "A surface made from parallel wave traces.") },
      question: t("线条在场中会怎样运动？", "How do lines move through a field?"),
      summary: t("Flow 和 Resonance 是两组关于线条在场中运动的生成式研究。", "Flow and Resonance are two generative studies in how lines move through a field."),
      method: { heading: t("生成式绘制", "Generative drawing"), paragraphs: [t("两个实验都使用 Canvas 绘制。可以在原实验台上调整频率、振幅、密度和旋转，暂停绘制或导出当前画面。", "Both studies draw to Canvas. The original lab offers controls for frequency, amplitude, density and rotation, along with playback and image export.")] },
      resources: [{ href: "/works/phase-field/", label: t("原作品页", "Original work page") }],
      demos: [
        { href: "/lab/#flow", label: "Flow", note: t("实时 Canvas 绘制。", "Live Canvas drawing.") },
        { href: "/lab/#resonance", label: "Resonance", note: t("实时 Canvas 绘制。", "Live Canvas drawing.") },
      ],
    },
  ];
}
