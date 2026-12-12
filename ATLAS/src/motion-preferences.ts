import { t } from "./locale.ts";
export type MotionKey =
  | "boot"
  | "selectionWave"
  | "idleWave"
  | "pointerParallax"
  | "dragMomentum"
  | "selectionTransition"
  | "detailTransition"
  | "modelDecryption"
  | "documentReveal"
  | "rollingText"
  | "rollingNumbers"
  | "surfaceTransitions"
  | "viewerNavigation"
  | "viewerModelTransition";

export type MotionPreferences = Record<MotionKey, boolean>;
export type MotionPreset = "full" | "reduced" | "custom";

export type StoredMotion = Partial<MotionPreferences> & {
  preset?: MotionPreset;
};

const motionGroups = {
  opening: t("开场", "Opening"),
  array: t("档案阵列", "Archive array"),
  detail: t("阅读", "Reading"),
  interface: t("界面", "Interface"),
  viewer: t("模型查看器", "Model viewer"),
};
export const MOTION_LABELS: Record<MotionKey, { title: string; group: keyof typeof motionGroups }> = {
  boot: { title: t("开场动画", "Opening sequence"), group: "opening" },
  selectionWave: { title: t("选中时的波纹", "Selection wave"), group: "array" },
  idleWave: { title: t("静止时的起伏", "Idle movement"), group: "array" },
  pointerParallax: { title: t("指针视差", "Pointer parallax"), group: "array" },
  dragMomentum: { title: t("拖动惯性", "Drag inertia"), group: "array" },
  selectionTransition: { title: t("选档移动", "Selection movement"), group: "array" },
  detailTransition: { title: t("抽取与归位", "Extraction and return"), group: "detail" },
  modelDecryption: { title: t("盖板显影", "Glass reveal"), group: "detail" },
  documentReveal: { title: t("正文显现", "Text reveal"), group: "detail" },
  rollingText: { title: t("文字滚动", "Rolling text"), group: "interface" },
  rollingNumbers: { title: t("数字滚动", "Rolling numbers"), group: "interface" },
  surfaceTransitions: { title: t("窗口过渡", "Window transitions"), group: "interface" },
  viewerNavigation: { title: t("镜头运动", "Camera movement"), group: "viewer" },
  viewerModelTransition: { title: t("模型装配", "Model assembly"), group: "viewer" },
};

const FULL: MotionPreferences = {
  boot: true,
  selectionWave: true,
  idleWave: true,
  pointerParallax: true,
  dragMomentum: true,
  selectionTransition: true,
  detailTransition: true,
  modelDecryption: true,
  documentReveal: true,
  rollingText: true,
  rollingNumbers: true,
  surfaceTransitions: true,
  viewerNavigation: true,
  viewerModelTransition: true,
};

const REDUCED: MotionPreferences = {
  boot: false,
  selectionWave: false,
  idleWave: false,
  pointerParallax: false,
  dragMomentum: false,
  selectionTransition: false,
  detailTransition: false,
  modelDecryption: false,
  documentReveal: false,
  rollingText: false,
  rollingNumbers: false,
  surfaceTransitions: false,
  viewerNavigation: false,
  viewerModelTransition: false,
};

export function fullMotion(): MotionPreferences {
  return { ...FULL };
}

export function reducedMotion(): MotionPreferences {
  return { ...REDUCED };
}

export function motionPresetFor(motion: MotionPreferences): MotionPreset {
  if (Object.values(motion).every(Boolean)) return "full";
  if (Object.values(motion).every((value) => !value)) return "reduced";
  return "custom";
}

export function createMotionPreferences(
  stored: StoredMotion | undefined,
  legacyReduced: boolean | undefined,
): MotionPreferences {
  const base =
    stored?.preset === "full"
      ? FULL
      : stored?.preset === "reduced"
        ? REDUCED
        : legacyReduced === true
          ? REDUCED
          : FULL;
  const result = { ...base };
  if (stored) {
    for (const key of Object.keys(FULL) as MotionKey[]) {
      if (typeof stored[key] === "boolean")
        result[key] = stored[key] as boolean;
    }
  }
  return result;
}

export function motionEnabled(motion: MotionPreferences, key: MotionKey) {
  return motion[key];
}

export function motionSummary(motion: MotionPreferences) {
  const count = Object.values(motion).filter(Boolean).length;
  return t(`已开启 ${count} 项动效`, `${count} motion effects on`);
}

export function motionSettingsMarkup(
  motion: MotionPreferences,
  preset?: MotionPreset,
) {
  const groups = [
    ...new Set(Object.values(MOTION_LABELS).map((entry) => entry.group)),
  ];
  const selected = preset ?? motionPresetFor(motion);
  const presetButton = (value: "full" | "reduced" | "custom", label: string) =>
    `<button type="button" data-action="motion-preset" data-preset="${value}" aria-pressed="${selected === value}"${value === "custom" ? " disabled" : ""}>${label}</button>`;
  return `<section id="motion-settings" class="motion-settings" aria-label="${t("动效设置", "Motion settings")}"><div class="motion-settings-head"><div><strong>${t("动效", "Motion")}</strong></div>${presetButton("full", t("完整", "Full"))}${presetButton("reduced", t("减少", "Reduced"))}${selected === "custom" ? presetButton("custom", t("自定义", "Custom")) : ""}</div><details class="motion-advanced"><summary>${t("单独调整动效", "Adjust individual effects")}</summary><div class="motion-groups">${groups
    .map(
      (group) =>
        `<fieldset><legend>${motionGroups[group]}</legend>${(
          Object.keys(MOTION_LABELS) as MotionKey[]
        )
          .filter((key) => MOTION_LABELS[key].group === group)
          .map((key) => {
            const item = MOTION_LABELS[key];
            return `<label class="motion-setting"><div><strong>${item.title}</strong></div><input type="checkbox" data-motion="${key}" ${motion[key] ? "checked" : ""}/><i class="toggle"></i></label>`;
          })
          .join("")}</fieldset>`,
    )
    .join("")}</div></details></section>`;
}
