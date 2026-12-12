(() => {
  const root = document.documentElement;
  const $ = (selector, scope = document) => scope.querySelector(selector);
  const all = (selector, scope = document) => Array.from(scope.querySelectorAll(selector));
  const motionMedia = matchMedia("(prefers-reduced-motion: reduce)");
  const mobile = matchMedia("(max-width: 760px)");
  const motionKey = "emergence-motion";
  const qualityKey = "emergence-quality";
  const introKey = "emergence-origin-seen-v2";
  const motionControls = all("[data-motion-toggle]");
  const qualityControls = all("[data-quality-toggle]");

  function readSetting(key, session = false) {
    try {
      return (session ? sessionStorage : localStorage).getItem(key) === "1";
    } catch {
      return false;
    }
  }

  function writeSetting(key, enabled, session = false) {
    try {
      (session ? sessionStorage : localStorage).setItem(key, enabled ? "1" : "0");
    } catch {
      // The preference remains in effect for the current page.
    }
  }

  let motionOff = readSetting(motionKey);
  let lowQuality = readSetting(qualityKey);
  let reduced = motionOff || motionMedia.matches;
  let plate = null;

  function syncPreferences() {
    reduced = motionOff || motionMedia.matches;
    root.dataset.motion = reduced ? "reduced" : "full";
    motionControls.forEach(button => {
      button.hidden = false;
      button.setAttribute("aria-pressed", String(reduced));
      button.setAttribute("aria-disabled", String(motionMedia.matches));
      if (motionMedia.matches) button.title = "Reduced motion is enabled by your system.";
      else button.removeAttribute("title");
    });
    qualityControls.forEach(button => {
      button.hidden = false;
      button.setAttribute("aria-pressed", String(lowQuality));
    });
    plate?.update();
  }

  motionControls.forEach(button => button.addEventListener("click", () => {
    if (motionMedia.matches) return;
    motionOff = !motionOff;
    writeSetting(motionKey, motionOff);
    syncPreferences();
  }));
  qualityControls.forEach(button => button.addEventListener("click", () => {
    lowQuality = !lowQuality;
    writeSetting(qualityKey, lowQuality);
    syncPreferences();
  }));
  motionMedia.addEventListener("change", syncPreferences);
  mobile.addEventListener("change", () => plate?.update());
  window.addEventListener("storage", event => {
    if (event.key !== motionKey && event.key !== qualityKey && event.key !== null) return;
    motionOff = readSetting(motionKey);
    lowQuality = readSetting(qualityKey);
    syncPreferences();
  });
  window.addEventListener("pageshow", ({ persisted }) => {
    if (!persisted) return;
    motionOff = readSetting(motionKey);
    lowQuality = readSetting(qualityKey);
    syncPreferences();
  });

  function bindKnowledge() {
    const graph = $("#knowledge");
    if (!graph) return;
    const nodes = all("[data-topic]", graph);
    if (!nodes.length) return;
    const notes = all("[data-topic-note]");
    const edges = all("[data-edge]", graph).map(element => ({
      element,
      endpoints: element.dataset.edge.trim().split(/\s+/),
    }));
    let selected = (nodes.find(node => node.getAttribute("aria-pressed") === "true") || nodes[0]).dataset.topic;
    let hovered = null;
    let focused = null;

    function update() {
      const topic = hovered || focused || selected;
      const related = new Set();
      edges.forEach(({ element, endpoints }) => {
        const linked = endpoints.includes(topic);
        element.dataset.lit = String(linked);
        if (linked) endpoints.forEach(end => related.add(end));
      });
      nodes.forEach(node => {
        const id = node.dataset.topic;
        node.dataset.lit = String(id === topic);
        node.dataset.linked = String(id !== topic && related.has(id));
        node.setAttribute("aria-pressed", String(id === selected));
      });
      notes.forEach(note => { note.hidden = note.dataset.topicNote !== topic; });
    }

    nodes.forEach(node => {
      const topic = node.dataset.topic;
      node.addEventListener("pointerenter", event => {
        if (event.pointerType !== "mouse") return;
        hovered = topic;
        update();
      });
      node.addEventListener("pointerleave", () => {
        if (hovered !== topic) return;
        hovered = null;
        update();
      });
      node.addEventListener("focus", () => {
        focused = topic;
        update();
      });
      node.addEventListener("blur", () => {
        if (focused !== topic) return;
        focused = null;
        update();
      });
      node.addEventListener("click", () => {
        selected = topic;
        update();
      });
    });
    graph.dataset.enhanced = "true";
    update();
  }

  function bindTrace() {
    const map = $(".trace-map");
    if (!map) return;
    const points = all(".trace-point[data-trace]", map);
    if (!points.length) return;
    const notes = all(".trace-notes [data-trace-note]");

    function choose(point) {
      const authoredProgress = point.dataset.traceProgress;
      const index = points.indexOf(point);
      const progress = authoredProgress ?? ([.22, .58, 1][index] ?? 1);
      map.style.setProperty("--trace-progress", progress);
      points.forEach(item => item.setAttribute("aria-pressed", String(item === point)));
      notes.forEach(note => { note.hidden = note.dataset.traceNote !== point.dataset.trace; });
    }

    points.forEach(point => point.addEventListener("click", () => choose(point)));
    choose(points.find(point => point.getAttribute("aria-pressed") === "true") || points[0]);
    map.dataset.enhanced = "true";
  }

  function mountPlate() {
    const container = $(".art-plate");
    const glCanvas = container && $("#space-gl", container);
    const fallbackCanvas = container && $("#space-canvas", container);
    const scene = window.EmergenceScene;
    if (!glCanvas || !fallbackCanvas || !scene) return null;

    const chapter = Math.max(0, Math.min(5, Number(root.dataset.chapter) || 0));
    const renderer = scene.create(glCanvas, fallbackCanvas, lowQuality || mobile.matches);
    const { clamp, mix, ease } = scene;
    const skip = $("[data-skip-intro]");
    let intro = chapter === 0 && !reduced && !readSetting(introKey, true);
    let introAge = 0;
    let connectionAge = 0;
    let time = 0;
    let previousFrame = 0;
    let frame = 0;
    let width = 0;
    let height = 0;
    let sizeDirty = true;
    const pointer = {
      x: -1000, y: -1000, targetX: -1000, targetY: -1000, force: 0, impulse: 0, tiltX: 0, tiltY: 0, present: false,
    };

    function requestFrame() {
      if (!frame && !document.hidden) frame = requestAnimationFrame(draw);
    }

    function finishIntro({ restoreFocus = false } = {}) {
      if (!intro) return;
      intro = false;
      container.removeAttribute("data-intro");
      if (skip) skip.hidden = true;
      writeSetting(introKey, true, true);
      if (restoreFocus) {
        const heading = $("main h1");
        if (heading) {
          heading.setAttribute("tabindex", "-1");
          heading.focus({ preventScroll: true });
        }
      }
      requestFrame();
    }

    if (intro) {
      container.dataset.intro = "";
      if (skip) {
        skip.hidden = false;
        skip.addEventListener("click", () => finishIntro({ restoreFocus: true }));
      }
      document.addEventListener("keydown", event => {
        if (event.key === "Escape" && intro) finishIntro({ restoreFocus: document.activeElement === skip });
      });
    }

    function invalidate() {
      sizeDirty = true;
      requestFrame();
    }

    function draw(now) {
      frame = 0;
      if (document.hidden) return;
      const elapsed = previousFrame ? (now - previousFrame) / 1000 : 0;
      previousFrame = now;
      const dt = Math.min(.05, elapsed);
      if (sizeDirty) {
        width = container.clientWidth;
        height = container.clientHeight;
        if (!width || !height) return;
        renderer.resize(width, height, lowQuality || mobile.matches);
        sizeDirty = false;
      }

      let growth = 1;
      if (intro) {
        introAge += elapsed;
        growth = clamp((introAge - .10) / 1.58);
        if (growth >= 1) finishIntro({ restoreFocus: document.activeElement === skip });
      }

      if (!reduced) {
        time += dt * (chapter === 0 ? .75 : .55);
        if (chapter === 5) connectionAge += elapsed;
        const respond = 1 - Math.exp(-12 * dt);
        const settle = 1 - Math.exp(-4.4 * dt);
        pointer.x = mix(pointer.x, pointer.targetX, respond);
        pointer.y = mix(pointer.y, pointer.targetY, respond);
        pointer.force = mix(pointer.force, pointer.impulse, respond);
        pointer.impulse *= Math.exp(-5 * dt);
        pointer.tiltX = mix(pointer.tiltX, pointer.present ? clamp(pointer.x / width * 2 - 1, -1, 1) : 0, settle);
        pointer.tiltY = mix(pointer.tiltY, pointer.present ? clamp(pointer.y / height * 2 - 1, -1, 1) : 0, settle);
      }

      const progress = chapter + (chapter === 5 && !reduced ? ease(2.0, 4.9, connectionAge) : 0);
      renderer.draw({
        contained: true, progress, growth, reduced, light: chapter === 4 ? 1 : 0, open: 0,
        time: reduced ? 0 : time,
        px: pointer.x, py: pointer.y, force: reduced ? 0 : pointer.force,
        tiltX: reduced ? 0 : pointer.tiltX, tiltY: reduced ? 0 : pointer.tiltY,
      });
      if (!reduced && progress < 6) requestFrame();
      else previousFrame = 0;
    }

    container.addEventListener("pointermove", event => {
      if (event.pointerType !== "mouse" || reduced) return;
      const bounds = container.getBoundingClientRect();
      const x = event.clientX - bounds.left;
      const y = event.clientY - bounds.top;
      if (!pointer.present) {
        pointer.x = x;
        pointer.y = y;
      } else {
        pointer.impulse = Math.max(pointer.impulse, Math.min(1.1, Math.hypot(x - pointer.targetX, y - pointer.targetY) / 36));
      }
      pointer.present = true;
      pointer.targetX = x;
      pointer.targetY = y;
    }, { passive: true });
    container.addEventListener("pointerleave", () => {
      pointer.present = false;
      pointer.impulse = 0;
    });
    if ("ResizeObserver" in window) new ResizeObserver(invalidate).observe(container);
    window.addEventListener("resize", invalidate, { passive: true });
    window.addEventListener("emergence-renderer-change", invalidate);
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) {
        cancelAnimationFrame(frame);
        frame = 0;
        previousFrame = 0;
      } else {
        invalidate();
      }
    });

    return {
      update() {
        if (reduced) finishIntro({ restoreFocus: document.activeElement === skip });
        invalidate();
      },
    };
  }

  bindKnowledge();
  bindTrace();
  plate = mountPlate();
  syncPreferences();
})();
