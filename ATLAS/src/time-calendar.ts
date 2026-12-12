import type { Language } from "./locale.ts";

export type TimeLayer = "day" | "month" | "year";

export const TAU = 2 * Math.PI;
export const REFERENCE_TIME = 0;

/** Unwrap the difference between adjacent atan2 samples. */
export function turnDelta(previous: number, next: number) {
  const delta = next - previous;
  if (delta > Math.PI) return delta - TAU;
  if (delta < -Math.PI) return delta + TAU;
  return delta;
}

const rotationSpan = { day: 12, month: 6, year: 4 } as const;
const normalMonthLengths = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31] as const;
const chineseDigits = "〇一二三四五六七八九";
const englishMonths = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
] as const;

// Ordinals count days from March of year zero in the proleptic Gregorian
// calendar. Starting in March puts the leap day at the end of each year.
function gregorianOrdinal(year: number, monthIndex: number, day: number): number {
  const marchYear = monthIndex < 2 ? year - 1 : year;
  const era = Math.floor(marchYear / 400);
  const yearOfEra = marchYear - era * 400;
  const marchMonth = monthIndex < 2 ? monthIndex + 10 : monthIndex - 2;
  const dayOfYear = Math.floor((153 * marchMonth + 2) / 5) + day - 1;
  return era * 146097 + yearOfEra * 365 + Math.floor(yearOfEra / 4) -
    Math.floor(yearOfEra / 100) + dayOfYear;
}

function gregorianDate(ordinal: number) {
  const era = Math.floor(ordinal / 146097);
  const dayOfEra = ordinal - era * 146097;
  const yearOfEra = Math.floor((dayOfEra - Math.floor(dayOfEra / 1460) +
    Math.floor(dayOfEra / 36524) - Math.floor(dayOfEra / 146096)) / 365);
  const dayOfYear = dayOfEra - (365 * yearOfEra + Math.floor(yearOfEra / 4) -
    Math.floor(yearOfEra / 100));
  const marchMonth = Math.floor((5 * dayOfYear + 2) / 153);
  const day = dayOfYear - Math.floor((153 * marchMonth + 2) / 5) + 1;
  const monthIndex = marchMonth < 10 ? marchMonth + 2 : marchMonth - 10;
  const year = era * 400 + yearOfEra + (monthIndex < 2 ? 1 : 0);
  return { year, monthIndex, day };
}

const baseOrdinal = gregorianOrdinal(2026, 11, 11);

/** Time in days from 2026-12-11. Month indices start at zero. */
export function timeAtDate(year: number, monthIndex: number, day: number): number {
  return gregorianOrdinal(year, monthIndex, day) - baseOrdinal;
}

function daysInYear(year: number): number {
  const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  return leap ? 366 : 365;
}

function daysInMonth(year: number, monthIndex: number): number {
  return monthIndex === 1 && daysInYear(year) === 366 ? 29 : normalMonthLengths[monthIndex];
}

/** Unwrapped rotations at the exact fractional time of the pointer. */
export function cyclesAt(layer: TimeLayer, time: number): number {
  if (layer === "day") return time / rotationSpan.day;
  const { year, monthIndex } = gregorianDate(baseOrdinal + Math.floor(time));
  if (layer === "month") {
    const elapsed = time - timeAtDate(year, monthIndex, 1);
    return (year * 12 + monthIndex + elapsed / daysInMonth(year, monthIndex)) / rotationSpan.month;
  }
  const elapsed = time - timeAtDate(year, 0, 1);
  return (year + elapsed / daysInYear(year)) / rotationSpan.year;
}

export function timeAtCycles(layer: TimeLayer, cycles: number): number {
  if (layer === "day") return cycles * rotationSpan.day;
  if (layer === "month") {
    const months = cycles * rotationSpan.month;
    const monthOrdinal = Math.floor(months);
    const year = Math.floor(monthOrdinal / 12);
    const monthIndex = monthOrdinal - year * 12;
    return timeAtDate(year, monthIndex, 1) + (months - monthOrdinal) * daysInMonth(year, monthIndex);
  }
  const years = cycles * rotationSpan.year;
  const year = Math.floor(years);
  return timeAtDate(year, 0, 1) + (years - year) * daysInYear(year);
}

const referenceCycles = {
  day: cyclesAt("day", REFERENCE_TIME),
  month: cyclesAt("month", REFERENCE_TIME),
  year: cyclesAt("year", REFERENCE_TIME),
};

export function angleAt(layer: TimeLayer, time: number): number {
  return TAU * (cyclesAt(layer, time) - referenceCycles[layer]);
}

export function keyboardStep(layer: TimeLayer, time: number, direction: -1 | 1): number {
  if (layer === "day") return time + direction;
  return timeAtCycles(layer, cyclesAt(layer, time) + direction / rotationSpan[layer]);
}

function chineseNumber(value: number): string {
  if (value < 10) return chineseDigits[value];
  const tens = Math.floor(value / 10);
  const units = value % 10;
  return (tens === 1 ? "" : chineseDigits[tens]) + "十" + (units ? chineseDigits[units] : "");
}

function isoYear(year: number): string {
  if (year >= 0 && year <= 9999) return String(year).padStart(4, "0");
  return (year < 0 ? "-" : "+") + String(Math.abs(year)).padStart(6, "0");
}

function dateLabel(year: number, monthIndex: number, day: number, language: Language) {
  if (language === "en") return `${day} ${englishMonths[monthIndex]} ${year}`;
  const chineseYear = (year < 0 ? "负" : "") + String(Math.abs(year)).split("")
    .map(digit => chineseDigits[Number(digit)]).join("");
  return `${chineseYear}年　${chineseNumber(monthIndex + 1)}月　${chineseNumber(day)}日`;
}

/** The visible date and future content key share the same rounded ordinal. */
export function dateAt(time: number, language: Language = "zh") {
  const ordinal = Math.floor(time + 0.5);
  const { year, monthIndex, day } = gregorianDate(baseOrdinal + ordinal);
  const month = monthIndex + 1;
  const key = `${isoYear(year)}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  const label = dateLabel(year, monthIndex, day, language);
  return { key, label, ordinal, year, monthIndex, day };
}
