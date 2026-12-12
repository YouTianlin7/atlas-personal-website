import { fields, type Field } from "../content/manuscripts/catalog";
import { escapeHtml } from "./html";

// Shared by the moving strokes and the stationary ink underneath. Only
// transfer a line after its two ends have come to rest on the paper.
export function registrationAt(progress: number) {
  const settle = (a: number, b: number) => {
    const t = Math.min(1, Math.max(0, (progress - a) / (b - a)));
    return t * t * (3 - 2 * t);
  };
  return { dial: settle(.66, .728), rules: settle(.79, .84) };
}

// Pen guides in the 100-unit Pinyon Script em square. The same paths lift
// out of the letters as fine strokes on the return to the archive.
const studies = "M62 15 C4 4 9 73 79 35 C123 -4 96 -9 58 51 Q22 110 0 90 M102 41 L63 98 L128 59 L87 99 L155 62 L112 102 L196 15 L130 91 Q133 107 181 65 L164 102 L224 61 L189 99 Q236 105 249 57 L218 94 Q236 108 268 78";
const guides: Record<Field, { width: number; paths: [number, string][] }> = {
  statistics: {
    width: 1228, paths: [
      [0, "M0 94 Q16 111 94 23 L44 103 L124 23 L64 99 Q72 111 126 62 L85 100 L144 62 L109 96 L179 39 L130 103 L210 16 L151 96 L201 66 L176 104 L232 62 L205 102 L276 62 L234 99 L295 65 L265 101 L331 64 L286 100 L349 66 L317 103 L386 43 L340 101 L397 48 L361 100 Q391 101 412 63 L392 96 L460 64 L420 102 L477 61 L440 100 L516 20 L457 99 L492 83"],
      [510, "M73 44 Q22 106 26 70 C30 34 48 80 23 99 Q53 102 73 83"],
      [612, "M65 15 C2 5 10 69 77 37 C120 0 95 -4 57 53 Q23 107 0 94 M106 39 L64 99 L132 62 L93 98 L151 69 L108 100 L167 40 L130 100 L184 48 L152 98 L202 60 L172 100 L234 43 L200 103 L250 48 L208 103 L281 66 L251 98 L309 68 L272 99 L334 60 L290 104 L375 17 L318 99 L354 83"],
      [974, studies],
    ],
  },
  economics: {
    width: 610, paths: [
      [0, "M6 38 C38 94 102 19 55 30 C4 42 57 73 40 64 C-8 43 -10 116 32 96 C67 75 4 55 18 115 M86 63 Q27 89 58 99 Q96 105 113 69 L85 98 L110 94 L149 61 L115 98 L170 63 L147 101 L203 65 L171 98 L200 92 L246 59 L208 101 L260 65 L235 101 L274 64 L258 101 L307 48 L275 101 L330 61 L296 101 L342 84"],
      [355, studies],
    ],
  },
  computation: {
    width: 791, paths: [
      [0, "M54 26 C-9 24 11 91 82 43 Q96 4 41 48 C0 79 16 132 58 87 C72 48 13 83 30 120 M96 64 L63 98 L93 92 L128 63 L98 100 L146 65 L120 98 L169 66 L140 100 L207 47 L147 120 L205 68 L181 100 L232 64 L209 101 L257 62 L231 99 L290 41 L248 103 L313 62 L270 100 L331 62 L301 100 L355 41 L319 102 L381 46 L342 97 L397 64 L367 101 L398 91 L432 63 L400 100 L450 65 L425 101 L479 66 L446 102 L495 67 L466 100 L545 18 L486 97 L520 81"],
      [537, studies],
    ],
  },
  venture: {
    width: 685, paths: [
      [0, "M9 33 C38 17 42 41 13 50 L58 30 L0 103 Q116 32 82 25 Q61 34 76 63 M79 62 L49 99 L110 62 L80 101 L130 63 L107 102 L168 45 L134 102 L179 63 L150 103 L202 64 L178 103 L221 57 L204 102 L268 66 L230 100 L274 79"],
      [288, "M110 20 C98 50 32 18 26 50 Q26 70 70 38 L9 96 L1 89 L60 64 L99 49 L55 105 L114 65 L84 100 L169 20 L112 101 L171 65 L131 104 L211 21 L154 102 L194 80"],
      [494, "M42 46 C9 83 -7 8 81 37 L0 97 L84 30 L49 99 Q136 8 141 35 L95 98 L80 92 L146 66 L119 99 L168 38 L126 101 L172 64 L142 100 L185 59 L160 100 L205 84"],
    ],
  },
};

export function lettering(field: Field) {
  const { width, paths } = guides[field];
  const id = 'ms-writing-' + field;
  const title = escapeHtml(fields[field].title).replace("&amp;", '<tspan font-family="Cormorant" font-style="italic" font-size="75">&amp;</tspan>');
  return `<svg class="ms-script" aria-hidden="true" viewBox="0 0 ${width} 122" style="width:${width / 100}em">
    <defs><mask id="${id}" maskUnits="userSpaceOnUse" x="-40" y="-25" width="${width + 100}" height="184">
      <g fill="none" stroke="white" stroke-width="52" stroke-linecap="round" stroke-linejoin="round">
        ${paths.map(([x, path]) => `<path data-pen transform="translate(${x} 0)" pathLength="1" stroke-dasharray="1" d="${path}"/>`).join("")}
      </g>
    </mask></defs>
    <text fill="currentColor" font-size="100" y="100" textLength="${width}" lengthAdjust="spacingAndGlyphs" data-mask="url(#${id})">${title}</text>
  </svg>`;
}

