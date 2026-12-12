import { t } from "./locale";
import type { AudioPreferences } from "./audio";

export function audioSettingsMarkup(prefs: AudioPreferences) {
  const volume = Math.round(prefs.soundVolume * 100);
  return `<div class="audio-settings"><div class="audio-setting">
    <label class="audio-toggle"><div><strong>${t("操作音效", "Interface sounds")}</strong></div><input type="checkbox" data-pref="sound" ${prefs.sound ? "checked" : ""}/><i class="toggle"></i></label>
    <label class="audio-volume"><span>${t("音量", "Volume")}</span><input aria-label="${t("音效音量", "Sound volume")}" data-volume="soundVolume" type="range" min="0" max="100" step="1" value="${volume}"/><output>${volume}%</output></label>
  </div></div>`;
}
