export type Language = "zh" | "en";

function currentLanguage(): Language {
  if (typeof window === "undefined") return "en";
  const explicit = new URLSearchParams(location.search).get("lang");
  if (explicit === "zh" || explicit === "en") return explicit;
  try {
    return localStorage.getItem("you-language") === "zh" ? "zh" : "en";
  } catch {
    return "en";
  }
}

export const lang = currentLanguage();
export const t = (zh: string, en: string) => lang === "en" ? en : zh;

export function changeLanguage(next: Language, url: URL) {
  if (next === lang) return;
  try { localStorage.setItem("you-language", next); } catch {}
  url.searchParams.set("lang", next);
  url.searchParams.delete("freeze");
  url.searchParams.delete("time");
  location.assign(url.href);
}
