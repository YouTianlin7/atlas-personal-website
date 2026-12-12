(() => {
  "use strict";

  const TAU = 2 * Math.PI;
  const { sin, cos, sqrt, floor, abs } = Math;
  const mix = (a, b, t) => a + (b - a) * t;
  const limit = (value, min, max) => Math.max(min, Math.min(max, value));
  const sample = seed => {
    const value = sin(seed * 127.1 + 31.17) * 43758.5453;
    return value - floor(value);
  };

  // Every study paints in the same normalized space and shares the same camera.
  function gallery(ctx, settings, time, pointer, delta) {
    const frequency = mix(.43, 2.75, settings.frequency);
    const amplitude = mix(.22, 1.55, settings.amplitude);
    const density = settings.density * settings.quality;
    const roll = settings.rotation;
    const cosRoll = cos(roll);
    const sinRoll = sin(roll);
    const count = (low, high) => Math.round(mix(low, high, density));
    const yaw = pointer.x * .17;
    const pitch = pointer.y * .15;
    let lastTilt, lastTurn, cosAngle, sinAngle, cosSlope, sinSlope;
    const project = (x, y, z, tilt = 0, turn = 0) => {
      if (tilt !== lastTilt || turn !== lastTurn) {
        cosAngle = cos(turn + yaw);
        sinAngle = sin(turn + yaw);
        cosSlope = cos(tilt + pitch);
        sinSlope = sin(tilt + pitch);
        lastTilt = tilt;
        lastTurn = turn;
      }
      const viewX = x * cosAngle + z * sinAngle;
      const behind = z * cosAngle - x * sinAngle;
      const viewY = y * cosSlope - behind * sinSlope;
      const depth = y * sinSlope + behind * cosSlope;
      const perspective = 1 / (1 - depth * .17);
      return [
        (viewX * cosRoll - viewY * sinRoll) * perspective,
        (viewX * sinRoll + viewY * cosRoll) * perspective,
        depth
      ];
    };
    const paths = (points, light = .27, weight = 1, fill = 0) => {
      if (points.length < 2) return;
      ctx.beginPath();
      ctx.moveTo(points[0][0], points[0][1]);
      for (let i = 1; i < points.length; i++) ctx.lineTo(points[i][0], points[i][1]);
      if (fill) {
        ctx.fillStyle = `rgba(211,207,195,${fill})`;
        ctx.fill();
      }
      if (light <= 0) return;
      ctx.strokeStyle = `rgba(236,232,221,${limit(light, 0, 1)})`;
      ctx.lineWidth = settings.pixel * weight;
      ctx.stroke();
    };
    const point = ([x, y], light = .75, size = 1.4) => {
      ctx.fillStyle = `rgba(243,239,228,${limit(light, 0, 1)})`;
      ctx.beginPath();
      ctx.arc(x, y, settings.pixel * size, 0, TAU);
      ctx.fill();
    };
    return { time, pointer, delta, frequency, amplitude, count, project, paths, point };
  }

  function drawOrigin({ time, frequency, amplitude, count, project, paths, point, pointer }) {
    const phase = time * .13;
    const ring = (u, v) => {
      const harmonic = mix(sin(u + phase), sin(u * 4 + phase), frequency / 2.75);
      const bend = u * 1.5 + .66 * sin(u * 2 - phase) + .23 * harmonic;
      const edge = .24 + .11 * cos(3 * u + .65);
      const width = v * edge * amplitude;
      const radial = .72 + .14 * cos(3 * u - .5) + width * cos(bend);
      const depth = .16 * sin(2 * u + .37) + width * sin(bend);
      const disturbance = .045 * sin(8 * u + abs(v) * 1.3 - phase) * pointer.energy;
      return project(radial * cos(u), radial * sin(u), depth + disturbance, -.25, -.27 + .13 * sin(phase));
    };
    const ribs = count(42, 190);
    for (let i = 0; i < ribs; i++) {
      const u = TAU * i / ribs;
      const line = Array.from({ length: 15 }, (_, j) => ring(u, j / 7 - 1));
      const light = .15 + .29 * (1 + cos(2 * u - phase)) / 2 + .09 * line[7][2];
      paths(line, light, .84);
    }
    const strands = count(24, 100);
    for (let i = 0; i < strands; i++) {
      const v = 2 * i / (strands - 1) - 1;
      let line = [];
      for (let j = 0; j <= 220; j++) {
        const u = j * TAU / 220;
        line.push(ring(u, v));
        if (j && j % 10 === 0) {
          const depth = line[5][2];
          const sweep = .5 + .5 * sin(u * 2 + phase + v);
          paths(line, .11 + depth * .22 + sweep * .24, .7);
          line = [line[10]];
        }
      }
    }
    for (let i = 0; i < count(18, 80); i++) {
      const u = sample(i + 230) * TAU;
      const vertex = ring(u, 1 - .07 * sample(i + 130));
      point(vertex, .2 + sample(i + 430) * .5, .46 + sample(i + 315) * .65);
    }
  }

  function drawFlow({ time, frequency, amplitude, count, project, paths }) {
    const streams = count(18, 124);
    for (let row = 0; row < streams; row++) {
      let x = -1.48;
      let y = 1.63 * (row / (streams - 1) - .5);
      let depth = .05 + .22 * sin(y * 2.4);
      const trajectory = [];
      for (let k = 0; k <= 134; k++) {
        trajectory.push(project(x, y, depth, -.39, .17));
        const phase = x * 3.1 + y * 1.4 - time * .48;
        const v = sin(phase) + .53 * cos(x * 2.5 - depth * 5 + time * .18);
        x += .022;
        y += .0064 * amplitude * v;
        depth += .011 * amplitude * sin(x * frequency * 2.5 + y * 2 - time * .45);
      }
      paths(trajectory, .13 + .4 * sin((row + .5) / streams * Math.PI) ** 2, row % 7 ? .7 : 1.15);
    }
  }

  function drawResonance({ time, frequency, amplitude, count, project, paths }) {
    const n = count(18, 62);
    const wave = (u, v) => .31 * amplitude * sin(u * frequency * 5) * sin(v * frequency * 5) * cos(time * .7)
      + .13 * amplitude * cos((u * u + v * v) * frequency * 8 - time * .55);
    for (let axis = 0; axis < 2; axis++) {
      for (let i = 0; i <= n; i++) {
        const s = mix(-.61, .61, i / n);
        const line = Array.from({ length: 88 }, (_, j) => {
          const r = mix(-.66, .66, j / 87);
          const u = axis ? s : r;
          const v = axis ? r : s;
          return project(u, wave(u, v), v, -1.02, -.53);
        });
        paths(line, (.15 + i / n * .25) * (axis ? .71 : 1), .8);
      }
    }
  }

  function drawInterference({ time, frequency, amplitude, count, project, paths }) {
    const rings = count(14, 67);
    const separation = .28 + .13 * sin(time * .28);
    for (const direction of [-1, 1]) {
      for (let i = 0; i < rings; i++) {
        const radius = .05 + .72 * (i + .5) / rings;
        const samples = Array.from({ length: 111 }, (_, j) => {
          const a = j / 110 * TAU;
          const x = direction * separation + radius * cos(a);
          const y = radius * sin(a);
          const otherDistance = Math.hypot(x + direction * separation, y);
          const wave = sin((otherDistance * 44 - time * 2.2) * frequency);
          return project(x, y, wave * amplitude * .025, -.17, .09);
        });
        const pulse = .5 + .5 * sin((radius * 34 - time * 2.4) * frequency);
        paths(samples, (.10 + .28 * pulse) * (1 - radius / 1.57), .8);
      }
    }
  }

  function drawFragments({ time, frequency, amplitude, count, project, point }) {
    const morph = .5 - .5 * cos(time * frequency * .46 + .62);
    const scattering = sin(morph * Math.PI) ** 2;
    const dots = count(340, 3200);
    const angle = time * .14;
    for (let i = 0; i < dots; i++) {
      const z = 1 - 2 * (i + .5) / dots;
      const tangent = i * 2.39996323;
      const radius = sqrt(1 - z * z);
      const x = radius * cos(tangent);
      const y = radius * sin(tangent);
      const cube = .72 / Math.max(abs(x), abs(y), abs(z));
      const flare = scattering * sample(i + 214) * amplitude;
      const particle = project(
        x * mix(.74, cube, morph) + (sample(i + 115) - .5) * flare,
        y * mix(.74, cube, morph) + (sample(i + 16) - .5) * flare,
        z * mix(.74, cube, morph) + (sample(i + 917) - .5) * flare,
        -.32, angle
      );
      const brightness = .26 + particle[2] * .31 + sample(i + 66) * .35;
      point(particle, brightness, .5 + .75 * sample(i + 99));
    }
  }

  function drawFolding({ time, frequency, amplitude, count, project, paths }) {
    const folds = count(7, 25);
    const mesh = count(8, 34);
    const opening = .4 + .6 * (.5 + .5 * sin(time * .5 + .9));
    const vertices = (u, v, parity) => {
      const height = parity * opening * amplitude * .26 + .13 * sin(u * frequency * 7 + v + time * .37);
      const x = u * .95 + v * .19;
      const z = v * (.67 + .15 * cos(u * 3)) + .1 * sin(u * 4);
      return project(x, height, z, -1.02, -.49);
    };
    for (let i = 0; i < folds; i++) {
      const u0 = mix(-1, 1, i / folds);
      const u1 = mix(-1, 1, (i + 1) / folds);
      const left = [];
      const right = [];
      const parity = i % 2 ? 0 : 1;
      for (let j = 0; j <= mesh; j++) {
        const v = mix(-1, 1, j / mesh);
        left.push(vertices(u0, v, parity));
        right.push(vertices(u1, v, 1 - parity));
        if (j % 3 === 0) paths([left[j], right[j]], .15, .65);
      }
      const light = .06 + .18 * parity * (.5 + .5 * sin(i * .27 + time * .28));
      paths([...left, ...right.reverse(), left[0]], .45, .75, light);
    }
  }

  function drawGravity({ time, frequency, amplitude, count, project, paths, point }) {
    const angle = time * .13;
    const wells = [[-.35 * cos(angle), -.22 * sin(angle), 1], [.38 * cos(angle), .24 * sin(angle), .68], [0, .04, -.22]];
    const rays = count(13, 68);
    for (let i = 0; i < rays; i++) {
      const theta = i / rays * TAU;
      let x = .78 * cos(theta);
      let y = .78 * sin(theta);
      let vx = -.68 * sin(theta) * frequency;
      let vy = .68 * cos(theta) * frequency;
      const trail = [];
      for (let j = 0; j < 155; j++) {
        trail.push(project(x, y, sin(theta) * .1 * sin(j / 30), -.16, .38));
        for (const [wx, wy, mass] of wells) {
          const dx = wx - x;
          const dy = wy - y;
          const strength = mass * amplitude * .016 / (dx * dx + dy * dy + .12) ** 1.5;
          vx += dx * strength;
          vy += dy * strength;
        }
        x += vx * .014;
        y += vy * .014;
        if (x * x + y * y > 1.28) break;
      }
      paths(trail, i % 7 ? .18 : .53, i % 7 ? .8 : 1.3);
    }
    for (const [x, y, m] of wells) point(project(x, y, 0, -.16, .38), .75, 1.4 + m);
  }

  function drawRecursion({ time, frequency, amplitude, count, project, paths }) {
    const levels = count(23, 109);
    const sides = 4 + floor(frequency * 1.4);
    for (let i = levels; i >= 0; i--) {
      const t = i / levels;
      const shrink = .09 + .88 * (1 - t) ** 1.56;
      const theta = .59 + t * (3.8 + amplitude * 3) + time * .15;
      const line = Array.from({ length: sides + 1 }, (_, j) => {
        const a = theta + j / sides * TAU;
        return project(shrink * cos(a) + .18 * t, shrink * sin(a), (t - .1) * .44, -.27, -.32);
      });
      paths(line, .19 + .55 * (1 - t) * (i % 5 === 0 ? 1 : .54), i % 5 ? .78 : 1.1);
    }
  }

  function drawDimension({ time, frequency, amplitude, count, project, paths, point }) {
    const layers = count(4, 27);
    for (let layer = layers - 1; layer >= 0; layer--) {
      const phase = time * .28 - layer * .045 * frequency;
      const vertices = Array.from({ length: 16 }, (_, i) => {
        const [x, y, z, w] = [0, 1, 2, 3].map(bit => i & (1 << bit) ? .49 : -.49);
        const xx = x * cos(phase) - w * sin(phase);
        const w0 = x * sin(phase) + w * cos(phase);
        const angle = phase * .72 + .8;
        const zz = z * cos(angle) - w0 * sin(angle);
        const ww = z * sin(angle) + w0 * cos(angle);
        const perspective4D = 1 / (1.25 - ww * .4 * amplitude);
        return project(xx * perspective4D, y * perspective4D, zz * perspective4D, -.42, .36);
      });
      vertices.forEach((a, i) => {
        for (let bit = 0; bit < 4; bit++) {
          const neighbor = i ^ (1 << bit);
          if (neighbor > i) paths([a, vertices[neighbor]], layer ? .035 + .065 * (1 - layer / layers) : .68, layer ? .62 : 1.1);
        }
        if (!layer) point(a, .84, 1.6);
      });
    }
  }

  function drawEquilibrium({ time, frequency, amplitude, count, project, paths, point }) {
    const rings = count(10, 77);
    for (let i = 0; i < rings; i++) {
      const t = i / rings;
      const rotation = (i * 2.39996323) % TAU;
      const tilt = (.24 + .8 * t) * cos(rotation + time * .22);
      const phase = time * .45 * frequency + i * .18;
      const track = (a) => {
        const ellipse = .18 + .39 * t;
        const distance = .46 + .47 * t + .06 * amplitude * sin(2 * a + phase);
        const x = distance * cos(a);
        const y = ellipse * sin(a) * cos(tilt);
        const z = ellipse * sin(a) * sin(tilt);
        return project(x * cos(rotation) - y * sin(rotation), x * sin(rotation) + y * cos(rotation), z, .38, -.28);
      };
      paths(Array.from({ length: 97 }, (_, j) => track(j / 96 * TAU)), .115 + .22 * t, .75);
      if (i % 2 === 0) {
        point(track(phase), .78, 1.3);
        point(track(phase + Math.PI), .39, .85);
      }
    }
  }

  function drawEntropy({ time, frequency, amplitude, count, project, paths, point }) {
    const grid = count(11, 35);
    const disorder = (.33 + .67 * (.5 + .5 * sin(time * .46 + .6))) * amplitude;
    const vertices = Array.from({length: grid * grid}, (_, i) => {
      const u = i % grid / (grid - 1) * 2 - 1;
      const v = floor(i / grid) / (grid - 1) * 2 - 1;
      const interference = sin(u * frequency * 5 + time * .35) * cos(v * frequency * 5 - time * .25);
      const breakout = disorder * (.5 + .5 * sin((u + v) * 1.35 + time * .24));
      const x = u * .93 + (sample(i + 72) - .5) * breakout * .53;
      const z = v * .74 + (sample(i + 221) - .5) * breakout * .49;
      const y = (sample(i + 465) - .5) * breakout * interference;
      return project(x, y, z, -.94, -.28);
    });
    vertices.forEach((v, i) => {
      const hold = sample(i + 44) > disorder * .23;
      if (hold && i % grid < grid - 1) paths([v, vertices[i + 1]], .23, .76);
      if (hold && i < grid * (grid - 1)) paths([v, vertices[i + grid]], .19, .76);
      point(v, hold ? .5 : .94, hold ? .67 : 1.15);
    });
  }

  function drawContinuum({ time, frequency, amplitude, count, project, paths }) {
    const morph = .5 - .5 * cos(time * .43 + .98);
    const strips = count(18, 106);
    const turn = .38 + .19 * sin(time * .19);
    for (let i = 0; i <= strips; i++) {
      const u = i / strips;
      const latitude = Math.PI * u;
      const line = Array.from({ length: 126 }, (_, j) => {
        const a = j / 125 * TAU;
        const radius = mix(.83 * sin(latitude), mix(.19, .87, u), morph);
        const y = mix(.71 * cos(latitude), .04 * amplitude * sin(a * frequency * 3 + time), morph);
        return project(radius * cos(a), y, radius * sin(a), -.81, turn);
      });
      paths(line, .19 + .22 * sin(latitude) ** 2, i % 7 ? .8 : 1.05);
    }
  }

  function drawLattice({ time, frequency, amplitude, count, project, paths, point }) {
    const span = count(4, 10);
    const pitch = .9 / (span - 1);
    const vertices = Array.from({ length: span ** 3 }, (_, i) => {
      const x = i % span;
      const y = floor(i / span) % span;
      const z = floor(i / (span * span));
      const surge = .13 * amplitude * sin(y / (span - 1) * frequency * 6 - time * .45 + z / span) * x / (span - 1);
      return project(-.45 + pitch * x + surge, -.45 + pitch * y, -.45 + pitch * z, -.61, -.59 + time * .067);
    });
    vertices.forEach((vertex, i) => {
      const step = i % span;
      const row = floor(i / span) % span;
      const layer = floor(i / (span * span));
      const visibility = .12 + .31 * (vertex[2] + .6);
      const close = step === 0 || row === 0 || layer === 0 || step === span - 1 || row === span - 1 || layer === span - 1;
      if (!close && sample(i + 23) < .4) return;
      if (step < span - 1) paths([vertex, vertices[i + 1]], visibility, .74);
      if (row < span - 1) paths([vertex, vertices[i + span]], visibility * .79, .74);
      if (layer < span - 1) paths([vertex, vertices[i + span ** 2]], visibility * .73, .74);
      if (close && sample(i + 42) > .85) point(vertex, .65, .86);
    });
  }

  function drawReflection({ time, frequency, amplitude, count, project, paths, point }) {
    const sides = 6;
    const wallsRaw = Array.from({ length: sides + 1 }, (_, i) => [.91 * cos(.28 + TAU * i / sides), .91 * sin(.28 + TAU * i / sides)]);
    const view = ([x, y]) => project(x, y, 0, -.08, -.11);
    paths(wallsRaw.map(view), .6, .94);
    const beams = count(3, 38);
    const cross = (ax, ay, bx, by) => ax * by - ay * bx;
    for (let i = 0; i < beams; i++) {
      const angle = time * .14 + frequency * .8 + mix(-.21, .21, i / (beams - 1));
      let dx = cos(angle);
      let dy = sin(angle);
      let x = -.35;
      let y = .22 * amplitude * sin(time * .2);
      for (let bounce = 0; bounce < 8 + floor(frequency * 3); bounce++) {
        let hit = 1e5;
        let normal = null;
        for (let s = 0; s < sides; s++) {
          const [ax, ay] = wallsRaw[s];
          const [bx, by] = wallsRaw[s + 1];
          const ex = bx - ax;
          const ey = by - ay;
          const determinant = cross(dx, dy, ex, ey);
          if (abs(determinant) < 1e-6) continue;
          const distance = cross(ax - x, ay - y, ex, ey) / determinant;
          const position = cross(ax - x, ay - y, dx, dy) / determinant;
          if (distance > 1e-5 && distance < hit && position >= 0 && position <= 1) {
            hit = distance;
            const edgeLength = Math.hypot(ex, ey);
            normal = [-ey / edgeLength, ex / edgeLength];
          }
        }
        if (!normal) break;
        const previous = [x, y];
        x += hit * dx;
        y += hit * dy;
        const dot = dx * normal[0] + dy * normal[1];
        dx -= 2 * dot * normal[0];
        dy -= 2 * dot * normal[1];
        const brightness = .5 * .86 ** bounce;
        paths([view(previous), view([x, y])], brightness, .9);
        if (i % 3 === 0) point(view([x, y]), brightness * 1.18, 1.05);
      }
    }
  }

  // The flock has no prescribed outline. Local neighbors determine its next velocity.
  let flock = [];
  function drawEmergence({ delta, frequency, amplitude, count, project, paths, point, pointer }) {
    const population = count(85, 360);
    if (flock.length !== population) {
      flock = Array.from({ length: population }, (_, i) => {
        const theta = sample(i + 901) * TAU;
        const radius = .4 + sample(i + 237) * .57;
        const heading = theta + Math.PI / 2 + (sample(i + 674) - .5) * 1.8;
        return { x: radius * cos(theta), y: radius * sin(theta) * .63, vx: .22 * cos(heading), vy: .22 * sin(heading) };
      });
    }
    const radius = .13 + .06 * frequency;
    const buckets = new Map();
    const key = (x, y) => x * 997 + y;
    for (const bird of flock) {
      const id = key(floor(bird.x / radius), floor(bird.y / radius));
      if (!buckets.has(id)) buckets.set(id, []);
      buckets.get(id).push(bird);
    }
    const next = flock.map(bird => {
      const cellX = floor(bird.x / radius);
      const cellY = floor(bird.y / radius);
      let nearby = 0;
      let vx = 0;
      let vy = 0;
      let cohesionX = 0;
      let cohesionY = 0;
      let sepX = 0;
      let sepY = 0;
      for (let i = -1; i <= 1; i++) {
        for (let j = -1; j <= 1; j++) {
          for (const peer of buckets.get(key(cellX + i, cellY + j)) ?? []) {
            if (peer === bird) continue;
            const dx = peer.x - bird.x;
            const dy = peer.y - bird.y;
            const distance = dx * dx + dy * dy;
            if (distance > radius * radius) continue;
            nearby++;
            vx += peer.vx;
            vy += peer.vy;
            cohesionX += dx;
            cohesionY += dy;
            if (distance < .0028) {
              sepX -= dx / (distance + .006);
              sepY -= dy / (distance + .006);
            }
          }
        }
      }
      const distance = Math.hypot(bird.x, bird.y * 1.33);
      const steering = limit((distance - .45) * .86, -.22, .7);
      const px = bird.x - pointer.x * .94;
      const py = bird.y - pointer.y * .75;
      const reaction = .22 * pointer.energy / (.14 + px * px + py * py);
      const neighbors = Math.max(1, nearby);
      const alignment = nearby ? 1.3 : 0;
      const ax = (vx / neighbors - bird.vx) * alignment + cohesionX / neighbors * .53 + sepX * .033 * amplitude - bird.x * steering - bird.y * .11 + px * reaction;
      const ay = (vy / neighbors - bird.vy) * alignment + cohesionY / neighbors * .53 + sepY * .033 * amplitude - bird.y * steering + bird.x * .16 + py * reaction;
      const dx = bird.vx + ax * delta;
      const dy = bird.vy + ay * delta;
      const speed = Math.max(.001, Math.hypot(dx, dy));
      const targetSpeed = limit(speed, .1, .43);
      return { x: bird.x + dx * delta, y: bird.y + dy * delta, vx: dx * targetSpeed / speed, vy: dy * targetSpeed / speed, nearby };
    });
    flock = next;
    flock.forEach((bird, i) => {
      const head = project(bird.x, bird.y, 0, -.17, -.19);
      const span = (.09 + .15 * amplitude) * (.55 + .45 * sample(i + 65));
      const tail = project(bird.x - bird.vx * span, bird.y - bird.vy * span, 0, -.17, -.19);
      const brightness = .17 + .39 * Math.min(bird.nearby / 13, 1) + .25 * sample(i + 118);
      paths([tail, head], brightness * .8, .8);
      point(head, brightness, .57 + .54 * sample(i + 345));
    });
  }

  const studies = [
    { id: "origin", name: "Origin", description: "A curve wound into a ribbon.", draw: drawOrigin },
    { id: "flow", name: "Flow", description: "Trajectories through a vector field.", draw: drawFlow },
    { id: "resonance", name: "Resonance", description: "Standing waves on a shared surface.", draw: drawResonance },
    { id: "interference", name: "Interference", description: "Two sources, overlapping wavefronts.", draw: drawInterference },
    { id: "fragments", name: "Fragments", description: "A sphere disperses and reforms as a cube.", draw: drawFragments },
    { id: "folding", name: "Folding", description: "A plane shaped by alternating creases.", draw: drawFolding },
    { id: "gravity", name: "Gravity", description: "Particle paths under attraction and repulsion.", draw: drawGravity },
    { id: "recursion", name: "Recursion", description: "A polygon repeated at diminishing scales.", draw: drawRecursion },
    { id: "dimension", name: "Dimension", description: "A rotating projection of a tesseract.", draw: drawDimension },
    { id: "equilibrium", name: "Equilibrium", description: "Paired points in orbital balance.", draw: drawEquilibrium },
    { id: "entropy", name: "Entropy", description: "A lattice pulled out of register.", draw: drawEntropy },
    { id: "continuum", name: "Continuum", description: "A sphere opens into concentric circles.", draw: drawContinuum },
    { id: "lattice", name: "Lattice", description: "A cubic grid under continuous deformation.", draw: drawLattice },
    { id: "reflection", name: "Reflection", description: "A ray reflected within a hexagon.", draw: drawReflection },
    { id: "emergence", name: "Emergence", description: "A flock steered by nearby neighbors.", draw: drawEmergence }
  ];

  const $ = id => document.getElementById(id);
  const canvas = $("study-canvas");
  const ctx = canvas.getContext("2d", { alpha: false });
  const selector = $("study-select");
  const links = [...document.querySelectorAll("[data-study]")];
  const motionPreference = window.matchMedia("(prefers-reduced-motion: reduce)");
  const controls = ["frequency", "amplitude", "density", "rotation"];
  const actions = { playback: $("playback"), save: $("save"), reset: $("reset") };
  const pointer = { x: 0, y: 0, targetX: 0, targetY: 0, energy: 0, excitement: 0 };
  let active = null;
  function reduceMotion() {
    try { return motionPreference.matches || localStorage.getItem("emergence-motion") === "1"; }
    catch { return motionPreference.matches; }
  }
  let playing = !!ctx && !reduceMotion();
  let raf = null;
  let last = null;
  let time = 0;
  let size = { width: 0, height: 0, pixelRatio: 1 };
  let settings = readSettings();

  function readSettings() {
    const values = {};
    for (const key of controls) {
      const input = $(key);
      const value = input.valueAsNumber;
      $(key + "-value").value = key === "rotation" ? value + "°" : String(value);
      values[key] = key === "rotation" ? value * Math.PI / 180 : value / 100;
    }
    return values;
  }

  function sizeCanvas() {
    if (!ctx) return;
    const bounds = canvas.getBoundingClientRect();
    const width = Math.max(1, bounds.width);
    const height = Math.max(1, bounds.height);
    const pixelRatio = Math.min(width < 700 ? 1.5 : 2, window.devicePixelRatio || 1);
    if (width === size.width && height === size.height && pixelRatio === size.pixelRatio) return;
    size = { width, height, pixelRatio };
    canvas.width = Math.max(1, Math.round(width * pixelRatio));
    canvas.height = Math.max(1, Math.round(height * pixelRatio));
    paint(0);
  }

  function paint(delta) {
    if (!ctx || !active || !size.width) return;
    const { width, height, pixelRatio } = size;
    ctx.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
    ctx.fillStyle = "#0d0d0c";
    ctx.fillRect(0, 0, width, height);
    const scale = Math.min(width * (active.id === "flow" ? .32 : .404), height * .446);
    ctx.save();
    ctx.translate(width * .5, height * .5);
    ctx.scale(scale, scale);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    const quality = width < 620 ? .72 : 1;
    active.draw(gallery(ctx, { ...settings, quality, pixel: 1 / scale }, time, pointer, delta));
    ctx.restore();
  }

  function frame(now) {
    raf = null;
    if (!playing || document.hidden) return;
    const delta = last === null ? 0 : limit((now - last) / 1000, 0, .042);
    last = now;
    time += delta;
    const damping = 1 - Math.exp(-delta * 4.9);
    pointer.x = mix(pointer.x, pointer.targetX, damping);
    pointer.y = mix(pointer.y, pointer.targetY, damping);
    pointer.energy = mix(pointer.energy, pointer.excitement, damping);
    pointer.excitement *= Math.exp(-delta * 2.2);
    paint(delta);
    queueFrame();
  }

  function queueFrame() {
    if (playing && !document.hidden && raf === null) raf = requestAnimationFrame(frame);
  }

  function syncPlayback() {
    last = null;
    if (raf !== null) {
      cancelAnimationFrame(raf);
      raf = null;
    }
    actions.playback.textContent = playing ? "Pause" : "Play";
    queueFrame();
  }

  function choose(id, updateURL = false) {
    const study = studies.find(entry => entry.id === id) ?? studies[0];
    if (updateURL && location.hash !== "#" + study.id) history.pushState(null, "", "#" + study.id);
    if (active === study) return;
    active = study;
    flock = [];
    time = .62;
    $("study-name").textContent = study.name;
    $("study-description").textContent = study.description;
    selector.value = study.id;
    for (const link of links) {
      if (link.dataset.study === study.id) link.setAttribute("aria-current", "true");
      else link.removeAttribute("aria-current");
    }
    paint(0);
  }

  if (!ctx) {
    $("stage-error").hidden = false;
    for (const button of Object.values(actions)) button.disabled = true;
    for (const key of controls) $(key).disabled = true;
  }
  for (const [i, study] of studies.entries()) {
    const caption = String(i + 1).padStart(3, "0") + " " + study.name;
    selector.add(new Option(caption, study.id));
  }
  for (const link of links) {
    link.addEventListener("click", event => {
      if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      event.preventDefault();
      choose(link.dataset.study, true);
    });
  }
  selector.addEventListener("change", () => choose(selector.value, true));
  const readLocation = () => choose(location.hash.slice(1).toLowerCase());
  window.addEventListener("hashchange", readLocation);
  window.addEventListener("popstate", readLocation);

  canvas.addEventListener("pointermove", event => {
    if (!playing) return;
    const bounds = canvas.getBoundingClientRect();
    const x = limit((event.clientX - bounds.left) * 2 / size.width - 1, -1, 1);
    const y = limit((event.clientY - bounds.top) * 2 / size.height - 1, -1, 1);
    const movement = Math.hypot(x - pointer.targetX, y - pointer.targetY);
    pointer.excitement = Math.max(pointer.excitement, limit(movement * 6, 0, 1));
    pointer.targetX = x;
    pointer.targetY = y;
  }, { passive: true });
  const releasePointer = () => {
    pointer.targetX = 0;
    pointer.targetY = 0;
    pointer.excitement = 0;
  };
  canvas.addEventListener("pointerleave", releasePointer);
  canvas.addEventListener("pointercancel", releasePointer);

  for (const key of controls) {
    $(key).addEventListener("input", () => {
      settings = readSettings();
      if (!playing) paint(0);
    });
  }
  actions.playback.addEventListener("click", () => {
    playing = !playing;
    syncPlayback();
  });
  actions.reset.addEventListener("click", () => {
    for (const key of controls) $(key).value = $(key).defaultValue;
    settings = readSettings();
    flock = [];
    time = .62;
    paint(0);
    $("notice").textContent = "Parameters reset.";
  });
  actions.save.addEventListener("click", () => {
    const study = active.id;
    canvas.toBlob(blob => {
      if (!blob) {
        $("notice").textContent = "Could not export this frame.";
        return;
      }
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = "emergence-" + study + ".png";
      document.body.append(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
      $("notice").textContent = "PNG export ready.";
    }, "image/png");
  });
  motionPreference.addEventListener("change", () => {
    playing = !!ctx && !reduceMotion();
    if (!playing) {
      releasePointer();
      pointer.x = pointer.y = pointer.energy = 0;
      paint(0);
    }
    syncPlayback();
  });
  window.addEventListener("resize", sizeCanvas, { passive: true });
  document.addEventListener("visibilitychange", syncPlayback);

  readLocation();
  sizeCanvas();
  syncPlayback();
})();
