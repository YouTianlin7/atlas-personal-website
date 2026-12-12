/* The studies share a line mesh, sampled at a different surface for each plate. */
(() => {
  const TAU = Math.PI * 2;
  const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
  const mix = (a, b, x) => a + (b - a) * x;
  const ease = (a, b, x) => {
    const t = clamp((x - a) / (b - a));
    return t * t * (3 - 2 * t);
  };
  const hash = x => ((Math.sin(x * 197.952 + 729.68) * 43758.5453) % 1 + 1) % 1;

  const scenes = {
    0: { x: .515, y: .502, scale: 1, yaw: -.29, tilt: -.18, roll: -.52, ink: 1 },
    1: { x: .53, y: .501, scale: 1, yaw: .25, tilt: .07, roll: -.37, ink: .83 },
    5: { x: .5, y: .5, scale: .62, yaw: -.1, tilt: .26, roll: -.40, ink: .64 },
    6: { x: .5, y: .5, scale: .57, yaw: 0, tilt: 0, roll: 0, ink: 0 },
  };

  function sample(scene, u, v) {
    const s = 2 * v - 1;
    const a = .12 + (TAU - .25) * u;
    if (scene === 0) {
      const twist = 2.1 * a + .68;
      const radius = 1.19 + .19 * Math.sin(2 * a + .68) + .13 * Math.cos(3 * a) + .70 * s * Math.cos(twist);
      return [
        Math.cos(a) * radius * 1.17 + s * .17 * Math.sin(a * 2),
        Math.sin(a) * radius * .94 + .13 * Math.cos(3 * a),
        .61 * Math.sin(2 * a + .26) + .76 * s * Math.sin(twist) + .25 * s * s,
      ];
    }
    if (scene === 1) {
      const latitude = s * Math.PI / 2;
      const bell = Math.cos(latitude);
      const radius = (.13 + .94 * bell) * (1 + .075 * Math.sin(3 * a + 2 * s));
      return [
        radius * Math.cos(a) + .27 * s * s - .13 * s,
        1.32 * s + .16 * bell * Math.sin(2 * a + s),
        radius * Math.sin(a) + .19 * Math.sin(2 * s),
      ];
    }
    if (scene === 5) {
      const lat = s * Math.PI / 2;
      return [Math.cos(lat) * Math.cos(a), Math.sin(lat) * .95, Math.cos(lat) * Math.sin(a)];
    }
    return [0, 0, 0];
  }

  function buildGeometry(low) {
    const rows = low ? 51 : 117;
    const cols = low ? 88 : 169;
    const particles = low ? 540 : 2600;
    const base = rows * cols;
    const size = base + particles;
    const positions = Object.fromEntries(Object.keys(scenes).map(key => [key, new Float32Array(size * 3)]));
    const samples = Object.entries(positions).map(([key, buffer]) => [Number(key), buffer]);
    const meta = new Float32Array(size * 2);
    const indices = [];

    function write(i, u, v) {
      meta[i * 2] = v;
      meta[i * 2 + 1] = hash(i + 2);
      for (const [scene, buffer] of samples) buffer.set(sample(scene, u, v), i * 3);
    }

    for (let row = 0; row < rows; row++) {
      for (let col = 0; col < cols; col++) {
        const i = row * cols + col;
        write(i, col / (cols - 1), row / (rows - 1));
        if (col > 0) indices.push(i - 1, i);
        if (row > 0 && col % (low ? 19 : 24) === 0) indices.push(i - cols, i);
      }
    }
    for (let i = base; i < size; i++) write(i, hash(i), hash(i * .733 + 5));
    return { rows, cols, particles, base, positions, meta, indices: new Uint16Array(indices) };
  }

  const vertexSource = `
    attribute vec3 aFrom, aTo;
    attribute vec2 aMeta;
    uniform vec2 uViewport, uCenter;
    uniform vec3 uRotation, uPointer;
    uniform float uScale, uBlend, uGrowth, uTime, uInk, uPixel, uOpen, uLight;
    uniform mediump float uPoint;
    varying mediump float vOpacity;
    varying mediump vec3 vColor;

    vec3 rotate(vec3 p, vec3 a) {
      vec2 c = cos(a.xy), s = sin(a.xy);
      p.xz = mat2(c.x,s.x,-s.x,c.x) * p.xz;
      p.yz = mat2(c.y,s.y,-s.y,c.y) * p.yz;
      p.xy = mat2(cos(a.z),sin(a.z),-sin(a.z),cos(a.z)) * p.xy;
      return p;
    }

    void main() {
      vec3 p = mix(aFrom, aTo, uBlend);
      p.z += uOpen * sign(p.z) * (.28 + .38 * abs(p.z));
      p.xy += uOpen * .14 * sign(p.xy);
      p.z += (.057 * sin(p.x * 2.6 + p.y * 3.1 + uTime) +
         .025 * cos(p.y * 4.8 - p.x * 1.8 - uTime * .74)) * uGrowth;
      p = rotate(p, uRotation);
      p = mix(vec3(p.x * .36, 0., 0.), p, smoothstep(.29, .98, uGrowth));
      p *= smoothstep(.02, .43, uGrowth);
      float lens = 4.6 / (4.6 - p.z);
      vec2 xy = vec2(p.x,-p.y) * uScale * lens + uCenter;
      vec2 fromPointer = xy - uPointer.xy;
      float distanceFromPointer = length(fromPointer);
      float radius = 94.;
      float ripple = exp(-distanceFromPointer * distanceFromPointer / (radius * radius));
      float rippleWave = sin(distanceFromPointer * .045 - uTime * 3.7) * .45 + .55;
      xy += fromPointer / (distanceFromPointer + 10.) * ripple * rippleWave * uPointer.z * 23.;
      gl_Position = vec4(xy.x / uViewport.x * 2. - 1., 1. - xy.y / uViewport.y * 2., 0., 1.);

      // A moving, broad source and a narrow reflected strip define the metal relief.
      vec3 lightDirection = normalize(vec3(-.4 + .26 * sin(uTime * .52), -.64, .73));
      float side = clamp(dot(normalize(p + vec3(.02,.01,.07)), lightDirection) * .5 + .5, 0., 1.);
      float reflection = (p.z + p.x * .23 - p.y * .36 - .20 - sin(uTime * .52) * .19) * 3.2;
      float strip = exp(-reflection * reflection);
      float ridges = pow(.5 + .5 * sin(aMeta.x * 112. + p.x * .45), 6.);
      float lum = clamp(.21 + side * .38 + strip * .45 + ridges * .12 + ripple * uPointer.z * .16, 0., 1.);
      float lighting = mix(lum, .38 + lum * .56, uLight);
      vColor = mix(mix(vec3(.32,.34,.36), vec3(.985,.988,.99), lighting),
        mix(vec3(.48), vec3(.08), lighting), uLight);
      float reveal = smoothstep(0., .2, uGrowth) * mix(.025, 1., smoothstep(.30,.91,uGrowth));
      float alpha = (.11 + lighting * .51 + ridges * .09) * uInk * reveal;
      if (uPoint > .5) alpha *= (.34 + .65 * pow(aMeta.y, 2.)) * smoothstep(.40,.95,uGrowth);
      gl_PointSize = mix(.65, 1.85, pow(aMeta.y, 5.)) * uPixel;
      vOpacity = alpha;
    }`;

  const fragmentSource = `
    precision mediump float;
    uniform mediump float uPoint;
    varying mediump float vOpacity;
    varying mediump vec3 vColor;
    void main() {
      float shape = 1.;
      if (uPoint > .5) shape = 1. - smoothstep(.22, .5, length(gl_PointCoord - .5));
      gl_FragColor = vec4(vColor, shape * vOpacity);
    }`;

  function makeGL(canvas, initialGeometry) {
    const gl = canvas.getContext("webgl", { alpha: true, antialias: true, depth: false, powerPreference: "low-power" });
    if (!gl) return null;

    function compile(type, source) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
        const error = gl.getShaderInfoLog(shader);
        gl.deleteShader(shader);
        throw new Error(error);
      }
      return shader;
    }

    const program = gl.createProgram();
    const vertexShader = compile(gl.VERTEX_SHADER, vertexSource);
    const fragmentShader = compile(gl.FRAGMENT_SHADER, fragmentSource);
    gl.attachShader(program, vertexShader);
    gl.attachShader(program, fragmentShader);
    gl.linkProgram(program);
    gl.deleteShader(vertexShader);
    gl.deleteShader(fragmentShader);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));

    gl.useProgram(program);
    gl.enable(gl.BLEND);
    gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    const att = Object.fromEntries(["aFrom", "aTo", "aMeta"].map(name => [name, gl.getAttribLocation(program, name)]));
    const uni = Object.fromEntries([
      "uViewport", "uCenter", "uRotation", "uPointer", "uScale", "uBlend", "uGrowth", "uTime",
      "uInk", "uPoint", "uPixel", "uOpen", "uLight",
    ].map(name => [name, gl.getUniformLocation(program, name)]));
    let buffers = [];
    let geometry = initialGeometry;
    let index, meta, shapes;

    function data(target, array) {
      const buffer = gl.createBuffer();
      buffers.push(buffer);
      gl.bindBuffer(target, buffer);
      gl.bufferData(target, array, gl.STATIC_DRAW);
      return buffer;
    }

    function load(nextGeometry) {
      geometry = nextGeometry;
      buffers.forEach(buffer => gl.deleteBuffer(buffer));
      buffers = [];
      index = data(gl.ELEMENT_ARRAY_BUFFER, geometry.indices);
      meta = data(gl.ARRAY_BUFFER, geometry.meta);
      shapes = Object.fromEntries(Object.entries(geometry.positions).map(([scene, shape]) => [scene, data(gl.ARRAY_BUFFER, shape)]));
    }

    function attribute(location, buffer, count) {
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.enableVertexAttribArray(location);
      gl.vertexAttribPointer(location, count, gl.FLOAT, false, 0, 0);
    }

    load(geometry);
    return {
      load,
      resize() { gl.viewport(0, 0, canvas.width, canvas.height); },
      draw(p) {
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT);
        if (p.ink < .005 || p.growth < .03) return;
        attribute(att.aFrom, shapes[p.from], 3);
        attribute(att.aTo, shapes[p.to], 3);
        attribute(att.aMeta, meta, 2);
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, index);
        gl.uniform2f(uni.uViewport, p.w, p.h);
        gl.uniform2f(uni.uCenter, p.cx, p.cy);
        gl.uniform3f(uni.uRotation, p.yaw, p.tilt, p.roll);
        gl.uniform3f(uni.uPointer, p.px, p.py, p.force);
        gl.uniform1f(uni.uScale, p.scale);
        gl.uniform1f(uni.uBlend, p.blend);
        gl.uniform1f(uni.uGrowth, p.growth);
        gl.uniform1f(uni.uTime, p.time);
        gl.uniform1f(uni.uInk, p.ink);
        gl.uniform1f(uni.uPixel, p.dpr);
        gl.uniform1f(uni.uOpen, p.open);
        gl.uniform1f(uni.uLight, p.light);
        gl.uniform1f(uni.uPoint, 0);
        gl.drawElements(gl.LINES, geometry.indices.length, gl.UNSIGNED_SHORT, 0);
        gl.uniform1f(uni.uPoint, 1);
        gl.drawArrays(gl.POINTS, geometry.base, geometry.particles);
      },
    };
  }

  function makeCanvas(canvas, initialGeometry) {
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    let geometry = initialGeometry;
    let projected = new Float32Array((geometry.base + geometry.particles) * 3);
    return {
      load(next) {
        geometry = next;
        projected = new Float32Array((geometry.base + geometry.particles) * 3);
      },
      resize() {},
      draw(p) {
        ctx.setTransform(p.dpr, 0, 0, p.dpr, 0, 0);
        ctx.clearRect(0, 0, p.w, p.h);
        if (p.ink < .005 || p.growth < .03) return;
        const { positions, rows, cols, base, particles, meta } = geometry;
        const from = positions[p.from];
        const to = positions[p.to];
        const a = Math.cos(p.yaw), b = Math.sin(p.yaw);
        const c = Math.cos(p.tilt), d = Math.sin(p.tilt);
        const e = Math.cos(p.roll), f = Math.sin(p.roll);
        const unfolding = ease(.29, .98, p.growth);
        const expansion = ease(.02, .43, p.growth);
        const reveal = mix(.025, 1, ease(.30, .91, p.growth));
        for (let i = 0, j = 0; i < base + particles; i++, j += 3) {
          let x = mix(from[j], to[j], p.blend);
          let y = mix(from[j + 1], to[j + 1], p.blend);
          let z = mix(from[j + 2], to[j + 2], p.blend);
          x += p.open * .14 * Math.sign(x);
          y += p.open * .14 * Math.sign(y);
          z += p.open * Math.sign(z) * (.28 + .38 * Math.abs(z));
          z += .071 * Math.sin(x * 2.6 + y * 3.1 + p.time) * p.growth;
          const X = a * x - b * z;
          const Z = b * x + a * z;
          const Y = c * y - d * Z;
          z = (d * y + c * Z) * unfolding * expansion;
          const lens = 4.6 / (4.6 - z);
          x = p.cx + (e * X - f * Y) * mix(.36, 1, unfolding) * expansion * p.scale * lens;
          y = p.cy - (f * X + e * Y) * unfolding * expansion * p.scale * lens;
          const dx = x - p.px, dy = y - p.py;
          const dist2 = dx * dx + dy * dy;
          if (p.force > .01 && dist2 < 32000) {
            const distance = Math.sqrt(dist2);
            const push = Math.exp(-dist2 / 8836) * (.55 + .45 * Math.sin(distance * .045 - p.time * 3.7)) * p.force * 23 / (distance + 10);
            x += dx * push;
            y += dy * push;
          }
          projected[j] = x;
          projected[j + 1] = y;
          projected[j + 2] = z;
        }
        const tone = mix(230, 32, p.light);
        ctx.strokeStyle = ctx.fillStyle = `rgb(${tone},${tone},${tone})`;
        ctx.lineWidth = .65;
        for (let row = 0; row < rows; row++) {
          const start = row * cols * 3;
          const end = start + cols * 3;
          for (let j = start; j < end - 3; j += 18) {
            const z = projected[j + 2];
            const shine = Math.exp(-Math.pow((z - .17 - Math.sin(p.time * .52) * .19) * 2, 2));
            ctx.globalAlpha = clamp((.15 + .28 * shine + .11 * (z + .6)) * p.ink * reveal);
            ctx.beginPath();
            ctx.moveTo(projected[j], projected[j + 1]);
            const stop = Math.min(j + 18, end - 3);
            for (let k = j + 3; k <= stop; k += 3) ctx.lineTo(projected[k], projected[k + 1]);
            ctx.stroke();
          }
        }
        ctx.globalAlpha = .25 * p.ink * reveal;
        for (let i = base; i < base + particles; i++) {
          const j = i * 3;
          const width = .55 + Math.pow(meta[i * 2 + 1], 4) * .95;
          ctx.fillRect(projected[j], projected[j + 1], width, width);
        }
        ctx.globalAlpha = 1;
      },
    };
  }

  function create(glCanvas, fallbackCanvas, lowPower) {
    let low = lowPower;
    let geometry = buildGeometry(low);
    let target = glCanvas;
    let renderer = null;
    try {
      renderer = makeGL(glCanvas, geometry);
    } catch (error) {
      console.warn("EMERGENCE: switching to Canvas 2D.", error.message);
    }
    if (!renderer) useFallback();

    let width = 1;
    let height = 1;
    let dpr = 1;

    function useFallback() {
      glCanvas.hidden = true;
      target = fallbackCanvas;
      fallbackCanvas.hidden = false;
      low = true;
      geometry = buildGeometry(true);
      renderer = makeCanvas(fallbackCanvas, geometry);
    }

    function resize(w, h, lightweight) {
      width = w;
      height = h;
      const nextLow = lightweight || target === fallbackCanvas;
      if (low !== nextLow) {
        low = nextLow;
        geometry = buildGeometry(low);
        renderer?.load(geometry);
      }
      dpr = Math.min(devicePixelRatio || 1, low ? 1.25 : 1.75);
      target.width = Math.max(1, Math.round(width * dpr));
      target.height = Math.max(1, Math.round(height * dpr));
      renderer?.resize();
    }

    glCanvas.addEventListener("webglcontextlost", event => {
      event.preventDefault();
      useFallback();
      resize(width, height, true);
      window.dispatchEvent(new Event("emergence-renderer-change"));
    });

    return {
      resize,
      draw(state) {
        const from = Math.floor(state.progress);
        const to = from === 5 ? 6 : from;
        const blend = ease(.06, .94, state.progress - from);
        const room = field => mix(scenes[from][field], scenes[to][field], blend);
        const cx = width * mix(.5, room("x"), ease(.25, 1, state.growth));
        const cy = height * mix(.5, room("y"), ease(.15, .97, state.growth));
        const movement = state.reduced ? 0 : 1;
        const time = state.time;
        const quiet = mix(.58, 1, Math.abs(Math.cos(state.progress * Math.PI)));
        const grow = state.growth;
        const ink = room("ink") + state.open * .17;
        const scale = Math.min(width * .231, height * .303, 335) * room("scale");
        const canvasSpace = glCanvas.parentElement;
        canvasSpace.style.setProperty("--center-x", (cx / width * 100).toFixed(2) + "%");
        canvasSpace.style.setProperty("--center-y", (cy / height * 100).toFixed(2) + "%");
        canvasSpace.style.setProperty("--seed", (Math.max(.84 * ease(.09,.24,grow) * (1 - ease(.26,.64,grow)), ease(5.48,6,state.progress))).toFixed(3));

        renderer?.draw({
          w: width, h: height, dpr, from, to, blend, cx, cy, scale, ink, time, growth: grow,
          yaw: room("yaw") + movement * (Math.sin(time * .23) * .14 * quiet + state.tiltX * .105),
          tilt: room("tilt") + movement * (Math.cos(time * .26) * .115 * quiet - state.tiltY * .082),
          roll: room("roll") + movement * (Math.sin(time * .19) * .053),
          px: state.px, py: state.py, force: movement * state.force,
          open: state.open, light: state.light,
        });
      },
    };
  }

  window.EmergenceScene = { create, clamp, mix, ease };
})();
