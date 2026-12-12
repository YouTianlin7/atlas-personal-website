import { t } from "./locale";
import {
  matchingPreset,
  qualityPresets,
  type QualityPreset,
  type RenderQuality,
} from "./render-quality";
import { isWallpaper } from "./wallpaper";
import { escapeHtml } from "./html";

function choiceControl(attributes: string, label: string, value: string | number, choices: (readonly [string | number, string])[]) {
  if (isWallpaper) {
    const text = choices.find(([key]) => key === value)?.[1] ?? t("自定义", "Custom");
    return `<button type="button" ${attributes} class="quality-cycle" aria-label="${label}" title="${label}" value="${value}" data-quality-choices="${escapeHtml(JSON.stringify(choices))}"><span data-quality-label>${text}</span><span aria-hidden="true">↻</span></button>`;
  }
  return `<select ${attributes} aria-label="${label}">${choices.map(([key, text]) => `<option value="${key}" ${key === value ? "selected" : ""}>${text}</option>`).join("")}${value === "custom" ? `<option value="custom" disabled selected>${t("自定义","Custom")}</option>` : ""}</select>`;
}

if (isWallpaper) document.addEventListener("click", event => {
  const button = (event.target as Element).closest<HTMLButtonElement>("[data-quality-choices]");
  if (!button || button.disabled) return;
  const choices = JSON.parse(button.dataset.qualityChoices!) as [string | number, string][];
  const index = choices.findIndex(([value]) => String(value) === button.value);
  const [value, label] = choices[(index + 1) % choices.length];
  button.value = String(value);
  button.querySelector("[data-quality-label]")!.textContent = label;
  button.dispatchEvent(new Event("change", { bubbles: true }));
});

function select(
  quality: RenderQuality,
  key: keyof RenderQuality,
  label: string,
  choices: (readonly [string | number, string])[],
) {
  return `<label class="quality-control"><span>${label}</span>${choiceControl(`data-quality="${key}"`, label, quality[key], choices)}</label>`;
}
function range(
  quality: RenderQuality,
  key: "scale" | "depthOfField",
  label: string,
  min: number,
  max: number,
) {
  return `<label class="quality-control quality-range"><span>${label}</span><div><input type="range" data-quality="${key}" aria-label="${label}" min="${min}" max="${max}" step="5" value="${quality[key]}"/><output data-quality-output="${key}">${quality[key]}%</output></div></label>`;
}
export function qualityMarkup(quality: RenderQuality) {
  const preset = matchingPreset(quality);
  const presets: Record<QualityPreset, string> = {
    performance: t("省电", "Performance"), original: t("均衡", "Balanced"),
    high: t("高", "High"), ultra: t("电影", "Cinematic"),
  };
  const off = t("关闭", "Off");
  const factors = (values: number[]) => values.map(v => [v, `${v}×`] as const);
  const percentages = (values: number[]) => values.map(v => [v, `${100*v}%`] as const);
  return `<section class="quality-settings" aria-label="${t("画质设置", "Image quality settings")}">
    <div class="quality-heading"><h3>${t("画质", "Image quality")}</h3>${choiceControl('id="quality-preset"', t("画质预设", "Quality preset"), preset, (Object.keys(qualityPresets) as QualityPreset[]).map(key => [key, presets[key]]))}</div>
    <p class="quality-summary" id="quality-summary" aria-live="polite"></p>
    <details class="quality-advanced"><summary>${t("单独调整画质", "Adjust rendering details")}</summary><div class="quality-grid">
    ${range(quality, "scale", t("渲染比例", "Render scale"), 50, 200)}
    ${select(quality, "pixelRatio", t("像素密度", "Pixel density"), factors([1, 1.5, 2, 3]))}
    ${select(quality, "antialias", t("抗锯齿", "Antialiasing"), [["off", off], ["smaa", "SMAA"]])}
    ${select(quality, "anisotropy", t("纹理过滤", "Texture filtering"), factors([1, 2, 4, 8, 16]))}
    ${select(quality, "transmission", t("玻璃折射精度", "Refraction resolution"), percentages([0.25, 0.5, 0.75, 1]))}
    ${select(quality, "shadows", t("阴影分辨率", "Shadow resolution"), [[0, off], [1024, "1024"], [2048, "2048"], [4096, "4096"]])}
    ${select(quality, "aoSamples", t("环境遮蔽采样", "Occlusion samples"), [[0, off], [16, "16"], [32, "32"], [64, "64"]])}
    ${select(quality, "aoResolution", t("遮蔽分辨率", "Occlusion resolution"), percentages([0.5, 0.75, 1]))}
    ${range(quality, "depthOfField", t("景深", "Depth of field"), 0, 150)}
    </div></details>
  </section>`;
}

export function syncQualityUI(quality: RenderQuality) {
  const preset = document.querySelector<HTMLSelectElement | HTMLButtonElement>("#quality-preset");
  if (!preset) return;
  const value = matchingPreset(quality);
  if (preset instanceof HTMLSelectElement) {
    let custom = preset.querySelector<HTMLOptionElement>('option[value="custom"]');
    if (value === "custom" && !custom) {
      custom = new Option(t("自定义", "Custom"), "custom");
      custom.disabled = true;
      preset.add(custom);
    } else if (value !== "custom") {
      custom?.remove();
    }
  }
  preset.value = value;
  document
    .querySelectorAll<HTMLInputElement | HTMLSelectElement | HTMLButtonElement>("[data-quality]")
    .forEach((control) => {
      const key = control.dataset.quality as keyof RenderQuality;
      control.value = String(quality[key]);
      control.disabled = key === "aoResolution" && quality.aoSamples === 0;
    });
  document.querySelectorAll<HTMLButtonElement>("[data-quality-choices]").forEach(button => {
    const choices = JSON.parse(button.dataset.qualityChoices!) as [string | number, string][];
    button.querySelector("[data-quality-label]")!.textContent = choices.find(([value]) => String(value) === button.value)?.[1] ?? t("自定义", "Custom");
  });
  document
    .querySelectorAll<HTMLOutputElement>("[data-quality-output]")
    .forEach((output) => {
      output.value = `${quality[output.dataset.qualityOutput as keyof RenderQuality]}%`;
    });
}
