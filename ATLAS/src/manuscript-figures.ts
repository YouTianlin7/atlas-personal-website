import { escapeHtml as esc } from "./html";
import { robot } from "./manuscript-robot";
import { lang, t } from "./locale";

// The plates illustrate the examples in the text. No series of market prices,
// company accounts or measured probabilities are implied by these drawings.
const brass = "#ac7c3d";
const paper = "#f3f2ec";
const repeat = (count: number, draw: (i: number) => string) =>
  Array.from({ length: count }, (_, i) => draw(i)).join("");
const pt = (x: number, y: number) => x.toFixed(2) + "," + y.toFixed(2);
const radial = (x: number, y: number, r: number, degrees: number) => {
  const a = degrees * Math.PI / 180;
  return pt(x + r * Math.cos(a), y + r * Math.sin(a));
};
const path = (d: string, attrs = "") => `<path d="${d}" ${attrs}/>`;
const faint = (d: string) => path(d, 'stroke-width=".7" opacity=".58"');
const dash = (d: string) => path(d, 'stroke-dasharray="3 5" opacity=".58" stroke-width=".9"');
const gold = (d: string) => path(d, `stroke="${brass}" stroke-width="1.25"`);
const trace = (d: string) => path(d, 'class="ms-trace" pathLength="1"');
const circle = (p: string, r: number, props = "") => {
  const [x,y] = p.split(",");
  return `<circle cx="${x}" cy="${y}" r="${r}" ${props}/>`;
};
const dot = (p: string, r = 2.4) => circle(p, r, 'fill="currentColor" stroke="none"');
const label = (x: number, y: number, text: string, size = 22, color = "currentColor") =>
  `<text x="${x}" y="${y}" text-anchor="middle" fill="${color}" stroke="none" font-size="${size}" font-style="italic">${esc(text)}</text>`;
const ticks = (x: number, y: number, r: number, n: number, step: number, start = 0, end = 360) =>
  faint(repeat(n, i => {
    const a = start + i * (end - start) / n;
    return "M" + radial(x, y, r, a) + "L" + radial(x, y, r + (i % step ? 3 : 9), a);
  }));

// Curved hatching gives the samples the same engraved quality as the planets.
// The two unobserved samples are deliberately left as empty outlines.
function sphere(p: string, r: number, tone = "currentColor") {
  const n = Math.round(r * 1.15);
  const stripes = repeat(n, i => {
    const k = (i + .5) / n * 2 - 1;
    const h = Math.sqrt(1 - k * k) * r;
    const x = k * r;
    return "M" + pt(x, -h) + "Q" + pt(x - h * h / r * .79, 0) + " " + pt(x, h);
  });
  return `<g transform="translate(${p}) rotate(51)" stroke="${tone}">
    ${circle("0,0",r,`fill="${paper}"`)}
    ${path(stripes,'stroke-width="1.04"')}
    ${path(repeat(n, i => {
      const k = (i + .5) / n * 1.52 - .76;
      const x = r * Math.sqrt(1 - k * k);
      return "M" + pt(x, r * k) + "Q" + pt(.81 * x, r * k * .91) + " " + pt(r * (.18 + .78 * k * k), r * k * .8);
    }), 'stroke-width=".69"')}
  </g>`;
}

function threshold() {
  const polar = (r: number, angle: number) => radial(235, 208, r, angle);
  const arc = (r: number, from: number, to: number) =>
    `M${polar(r, from)}A${r} ${r} 0 ${to-from > 180 ? 1 : 0} 1 ${polar(r, to)}`;
  const step = 360 / 11;
  const start = 7;
  const known = start + 8.5 * step;
  const end = start + 10.5 * step;
  // Expose the same four arc intervals to the travelling solar engraving.
  const rim = (r: number, a: number, b: number, attrs = 'stroke-width=".7" opacity=".58"') =>
    path(arc(r, a, b), `data-solar-rim="235 208 ${r} ${a} ${b}" ${attrs}`);
  const samples = repeat(11, i => {
    const a = start + i * step;
    const p = polar(144, a);
    return `<g class="ms-sample" data-pin>` + (i < 9
      ? sphere(p, 15.4)
      : circle(p, 17, `stroke="${brass}" fill="${paper}" stroke-width="1.5"`) +
        label(+p.split(",")[0], +p.split(",")[1]+7.5, "?", 25, brass)) + "</g>";
  });
  return dash("M17 208H154 M316 208H449 M235 7V157 M235 283V406") +
    rim(174,end,known+360) + rim(169,end,known+360) +
    ticks(235,208,174,220,10,start) +
    rim(144,known-9*step,known, 'class="ms-trace" pathLength="1"') +
    dash(arc(144,known,end)) +
    rim(111,-46,282) +
    faint(repeat(11, i => {
      const a = start + (i-.5)*step;
      return "M" + polar(103,a) + "L" + polar(184,a);
    })) +
    gold(arc(169,known,end) + arc(174,known,end) + arc(111,known,end)) +
    circle(polar(174,known),2.4,'data-pin fill="currentColor" stroke="none"') + dot(polar(174,end)) +
    gold("M" + polar(123,known) + "L" + polar(189,known)) +
    faint("M151 232h168 M172 235h126") +
    label(235,218,"K ≥ 10",45) +
    label(235,267,t("开课阈值","Threshold"),20,brass) +
    samples +
    gold(`M${polar(173,317)} q18 -28 60 -34 l26 0`) +
    label(398,42,t("两人待问","2 unknown"),21,brass) +
    path(`M${polar(171,133)} Q110 356 88 356 H36`) + dot(polar(171,133),2) +
    label(74,380,t("九人已确认","9 confirmed"),21);
}

function axis(y: number, x = 35, w = 406) {
  return path(`M${x} ${y}h${w}m-9 -3 9 3 -9 3`) +
    faint(repeat(61,i => `M${x + (w-15)*i/60} ${y}v${i%5 ? 3 : 7}`)) +
    label(x + w + 11, y + 6, "t");
}

function blocks() {
  // Areas, not diameters, encode the same total Q on both clocks.
  const r = 56;
  return dash("M78 52V365M396 52V365M240 31V387") +
    axis(177) + axis(359) +
    faint("M62 112H423M62 298H423") +
    circle("240,112", 68, 'opacity=".5" stroke-dasharray="1 4"') +
    ticks(240,112,69,96,12) +
    trace("M240 111V177") + dot("240,177") + sphere("240,112",r) +
    label(117,84,t("单笔","One trade"),22) + label(344,119,"Q",33,brass) +
    gold("M285 122Q305 128 324 115") +
    label(118,230,t("拆分成交","Split trades"),22) + label(322,235,"∑ qᵢ = Q",28,brass) +
    repeat(7,i => {
      const x = [86,134,178,225,279,352,397][i];
      const p = pt(x,298);
      return trace(`M${p}V359`) + dot(pt(x,359)) + sphere(p,r / Math.sqrt(7),brass);
    });
}

function settlement() {
  const windowAt = (x: number, y: number, scheduled: boolean) => {
    const ink = scheduled ? brass : "currentColor";
    return `<g stroke="${ink}">` + dash(`M${x-50} ${y-76}v96 M${x+50} ${y-76}v96`) +
      (scheduled ? faint(repeat(22, i => `M${x-49+i*4.5} ${y-46}l0 46`)) +
        gold(`M${x} ${y-82}v94 M${x-50} ${y-64}h100`) +
        circle(pt(x,y),8,`stroke-width="1.5" fill="${paper}"`) +
        circle(pt(x,y),4,`fill="${brass}"`) :
        dash(`M${x} ${y-71}v77`) + circle(pt(x,y),6,`fill="${paper}"`)) + "</g>";
  };
  return label(159,52,t("原时刻","Old hour"),24) + label(350,52,t("新时刻","New hour"),24) +
    axis(165,64,367) + axis(335,64,367) +
    label(51,133,t("调整前","Before"),21,brass) + label(51,302,t("调整后","After"),21,brass) +
    dash("M159 62V368 M350 62V368") +
    windowAt(159,165,true) + windowAt(350,165,false) +
    windowAt(159,335,false) + windowAt(350,335,true) +
    trace("M159 179 C155 264 352 227 350 321 M346 312L350 321 354 311") +
    label(251,386,t("四个观察窗口","Four observation windows"),21);
}

function ledger() {
  const sheet = (x: number, i: number) => {
    const r = i ? "R₂" : "R₁";
    return `<g transform="translate(${x} 64) skewY(${i ? -9 : 9})">` +
      faint("M7 198V-5H175V203 M-10 10H184 M-10 183H184") +
      trace("M0 0H182V194H0Z M15 71H166 M15 75H166 M15 110H166 M109 42V168") +
      label(90,36,i ? t("本期","Period II") : t("上期","Period I"),24) +
      faint(repeat(3,j => `M15 ${126+j*15}h${[66,40,52][j]} M154 ${126+j*15}h-${[23,34,26][j]}`)) +
      gold("M113 78H162V107H113Z") + label(58,100,t("营收","Revenue"),20) + label(137,100,r,22,brass) +
      "</g>";
  };
  return dash("M20 47L462 117 M21 117L460 47 M240 40V336 M20 253L460 323 M20 323L460 253") +
    sheet(43,0) + sheet(257,1) +
    gold("M180 196V295Q180 326 207 326H272Q394 326 394 227V151 M240 326V347") +
    dot("180,196",3) + dot("394,151",3) +
    label(240,377,"ΔR = R₂ − R₁",31);
}

export function waves(count: number) {
  return repeat(count, i => {
    const k = i / (count - 1);
    return path(`M34 ${107 + 207 * k} C208 ${-117 + 260 * k} 216 ${556 - 231 * k} 448 ${119 + 166 * k}`,
      `stroke-width="1.28" stroke="${i === 0 || i === count - 1 ? brass : "currentColor"}"`);
  });
}

const plates: Record<string, { draw: () => string; question: string; description: string }> = {
  commercialization: {
    draw: () => robot(lang === "zh"),
    question: t("新鲜感过去后，谁还会打开这台机器人？","A month after the first demo, who still turns the robot on?"),
    description: t("陪伴机器人的概念草图。购买者与使用者可能是不同的人。","A sketch of a companion robot. Its buyer and its everyday user may be different people."),
  },
  studentbench: {
    draw: threshold,
    question: t("再问一位同学，开课的决定会变吗？","Could one more answer change the decision?"),
    description: t("已有九人需要帮助，还有两人未问。十人是开课阈值。","Nine need help, two are still unknown. Ten is the threshold for a session."),
  },
  "market-microstructure": {
    draw: blocks,
    question: t("相同的买入量，分成多笔会有什么不同？","Does splitting a trade change its price impact?"),
    description: t("用圆的面积表示成交量。上下两组的总量相等。","Circle area represents volume. One trade and seven smaller trades have the same total volume."),
  },
  "funding-rates": {
    draw: settlement,
    question: t("结算时刻改变，成交高峰也会跟着移动吗？","If settlement moves, does trading move with it?"),
    description: t("在日程变更前后各保留原时刻和新时刻的窗口。金色标明当期的结算时刻。","Observe both hours under each schedule. Gold marks the scheduled payments."),
  },
  "financial-agent": {
    draw: ledger,
    question: t("营收增长的判断，能追溯到哪两个单元格？","Which two cells support a claim about revenue?"),
    description: t("两期财报的营收单元格连到营收差额算式。","Traces connect both revenue figures to the calculation of the change."),
  },
  "studies-in-motion": {
    draw: () => waves(24),
    question: t("线条靠得多近时，平面开始有了深度？","When do individual lines become a surface?"),
    description: t("一组逐渐变形的曲线折出曲面。","A family of curves folds into a surface."),
  },
};

export function studyQuestion(slug: string) {
  const question = esc(plates[slug]?.question ?? "");
  return lang === "zh" ? question.replace("，", "，<br>") : question;
}

export function plate(slug: string) {
  const figure = plates[slug];
  if (!figure) return "";
  return `<svg class="ms-plate" viewBox="0 0 480 420" role="img" aria-label="${esc(figure.description)}"
    fill="none" stroke="currentColor" stroke-width="1.1" stroke-linejoin="round" stroke-linecap="round">${figure.draw()}</svg>`;
}
