import { t } from "./locale.ts";

export type MemoryText = { zh: string; en: string };

export type MemoryTime =
  | { precision: "day" | "month" | "year"; value: string }
  | { precision: "range"; label: MemoryText; start: string; end: string }
  | { precision: "approximate"; label: MemoryText; start?: string; end?: string }
  | { precision: "unknown" };

export type MemoryMedia =
  | { kind: "photo"; src: string; alt: MemoryText; caption: MemoryText }
  | { kind: "audio"; src: string; caption: MemoryText; transcript: MemoryText };

export interface MemoryReflection {
  id: string;
  written: MemoryTime;
  title?: MemoryText;
  body: readonly MemoryText[];
}

export interface MemoryRecord {
  id: string;
  title: MemoryText;
  excerpt?: MemoryText;
  publication: "public" | "draft" | "private";
  isDemo: boolean;
  occurred: MemoryTime;
  recorded?: MemoryTime;
  body?: readonly MemoryText[];
  media?: readonly MemoryMedia[];
  places?: readonly string[];
  periods?: readonly string[];
  topics?: readonly string[];
  reflections?: readonly MemoryReflection[];
  related?: readonly { id: string; reason: MemoryText }[];
  project?: { path: `/research/${string}`; reason: MemoryText };
}

export interface MemoryCollection {
  records: readonly MemoryRecord[];
  places: Readonly<Record<string, MemoryText>>;
  periods: Readonly<Record<string, MemoryText>>;
  topics: Readonly<Record<string, MemoryText>>;
}

/** Only approved public content and media belong in the site source. */
export const publicMemories: MemoryCollection & {
  records: readonly (MemoryRecord & { publication: "public"; isDemo: false })[];
} = { records: [], places: {}, periods: {}, topics: {} };

export const memoryText = (value: MemoryText) => t(value.zh, value.en);

export function memoryDate(moment: MemoryTime): string {
  switch (moment.precision) {
    case "unknown":
      return t("日期未记", "Date unrecorded");
    case "range":
    case "approximate":
      return memoryText(moment.label);
    default: {
      const [year, month, day] = moment.value.split("-").map(Number);
      if (!month) return t(`${year} 年`, String(year));
      const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
      return day
        ? t(`${year} 年 ${month} 月 ${day} 日`, `${months[month - 1]} ${day}, ${year}`)
        : t(`${year} 年 ${month} 月`, `${months[month - 1]} ${year}`);
    }
  }
}

const datePattern = /^\d{4}(?:-(?:0[1-9]|1[0-2])(?:-(?:0[1-9]|[12]\d|3[01]))?)?$/;
const idPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

function monthLength(year: number, month: number) {
  if (month === 2) return year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0) ? 29 : 28;
  return [4, 6, 9, 11].includes(month) ? 30 : 31;
}

function isDate(value: string) {
  if (!datePattern.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  return year > 0 && (!day || day <= monthLength(year, month));
}

function edge(value: string, last: boolean) {
  if (value.length === 4) return `${value}${last ? "-12-31" : "-01-01"}`;
  if (value.length === 10) return value;
  const [year, month] = value.split("-").map(Number);
  return `${value}-${last ? monthLength(year, month) : "01"}`;
}

export function memoryBounds(moment: MemoryTime): [string, string] | undefined {
  if (moment.precision === "unknown") return;
  if ("value" in moment) return [edge(moment.value, false), edge(moment.value, true)];
  if (moment.start && moment.end) return [edge(moment.start, false), edge(moment.end, true)];
}

export function matchesMemoryPeriod(record: MemoryRecord, period: string) {
  if (!period) return true;
  if (period === "unrecorded") return record.occurred.precision === "unknown";
  if (period === "approximate") return record.occurred.precision === "approximate" && !memoryBounds(record.occurred);
  if (record.periods?.includes(period)) return true;
  if (!isDate(period) || period.length === 10) return false;
  const bounds = memoryBounds(record.occurred);
  return Boolean(bounds && edge(period, true) >= bounds[0] && edge(period, false) <= bounds[1]);
}

function checkTime(moment: MemoryTime, context: string) {
  if ("value" in moment) {
    const length = { year: 4, month: 7, day: 10 }[moment.precision];
    if (!isDate(moment.value) || moment.value.length !== length)
      throw new Error(`Memory time has invalid precision (${context}).`);
  } else if (moment.precision !== "unknown") {
    if (Boolean(moment.start) !== Boolean(moment.end) || (moment.precision === "range" && !moment.start))
      throw new Error(`Memory time requires two boundaries (${context}).`);
    if (moment.start && moment.end && (!isDate(moment.start) || !isDate(moment.end) || edge(moment.start, false) > edge(moment.end, true)))
      throw new Error(`Memory time has an invalid range (${context}).`);
  }
}

export function prepareMemoryCollection(base: MemoryCollection, demos?: MemoryCollection): MemoryCollection {
  const places = { ...base.places, ...demos?.places };
  const periods = { ...base.periods, ...demos?.periods };
  const topics = { ...base.topics, ...demos?.topics };
  const records = [
    ...base.records.filter(record => record.publication === "public" && !record.isDemo),
    ...(demos?.records.filter(record => record.publication !== "private" && record.isDemo) ?? []),
  ];
  const duplicateIds = new Set<string>();
  const ids = new Set(records.map(record => record.id));
  for (const record of records) {
    if (!idPattern.test(record.id) || duplicateIds.has(record.id)) throw new Error(`Invalid memory ID ${record.id}.`);
    duplicateIds.add(record.id);
    if (!record.body?.length && !record.media?.length) throw new Error(`Empty memory record ${record.id}.`);
    checkTime(record.occurred, record.id);
    if (record.recorded) checkTime(record.recorded, record.id);
    const reflections = new Set<string>();
    for (const reflection of record.reflections ?? []) {
      if (!idPattern.test(reflection.id) || reflections.has(reflection.id) || !reflection.body.length)
        throw new Error(`Invalid reflection ${record.id}/${reflection.id}.`);
      reflections.add(reflection.id);
      checkTime(reflection.written, `${record.id}/${reflection.id}`);
    }
    for (const [keys, labels] of [[record.places, places], [record.periods, periods], [record.topics, topics]] as const) {
      if (keys?.some(key => !idPattern.test(key) || !Object.hasOwn(labels, key)))
        throw new Error(`Undefined memory label (${record.id}).`);
    }
    if (record.related?.some(related => !ids.has(related.id) || related.id === record.id))
      throw new Error(`Undefined or circular memory relation (${record.id}).`);
    for (const media of record.media ?? []) {
      const target = new URL(media.src, "https://memory.invalid");
      const demoData = record.isDemo && /^data:(?:image\/(?:png|webp|jpeg)|audio\/wav);base64,/.test(media.src);
      if (target.protocol !== "https:" && !demoData) throw new Error(`Unsupported memory media URL (${record.id}).`);
    }
  }
  records.sort((a, b) => {
    const startA = memoryBounds(a.occurred)?.[0] ?? "";
    const startB = memoryBounds(b.occurred)?.[0] ?? "";
    return startB.localeCompare(startA) || a.id.localeCompare(b.id);
  });
  return { records, places, periods, topics };
}
