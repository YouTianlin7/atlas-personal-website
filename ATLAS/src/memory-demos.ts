import type { MemoryCollection } from "./memory-content.ts";
import courtyardImage from "./memory-demo-courtyard.jpg?inline";

// Development-only content. The waveform is a test tone, not a recording.
function testTone() {
  const sampleRate = 8000;
  const length = 4000;
  const bytes = new Uint8Array(44 + length);
  const header = new DataView(bytes.buffer);
  for (const [offset, label] of [[0, "RIFF"], [8, "WAVEfmt "], [36, "data"]] as const) {
    bytes.set([...label].map(character => character.charCodeAt(0)), offset);
  }
  header.setUint32(4, bytes.length - 8, true);
  header.setUint32(16, 16, true);
  header.setUint16(20, 1, true);
  header.setUint16(22, 1, true);
  header.setUint32(24, sampleRate, true);
  header.setUint32(28, sampleRate, true);
  header.setUint16(32, 1, true);
  header.setUint16(34, 8, true);
  header.setUint32(40, length, true);
  for (let index = 0; index < length; index += 1) {
    bytes[44 + index] = 128 + Math.round(34 * Math.sin(Math.PI * index / length) * Math.sin(2 * Math.PI * 392 * index / sampleRate));
  }
  return `data:audio/wav;base64,${btoa(String.fromCharCode(...bytes))}`;
}

export function memoryDemos(): MemoryCollection {
  const fixture = { publication: "draft", isDemo: true } as const;
  return {
    places: {
      "test-courtyard": { zh: "示意庭院", en: "Sample courtyard" },
      "test-reading-room": { zh: "示意阅览室", en: "Sample reading room" },
    },
    periods: { "test-season": { zh: "初秋（示意阶段）", en: "Early autumn (sample period)" } },
    topics: {
      "field-note": { zh: "观察笔记", en: "Field notes" },
      "sound-test": { zh: "声音", en: "Sound" },
      "annotations": { zh: "后记", en: "Annotations" },
    },
    records: [
      {
        ...fixture, id: "demo-memory-reflection",
        title: { zh: "光落在台阶上", en: "Light across the steps" },
        excerpt: { zh: "傍晚，光沿着台阶慢慢往下挪。", en: "At dusk, light moved slowly down the steps." },
        occurred: { precision: "day", value: "2024-10-12" },
        recorded: { precision: "day", value: "2024-10-13" },
        places: ["test-courtyard"], periods: ["test-season"], topics: ["field-note", "annotations"],
        body: [
          { zh: "傍晚，光从高处的开口落下来。先碰到扶手，然后沿着台阶慢慢往下挪。只有边缘很亮，地面剩下一半在阴影里。", en: "At dusk, sunlight entered through the opening overhead. It caught the handrail and then moved slowly down the steps. Only the edges were bright, with half the ground still in shadow." },
          { zh: "如果当时要停下一会儿，大概会在最后一级台阶旁。那处几乎没有风，望过去还能看到墙脚相交的位置。", en: "Anyone pausing there might have chosen the last step. There was barely any wind, and you could still see where the two walls met." },
          { zh: "这是一则虚构的演示原文。发生日期、写下日期和补注日期分别记录，阅读器可以据此提供独立的入口。", en: "This is a fictional sample. The date of the event, the date of the original note, and the dates of the reflections are stored separately and each has a place in the reader." },
          { zh: "后来还可以补写当天漏掉的细节。比如透过开口能看到的那片天空，以及太阳照不到的时候，楼梯是什么样子。", en: "A later note could describe details missing from the first account: the patch of sky through the opening, or the same stairs after the sun had moved on." },
          { zh: "如果在其他时间回到同一个地方，可以留下另一条记录。庭院中的两条记录使用同一个地点编号，各自保留自己的时间和正文。", en: "A return to the same place can become a separate entry. The two courtyard notes use the same place ID and retain their individual dates and texts." },
          { zh: "到天色暗下来，台阶上的线条很难分辨，只有扶手上还剩一小段亮色。", en: "As it grew dark the lines on the steps grew difficult to distinguish, and one short strip of the handrail was still lit." },
          { zh: "原文到这里结束。在页面下面可以查看其他同地点记录，或者返回时间庭院。", en: "The original note ends here. From here you can see other entries from the same place or return to the courtyard." },
        ],
        reflections: [
          {
            id: "first-return", written: { precision: "month", value: "2025-02" },
            title: { zh: "记下的是停留", en: "A note about pausing" },
            body: [{ zh: "回看时最先想起的不是光的形状，而是停在最后一级台阶旁的那一会儿。原文里几乎没有写这件事。", en: "What comes back first is the pause beside the last step. There is barely a word about that in the original." }],
          },
          {
            id: "second-return", written: { precision: "day", value: "2026-10-12" },
            title: { zh: "两次经过", en: "Two visits" },
            body: [{ zh: "另一条记录提到雨后的台阶。把两篇排在一起读，可以看到同一处地方有两种完全不同的光线。", en: "The other entry describes the steps after rain. The two notes preserve very different kinds of light in the same place." }],
          },
        ],
        related: [{ id: "demo-memory-place", reason: { zh: "同一地点的另一则观察", en: "Another observation from the same place" } }],
      },
      {
        ...fixture, id: "demo-memory-place",
        title: { zh: "雨后的回廊", en: "The passage after rain" },
        excerpt: { zh: "积水把灰白的墙映进地面。", en: "The wet stone reflected the pale walls." },
        occurred: { precision: "day", value: "2024-10-06" },
        places: ["test-courtyard"], periods: ["test-season"], topics: ["field-note"],
        body: [{ zh: "一段虚构的地点记录。雨在进回廊之前停了。墙边的石板还湿着，入口是整条回廊最亮的地方。", en: "A fictional entry for a shared place. The rain ended before reaching the passage. The stones by the wall were still wet, and the entrance was the brightest part of the corridor." }],
        related: [{ id: "demo-memory-reflection", reason: { zh: "同一庭院的晴日记录", en: "A courtyard entry from a clear day" } }],
      },
      {
        ...fixture, id: "demo-memory-text",
        title: { zh: "合上书之前", en: "Before closing the book" },
        excerpt: { zh: "给没读完的半页留一个折角。", en: "A folded corner for the half-page left unread." },
        occurred: { precision: "month", value: "2024-10" },
        places: ["test-reading-room"], topics: ["field-note"],
        body: [{ zh: "一段没有图片和录音的虚构记录。给没读完的半页留一个折角。窗外有人拖动椅子，阅览室准备关门了。", en: "A fictional note without photos or audio. A folded corner marked the half-page left unread. A chair scraped beyond the window as the reading room got ready to close." }],
      },
      {
        ...fixture, id: "demo-memory-audio",
        title: { zh: "片段里的声音", en: "A short sound" },
        excerpt: { zh: "半秒测试音，可手动播放。", en: "A half-second tone with manual playback." },
        occurred: { precision: "range", start: "2024-09-10", end: "2024-09-14", label: { zh: "2024 年 9 月 10—14 日", en: "Sep 10–14, 2024" } },
        topics: ["sound-test"],
        media: [{
          kind: "audio", src: testTone(), caption: { zh: "合成测试音 · 时长 0.5 秒", en: "Synthetic test tone · 0.5 seconds" },
          transcript: { zh: "一个由弱到强、再逐渐消失的单音。", en: "One note rises from silence and fades again." },
        }],
      },
      {
        ...fixture, id: "demo-memory-photo",
        title: { zh: "开口的光线", en: "Light through an opening" },
        excerpt: { zh: "庭院画面，用于检查图片查看。", en: "A courtyard rendering for testing the image viewer." },
        occurred: { precision: "month", value: "2024-08" },
        topics: ["field-note"],
        media: [{
          kind: "photo", src: courtyardImage,
          alt: { zh: "一道阳光落在三扇开口前的浅色石地上", en: "Sunlight falls on pale stone before three openings" },
          caption: { zh: "时间庭院的示意渲染图", en: "Sample rendering of the Time Courtyard" },
        }],
      },
      {
        ...fixture, id: "demo-memory-approximate",
        title: { zh: "夏末的一页", en: "A page from late summer" },
        excerpt: { zh: "只记得天气刚刚转凉。", en: "Only the first cool air is remembered." },
        occurred: { precision: "approximate", label: { zh: "某年夏末，约略", en: "Late summer, year uncertain" } },
        topics: ["field-note"],
        body: [{ zh: "这段虚构片段的发生时间只有约略描述，没有可确认的年份或日期，目录把它放在约略时间一组。", en: "The date of this fictional note is approximate. No date or year is known, so the index keeps it with entries that have approximate dates." }],
      },
      {
        ...fixture, id: "demo-memory-undated",
        title: { zh: "无日期的字条", en: "An undated note" },
        occurred: { precision: "unknown" },
        body: [{ zh: "这是一段用来检查空日期显示的演示文字。", en: "This sample note demonstrates the display of an unknown date." }],
      },
    ],
  };
}
