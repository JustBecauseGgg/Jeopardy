/*
  Падающий снег на фоне игры.
  Лёгкий canvas-эффект: не перехватывает клики, не создаёт прокрутку,
  отключается при prefers-reduced-motion и на скрытой вкладке.
*/
(function initSnow() {
  "use strict";

  const canvas = document.getElementById("snowCanvas");
  if (!canvas) return;

  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const COLORS = ["255, 255, 255", "232, 246, 238", "255, 232, 160", "241, 196, 15"];

  let flakes = [];
  let width = 0;
  let height = 0;
  let dpr = 1;
  let rafId = 0;
  let lastTime = 0;
  let started = false;

  function makeFlake(randomY) {
    const depth = Math.random();
    const radius = 0.9 + depth * 2.5;
    const colorRoll = Math.random();
    let color = COLORS[1];
    if (colorRoll > 0.86) color = COLORS[3];
    else if (colorRoll > 0.6) color = COLORS[2];

    return {
      x: Math.random() * width,
      y: randomY ? Math.random() * height : -12,
      r: radius,
      speed: 14 + depth * 46,
      drift: (Math.random() - 0.5) * 16 + 5,
      sway: 0.45 + Math.random() * 0.8,
      phase: Math.random() * Math.PI * 2,
      alpha: 0.22 + depth * 0.5,
      color,
      crystal: radius > 2.35 && Math.random() > 0.6,
      spin: (Math.random() - 0.5) * 0.8,
      angle: Math.random() * Math.PI
    };
  }

  function buildFlakes() {
    const count = Math.max(24, Math.min(90, Math.round((width * height) / 26000)));
    flakes = Array.from({ length: count }, () => makeFlake(true));
  }

  function resize() {
    width = window.innerWidth;
    height = window.innerHeight;
    dpr = Math.min(window.devicePixelRatio || 1, 2);

    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    if (reducedMotion.matches) {
      ctx.clearRect(0, 0, width, height);
      flakes = [];
      return;
    }

    buildFlakes();
    drawFrame(0);
  }

  function drawCrystal(flake) {
    const radius = flake.r * 2.1;
    ctx.save();
    ctx.translate(flake.x, flake.y);
    ctx.rotate(flake.angle);
    ctx.strokeStyle = `rgba(${flake.color}, ${flake.alpha * 0.85})`;
    ctx.lineWidth = 0.75;
    ctx.lineCap = "round";
    ctx.beginPath();
    for (let i = 0; i < 3; i += 1) {
      const angle = (Math.PI / 3) * i;
      ctx.moveTo(-Math.cos(angle) * radius, -Math.sin(angle) * radius);
      ctx.lineTo(Math.cos(angle) * radius, Math.sin(angle) * radius);
    }
    ctx.stroke();
    ctx.restore();
  }

  function drawFlake(flake) {
    if (flake.crystal) {
      drawCrystal(flake);
      return;
    }
    ctx.beginPath();
    ctx.arc(flake.x, flake.y, flake.r, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(${flake.color}, ${flake.alpha})`;
    ctx.fill();
  }

  function update(dt, time) {
    for (const flake of flakes) {
      flake.y += flake.speed * dt;
      flake.x += (flake.drift + Math.sin(flake.phase + time * flake.sway) * 10) * dt;
      flake.angle += flake.spin * dt;

      if (flake.y - flake.r * 2 > height + 10) {
        flake.y = -flake.r * 2 - 6;
        flake.x = Math.random() * width;
      }
      if (flake.x < -20) flake.x = width + 16;
      if (flake.x > width + 20) flake.x = -16;
    }
  }

  // Важно: не читаем reducedMotion.matches внутри кадра. В Chromium чтение
  // .matches из requestAnimationFrame «съедает» отложенное событие change,
  // и тогда при включении «уменьшить движение» на лету снег не очистился бы.
  // За реакцию на смену настройки отвечает только onMotionPreferenceChange.
  function drawFrame(dt) {
    const time = performance.now() / 1000;
    ctx.clearRect(0, 0, width, height);
    if (dt > 0) update(dt, time);
    for (const flake of flakes) drawFlake(flake);
  }

  function tick(now) {
    if (!started) return;
    const dt = Math.min((now - lastTime) / 1000, 0.05);
    lastTime = now;
    drawFrame(dt);
    rafId = window.requestAnimationFrame(tick);
  }

  function start() {
    if (started || reducedMotion.matches) return;
    started = true;
    lastTime = performance.now();
    rafId = window.requestAnimationFrame(tick);
  }

  function stop() {
    started = false;
    if (rafId) window.cancelAnimationFrame(rafId);
    rafId = 0;
  }

  let resizeTimer = 0;
  window.addEventListener("resize", () => {
    window.clearTimeout(resizeTimer);
    resizeTimer = window.setTimeout(resize, 120);
  });

  document.addEventListener("visibilitychange", () => {
    if (document.hidden) stop();
    else start();
  });

  // Событие уже пришло, поэтому reducedMotion.matches здесь актуален:
  // resize() при reduced очищает canvas и flakes, иначе пересобирает снег,
  // а start() сам решит, запускать ли анимацию.
  function onMotionPreferenceChange() {
    stop();
    resize();
    start();
  }

  if (typeof reducedMotion.addEventListener === "function") {
    reducedMotion.addEventListener("change", onMotionPreferenceChange);
  } else if (typeof reducedMotion.addListener === "function") {
    reducedMotion.addListener(onMotionPreferenceChange);
  }

  resize();
  start();
})();
