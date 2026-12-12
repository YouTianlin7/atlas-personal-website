(() => {
  const stage = document.getElementById("stage");
  const scene = document.getElementById("scene");
  const prompt = document.getElementById("prompt");
  const announcement = document.getElementById("announcement");
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const mobile = window.matchMedia("(max-width: 700px)");
  const $ = (id) => document.getElementById(id);

  const hands = [$("hand-hour"), $("hand-minute"), $("hand-second")];
  const gears = [
    {node:$("gear-left"), x:811, y:689, dir:1, speed:15},
    {node:$("gear-right"), x:1206, y:685, dir:-1, speed:22},
    {node:$("gear-bottom"), x:1010, y:707, dir:1, speed:28}
  ];
  const sunOrbit = $("sun-orbit");
  const sunRays = $("sun-rays");
  const sunDisc = $("sun-disc");
  const sunGlow = $("sun-glow");
  const wash = $("dawn-wash");
  const leftCurtain = $("curtain-left");
  const rightCurtain = $("curtain-right");
  const pendulum = $("pendulum");
  const clockLayer = $("clock-layer");
  const map = $("atlas-map");
  const route = $("route-line");
  const flightFlock = $("flight-flock");
  const routeDots = $("route-dots");
  const dots = Array.from(document.querySelectorAll("#route-dots circle"));
  const perched = $("perched-birds");
  const cloudLeft = $("cloud-left");
  const cloudHigh = $("cloud-high");
  const cloudRight = $("cloud-right");
  const papers = [
    {node:$("paper-one"), x:713, y:284, rotate:-12, speed:.61},
    {node:$("paper-two"), x:575, y:404, rotate:7, speed:.52},
    {node:$("loose-feather"), x:490, y:474, rotate:18, speed:.74}
  ];
  const dust = ["dust-a","dust-b","dust-c","dust-d","dust-e","dust-f"].map($);
  const birds = [
    {node:$("fly-one"), from:[960,185], c1:[925,119], c2:[750,254], to:[575,445], delay:0, size:1},
    {node:$("fly-two"), from:[1020,138], c1:[978,91], c2:[791,206], to:[567,432], delay:.14, size:.83},
    {node:$("fly-three"), from:[1074,132], c1:[1040,78], c2:[827,194], to:[577,460], delay:.28, size:.72},
    {node:$("fly-four"), from:[1141,157], c1:[1112,102], c2:[870,220], to:[584,470], delay:.42, size:.63},
    {node:$("fly-five"), from:[1179,206], c1:[1150,152], c2:[918,255], to:[594,442], delay:.56, size:.54}
  ];
  const birdWings = Array.from(document.querySelectorAll(".flight-bird .wing"));
  const perchedWings = Array.from(document.querySelectorAll(".perch-wing"));
  let startTime = 0;
  let launchTime = null;
  let finished = false;
  let sunX = 567;
  let sunStartY = 513;
  let routeLength = 700;

  if (route && typeof route.getTotalLength === "function") {
    routeLength = route.getTotalLength();
    route.setAttribute("stroke-dasharray", String(routeLength));
    route.setAttribute("stroke-dashoffset", String(routeLength));
  }

  function clamp(value, low, high) { return Math.max(low, Math.min(high, value)); }
  function ease(value) {
    const t = clamp(value, 0, 1);
    return t * t * (3 - 2 * t);
  }
  function cubic(a, b, c, d, t) {
    const m = 1 - t;
    return m*m*m*a + 3*m*m*t*b + 3*m*t*t*c + t*t*t*d;
  }
  function setTransform(node, value) {
    if (node) node.setAttribute("transform", value);
  }
  function placeForViewport() {
    if (mobile.matches) {
      scene.setAttribute("viewBox", "600 0 430 900");
      clockLayer.setAttribute("transform", "translate(-110 -12) translate(1010 382) scale(.58) translate(-1010 -382)");
      leftCurtain.setAttribute("transform", "translate(550 0) scale(.45 1)");
      rightCurtain.setAttribute("transform", "translate(1035 0) scale(-.45 1)");
      map.setAttribute("transform", "translate(600 698) scale(.72)");
      route.setAttribute("transform", "translate(420 0)");
      routeDots.setAttribute("transform", "translate(420 0)");
      sunX = 632;
      sunStartY = 535;
      [0.56,0.48,0.42,0.36,0.32].forEach((size,index)=>birds[index].size=size);
      birds[0].from=[845,201]; birds[0].c1=[820,146]; birds[0].c2=[708,290]; birds[0].to=[632,475];
      birds[1].from=[878,170]; birds[1].c1=[850,121]; birds[1].c2=[722,254]; birds[1].to=[626,461];
      birds[2].from=[910,160]; birds[2].c1=[888,110]; birds[2].c2=[738,251]; birds[2].to=[632,492];
      birds[3].from=[935,189]; birds[3].c1=[916,137]; birds[3].c2=[758,277]; birds[3].to=[640,497];
      birds[4].from=[956,230]; birds[4].c1=[938,178]; birds[4].c2=[779,307]; birds[4].to=[646,472];
    } else {
      scene.setAttribute("viewBox", "0 0 1600 900");
      clockLayer.removeAttribute("transform");
      leftCurtain.removeAttribute("transform");
      rightCurtain.setAttribute("transform", "translate(1600 0) scale(-1 1)");
      route.removeAttribute("transform");
      routeDots.removeAttribute("transform");
      map.setAttribute("transform", "translate(0 704) scale(.94)");
      sunX = 567;
      sunStartY = 513;
      [1,0.83,0.72,0.63,0.54].forEach((size,index)=>birds[index].size=size);
      birds[0].from=[960,185]; birds[0].c1=[925,119]; birds[0].c2=[750,254]; birds[0].to=[575,445];
      birds[1].from=[1020,138]; birds[1].c1=[978,91]; birds[1].c2=[791,206]; birds[1].to=[567,432];
      birds[2].from=[1074,132]; birds[2].c1=[1040,78]; birds[2].c2=[827,194]; birds[2].to=[577,460];
      birds[3].from=[1141,157]; birds[3].c1=[1112,102]; birds[3].c2=[870,220]; birds[3].to=[584,470];
      birds[4].from=[1179,206]; birds[4].c1=[1150,152]; birds[4].c2=[918,255]; birds[4].to=[594,442];
    }
  }
  placeForViewport();
  mobile.addEventListener("change", placeForViewport);
  window.addEventListener("resize", placeForViewport, {passive:true});

  function begin() {
    if (launchTime !== null) return;
    launchTime = performance.now();
    stage.classList.add("is-launching");
    flightFlock.setAttribute("opacity", "1");
    announcement.textContent = "The clock is turning. The birds are on their way.";
    if (reduceMotion.matches) {
      finish();
      return;
    }
    window.setTimeout(finish, 4300);
  }
  function finish() {
    if (finished) return;
    finished = true;
    stage.classList.add("is-arrived");
    announcement.textContent = "The route is open.";
  }
  stage.addEventListener("pointerdown", begin);
  stage.addEventListener("keydown", (event) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      begin();
    }
  });

  function birdPosition(item, t, elapsed) {
    const p = clamp(t, 0, 1);
    const x = cubic(item.from[0], item.c1[0], item.c2[0], item.to[0], p);
    const y = cubic(item.from[1], item.c1[1], item.c2[1], item.to[1], p);
    const opacity = p < .1 ? p/.1 : (p > .88 ? (1-p)/.12 : 1);
    item.node.setAttribute("opacity", String(clamp(opacity,0,1)));
    item.node.setAttribute("transform", "translate(" + x.toFixed(1) + " " + y.toFixed(1) + ") rotate(-7) scale(" + item.size + ")");
    const wing = item.node.querySelector(".wing");
    if (wing) wing.setAttribute("transform", "rotate(" + (Math.sin(elapsed*16+item.delay*7)*25).toFixed(1) + " 48 39)");
  }

  function frame(now) {
    if (!startTime) startTime = now;
    const elapsed = (now - startTime) / 1000;
    const launch = launchTime === null ? -1 : (now - launchTime) / 1000;
    const progress = launch < 0 ? 0 : ease(launch / 3.75);
    const wind = launch < 0 ? 0 : -1080 * ease(launch / 1.2);
    const stillness = launch < 0 ? 1 : 1 - ease(launch / 1.55);

    if (!reduceMotion.matches) {
      const handAngles = [-36 + elapsed*.11 + wind*.18, 8 + elapsed*1.5 + wind*.65, 210 + elapsed*15 + wind*1.25];
      hands.forEach((hand,index) => hand.setAttribute("transform", "rotate(" + handAngles[index].toFixed(2) + " 1010 382)"));

      const swing = Math.sin(elapsed*2.7)*7.3*stillness;
      pendulum.setAttribute("transform", "rotate(" + swing.toFixed(2) + " 1010 625)");
      gears.forEach((gear) => {
        const boost = launch >= 0 && launch < .9 ? 1 + (1-launch/.9)*13 : 1;
        gear.node.setAttribute("transform", "rotate(" + (elapsed*gear.speed*gear.dir*boost).toFixed(2) + " " + gear.x + " " + gear.y + ")");
      });

      setTransform(cloudLeft,"translate(" + (Math.sin(elapsed*.018)*24).toFixed(1) + " " + (Math.sin(elapsed*.17)*3).toFixed(1) + ")");
      setTransform(cloudHigh,"translate(" + (Math.sin(elapsed*.013+1)*32).toFixed(1) + " " + (Math.cos(elapsed*.15)*2).toFixed(1) + ")");
      setTransform(cloudRight,"translate(" + (Math.sin(elapsed*.01+2)*21).toFixed(1) + " " + (Math.sin(elapsed*.12)*3).toFixed(1) + ")");
      perchedWings.forEach((wing,index) => wing.setAttribute("transform","rotate(" + (Math.sin(elapsed*5.4+index*1.7)*12).toFixed(1) + " 39 22)"));

      papers.forEach((paper,index) => {
        const y = paper.y + Math.sin(elapsed*paper.speed+index)*8;
        const x = paper.x + Math.cos(elapsed*paper.speed*.72+index)*5;
        const a = paper.rotate + Math.sin(elapsed*paper.speed*.7+index)*2.5;
        paper.node.setAttribute("transform","translate(" + x.toFixed(1) + " " + y.toFixed(1) + ") rotate(" + a.toFixed(1) + ")");
      });
      dust.forEach((node,index) => {
        const y = 520 + ((elapsed*18 + index*97) % 360);
        const x = [430,790,1280,640,1430,920][index] + Math.sin(elapsed*.5+index)*10;
        node.setAttribute("transform","translate(" + (x-[430,790,1280,640,1430,920][index]).toFixed(1) + " " + (y-[500,270,435,650,285,548][index]).toFixed(1) + ")");
        node.setAttribute("opacity",String(.18+.48*(.5+.5*Math.sin(elapsed*1.4+index))));
      });

      const idleY = sunStartY - 19*(.5+.5*Math.sin(elapsed*.025));
      const finalY = mobile.matches ? 478 : 459;
      const rise = launch < 0 ? idleY : idleY + (finalY-idleY)*progress;
      sunOrbit.setAttribute("transform","translate(" + (sunX-567).toFixed(1) + " " + (rise-sunStartY).toFixed(1) + ")");
      sunRays.setAttribute("transform","rotate(" + (elapsed*1.3+progress*14).toFixed(1) + " 567 513)");
      sunDisc.setAttribute("r",String(55+progress*5));
      sunGlow.setAttribute("r",String(150+progress*75));
      wash.setAttribute("opacity",String((.04+progress*.42).toFixed(3)));

      const opening = launch < 0 ? 0 : 410*ease(launch/2.6);
      if (mobile.matches) {
        setTransform(leftCurtain,"translate(" + (550-opening).toFixed(1) + " 0) scale(.45 1)");
        setTransform(rightCurtain,"translate(" + (1035+opening).toFixed(1) + " 0) scale(-.45 1)");
      } else {
        setTransform(leftCurtain,"translate(" + (-opening).toFixed(1) + " 0)");
        setTransform(rightCurtain,"translate(" + (1600+opening).toFixed(1) + " 0) scale(-1 1)");
      }

      if (launch >= 0) {
        perched.setAttribute("opacity",String(1-ease(launch/.48)));
        birds.forEach(item => birdPosition(item,(launch-item.delay)/2.75,elapsed));
        const lineProgress = ease((launch-.68)/2.7);
        route.setAttribute("stroke-dashoffset",String(routeLength*(1-lineProgress)));
        dots.forEach((dot,index) => {
          const lit=clamp((launch-.85-index*.45)/.4,0,1);
          dot.setAttribute("opacity",String(lit*.92));
          dot.setAttribute("r",String((index===3?6:4)+Math.sin(elapsed*4+index)*lit));
        });
        const mapProgress=ease((launch-2.2)/.9);
        map.setAttribute("opacity",String(mapProgress));
        map.setAttribute("transform","translate(" + (mobile.matches?600:0) + " " + ((mobile.matches?698:704)+(1-mapProgress)*34) + ") scale(" + (.72+mapProgress*.22) + ")");
      }
    } else if (launch >= 0) {
      sunOrbit.setAttribute("transform","translate(" + (sunX-567) + " " + ((mobile.matches?478:459)-sunStartY) + ")");
      wash.setAttribute("opacity",".46");
      if (mobile.matches) {
        leftCurtain.setAttribute("transform","translate(140 0) scale(.45 1)");
        rightCurtain.setAttribute("transform","translate(1445 0) scale(-.45 1)");
      } else {
        leftCurtain.setAttribute("transform","translate(-410 0)");
        rightCurtain.setAttribute("transform","translate(2010 0) scale(-1 1)");
      }
      route.setAttribute("stroke-dashoffset","0");
      map.setAttribute("opacity","1");
      perched.setAttribute("opacity","0");
      birds.forEach(item=>item.node.setAttribute("opacity","0"));
    }

    if (!finished && launch > 4.3) finish();
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
})();
