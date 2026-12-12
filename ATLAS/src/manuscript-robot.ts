// The same engraving can appear on the index and in the margin. Keep the
// linework local to each group so that neither copy needs a mask or a clip id.
const paper = "#f3f2ec";
const brass = "#af8247";

function repeat(count: number, draw: (t: number, index: number) => string) {
  return Array.from({ length: count }, (_, i) => draw(i / (count - 1), i)).join("");
}

// Each band follows the shell between two cubic contours.
function hatch(n: number, first: number[], last: number[], width = .55) {
  const d = repeat(n, t => {
    const [x, y, ...controls] = first.map((a, i) => (a + (last[i] - a) * t).toFixed(1));
    return `M${x} ${y}C${controls.join(" ")}`;
  });
  return `<path stroke-width="${width}" d="${d}"/>`;
}

function fin(x: number, y: number, tilt: number, scale: number) {
  return `<g transform="translate(${x} ${y}) rotate(${tilt}) scale(${scale})">
    <path d="M-15 2C-19-26-14-61 1-64S23-38 17-11L12 3Z" fill="${paper}" stroke-width="1.7"/>
    <path d="M3-64C16-59 16-29 10-10L4 2M-11-16Q-13-24-11-36" stroke-width=".8"/>
    ${hatch(7,[13,-53,18,-41,17,-29,14,-16],[17,-41,19,-34,18,-25,17,-16],.48)}
    <path d="M-8-27C-9-41-4-55 1-54S9-41 5-27Q2-17-4-19Q-8-20-8-27Z" stroke-width=".85"/>
    <path d="M1-54C-5-49-6-27-4-19" stroke-width="1.35"/>
    ${hatch(12,[-3,-45,-1,-48,1,-49,5,-48],[-4,-23,-1,-25,1,-26,5,-27],.57)}
    <path d="M-15-9Q-2-17 17-9M-14-5Q-3-13 16-6M-14-1Q-3-9 13-2" stroke-width="1.3"/>
    <circle cx="1" cy="-13" r="1.65" fill="${brass}" stroke="none"/>
  </g>`;
}

function lens(x: number, y: number, scale: number) {
  return `<g transform="translate(${x} ${y}) scale(${scale} 1)" stroke="none">
    <ellipse rx="7.5" ry="12.2" fill="currentColor"/>
    <ellipse cx="-2.2" cy="-5.5" rx="2" ry="2.6" fill="${paper}"/>
    <path stroke="${paper}" stroke-width=".8" d="M2 9Q5 7 5.2 4"/>
    <path stroke="${brass}" stroke-width="1.5" d="M-8 20l-3 4m9-4-3 5m9-5-3 5"/>
  </g>`;
}

function hinge() {
  const divisions = repeat(36, (_, i) => {
    const a = i * Math.PI / 18;
    const mark = (r: number) => `${(.72 * r * Math.cos(a)).toFixed(1)} ${(r * Math.sin(a)).toFixed(1)}`;
    return `M${mark(30)}L${mark(i % 3 ? 28 : 26)}`;
  });
  return `<g transform="translate(327 166) rotate(7)">
    <ellipse cx="-5" cy="1" rx="32" ry="43" fill="${paper}" stroke-width="1.5"/>
    ${hatch(15,[-33,12,-30,20,-28,23,-22,27],[-7,43,-5,44,-2,44,2,43],.64)}
    <ellipse rx="30" ry="42" stroke-width="1.8" fill="${paper}"/>
    <ellipse rx="27.8" ry="39.5" stroke-width=".72"/>
    <ellipse rx="23.6" ry="33" stroke-width="1.15"/>
    <path d="${divisions}" stroke-width=".83"/>
    <path d="M-15-25A23.6 33 0 0 1 17-23" stroke="${brass}" stroke-width="2.3"/>
    <ellipse rx="16.5" ry="23.4" stroke-width=".86"/>
    <path d="M-10 18C-18 6-16-18-3-22" stroke-width="1.6"/>
    <ellipse rx="12.4" ry="17.3" stroke-width=".65"/>
    <ellipse rx="6.8" ry="9.5" stroke="${brass}" stroke-width="1.1"/>
    <ellipse rx="4" ry="5.8" fill="${brass}" stroke="none"/>
    <path d="M19-29A27.8 39.5 0 0 1 3 39" stroke-width="1.8"/>
    <path d="M-22-20L-18-18M21 21l-4-3M-14 30l3-5" stroke-width="2.2"/>
  </g>`;
}

function head() {
  return `<g transform="rotate(-7 232 158)">
    ${fin(167,96,-22,.85)}
    ${fin(277,92,22,1)}
    <ellipse cx="124" cy="145" rx="22" ry="34" fill="${paper}" stroke-width="1.65"/>
    <path d="M121 114Q105 126 107 149T122 176M119 118Q106 140 116 167" stroke-width=".8"/>
    <path d="M116 147C117 92 155 67 229 68C303 69 341 97 345 148C348 198 317 225 245 230C166 233 114 207 116 147Z" fill="${paper}" stroke-width="2"/>
    <g stroke-width=".72">
      <path d="M146 91C183 65 270 70 305 104M135 105Q162 75 217 79M148 95Q166 82 195 80"/>
      <path d="M249 69C290 80 311 116 311 159S288 218 265 228M261 72Q305 91 314 138M316 192Q306 215 281 225"/>
      <path d="M125 182C140 221 221 234 271 219M182 219Q220 230 252 225"/>
    </g>
    ${hatch(15,[273,79,294,91,308,113,312,130],[327,105,334,114,335,116,338,126],.48)}
    ${hatch(30,[205,219,207,222,210,226,214,228],[289,168,288,195,284,213,268,226],.57)}
    ${hatch(16,[272,226,280,221,295,205,295,181],[312,213,316,209,319,204,320,196],.63)}
    <path d="M122 143C125 108 146 90 193 94C250 98 282 121 280 164C278 205 254 220 205 214C154 208 119 189 122 143Z" stroke-width="1.7" fill="${paper}"/>
    <path d="M126 143C129 111 148 94 193 98C249 103 278 125 276 164C274 201 251 215 205 210C155 205 124 185 126 143Z" stroke-width=".87"/>
    <path d="M130 144C133 113 150 98 193 102C244 106 273 126 271 163C270 197 249 210 205 206C159 201 128 182 130 144Z" stroke-width=".92"/>
    <path d="M130 152C128 117 145 99 180 101M271 172C266 200 245 209 216 207" stroke-width="1.6"/>
    ${hatch(14,[134,124,138,117,142,113,151,108],[168,105,173,104,181,104,188,105],.48)}
    ${hatch(20,[215,204,220,204,223,202,225,201],[260,190,263,186,266,176,267,166],.5)}
    <ellipse cx="185" cy="91" rx="3.3" ry="2.2"/>
    <circle cx="185" cy="91" r="1" fill="currentColor"/>
    <path d="M141 136q6-18 21-20M143 124q4-6 10-8" stroke-width=".69" opacity=".57"/>
    ${lens(162,146,.92)}
    ${lens(230,151,1.08)}
    <path d="M181 164Q192 179 204 165" stroke-width="2.5"/>
    ${hinge()}
  </g>`;
}

function body() {
  return `<g>
    <path d="M184 227Q151 229 132 261C110 302 143 308 170 277L193 249Z" fill="${paper}" stroke-width="1.8"/>
    ${hatch(13,[128,278,129,285,132,290,139,292],[153,245,149,263,151,276,160,282],.65)}
    <path d="M140 254Q138 272 161 276M137 257Q137 276 159 280" stroke-width=".8"/>
    <path d="M165 313C149 316 144 336 156 344C166 351 208 354 211 341L211 317ZM246 327Q225 333 227 349C229 366 291 365 298 346Q303 334 292 317Z" fill="${paper}" stroke-width="1.75"/>
    <path d="M152 334Q161 347 206 342M153 337Q167 351 208 344M227 346C234 360 299 357 298 337M228 350C237 362 291 360 297 343" stroke-width="1.05"/>
    ${hatch(15,[255,337,257,339,259,346,259,351],[285,317,293,320,296,331,294,341])}
    ${hatch(11,[167,322,175,327,179,333,181,341],[193,326,200,331,201,333,203,342])}
    <path d="M179 217C155 257 145 302 175 324C202 345 275 349 301 319C320 296 303 241 282 211Z" fill="${paper}" stroke-width="1.9"/>
    ${hatch(14,[160,280,156,325,197,338,228,339],[171,297,187,330,233,327,246,312],.53)}
    ${hatch(21,[274,227,308,265,305,307,292,325],[240,244,268,262,272,312,238,339],.63)}
    <path d="M187 235C155 268 159 308 192 320C243 337 268 301 249 254M175 238Q216 264 293 237M179 228C200 242 248 246 293 229" stroke-width=".86"/>
    <path d="M173 234C193 249 259 253 294 233" stroke-width="1.3"/>
    ${hatch(34,[175,232,175,235,177,236,180,238],[232,216,253,219,272,225,292,229],.5)}
    <path d="M189 274C188 263 196 257 209 260Q222 264 221 278C221 290 215 296 204 294Q189 291 189 274Z" stroke-width="1.2"/>
    <ellipse cx="205" cy="277" rx="12.8" ry="14.8" transform="rotate(-24 205 277)" stroke-width=".7"/>
    <ellipse cx="205" cy="277" rx="8.5" ry="9.7" transform="rotate(-24 205 277)" stroke="${brass}" stroke-width="1.5"/>
    <path d="M202 277l6 1" stroke="${brass}" stroke-width="2.8"/>
    <path d="${repeat(9, t => `M${190+32*t} ${302+4*t*(2-t)}l1 5`)}" stroke-width="1.5"/>
    <g transform="translate(289 258) rotate(-30)">
      <path d="M-21 7C-19-20 12-29 23-8C37 18 28 70 11 72C-10 74-23 42-21 7Z" stroke-width="1.8" fill="${paper}"/>
      ${hatch(13,[23,-4,34,19,24,71,10,71],[16,8,17,44,6,63,-7,57],.66)}
      <path d="M-14 45Q6 58 26 45M-12 49Q8 62 25 49M11 40C18 27 21 9 14-10" stroke-width=".89"/>
      <ellipse cx="-1" cy="6" rx="18" ry="22" stroke-width="1.45" fill="${paper}"/>
      <ellipse cx="-2" cy="6" rx="14.3" ry="18.2" stroke-width=".75"/>
      <ellipse cx="-3" cy="6" rx="10" ry="12.7" stroke-width="1"/>
      <path d="M-13 6A10 12.7 0 0 1 7 6" stroke="${brass}" stroke-width="1.85"/>
      <circle cx="-3" cy="6" r="3"/>
      <path d="M-5 7l4-2"/>
    </g>
  </g>`;
}

export function robot(zh: boolean): string {
  return `<g stroke-linecap="round" stroke-linejoin="round">
    <g opacity=".43" stroke-width=".65">
      <path d="M234 24V395M63 162L406 120M64 320L396 376M89 379L402 307" stroke-dasharray="15 4 2 4"/>
      <ellipse cx="234" cy="153" rx="148" ry="90" transform="rotate(-7 234 153)"/>
      <circle cx="234" cy="153" r="124" stroke-dasharray="1 3"/>
      <ellipse cx="234" cy="347" rx="152" ry="40"/>
      <ellipse cx="234" cy="347" rx="143" ry="37" stroke-dasharray="4 4"/>
      <path d="M86 171V349M382 135V271M382 314V347M76 171h22m272-36h22M76 347h22m272 0h22"/>
      <path d="M324 66q47 28 55 68M95 185q8 20 24 33M129 376q45 14 92 14"/>
    </g>
    <g opacity=".56" stroke-width=".64">
      ${repeat(16,(_, i)=>`<ellipse cx="239" cy="349" rx="${121 - 3*i}" ry="${(24 - 1.2*i).toFixed(1)}"/>`)}
    </g>
    ${body()}
    ${head()}
    <g stroke="${brass}">
      <path d="M17 93H111L149 135M459 307H368L310 288"/>
      <path stroke-width=".92" d="M347 103Q383 139 360 184M359.5 178l.5 6 5-4"/>
      <circle cx="149" cy="135" r="2.6" fill="${brass}"/>
      <circle cx="310" cy="288" r="2.6" fill="${brass}"/>
    </g>
    <g fill="currentColor" stroke="none" text-anchor="middle" font-family='${zh ? "Songti SC, SimSun, serif" : "Cormorant, Cormorant Garamond, serif"}' font-style="${zh ? "normal" : "italic"}" font-size="${zh ? 19 : 21}">
      <text x="66" y="84">${zh ? "谁在用？" : "Who uses it?"}</text>
      <text x="414" y="298">${zh ? "谁付费？" : "Who pays?"}</text>
    </g>
  </g>`;
}
