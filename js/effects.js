// Canvas particle fireworks (stars + hearts) for the win screen.
window.Effects = (function () {
  let canvas, ctx, raf, particles, startTime, durationMs, running = false;

  function resize() {
    if (!canvas) return;
    canvas.width = canvas.clientWidth;
    canvas.height = canvas.clientHeight;
  }

  function starPath(c, x, y, r) {
    c.beginPath();
    for (let i = 0; i < 5; i++) {
      const outerAngle = (Math.PI * 2 * i) / 5 - Math.PI / 2;
      const innerAngle = outerAngle + Math.PI / 5;
      const ox = x + Math.cos(outerAngle) * r;
      const oy = y + Math.sin(outerAngle) * r;
      const ix = x + Math.cos(innerAngle) * r * 0.45;
      const iy = y + Math.sin(innerAngle) * r * 0.45;
      if (i === 0) c.moveTo(ox, oy);
      else c.lineTo(ox, oy);
      c.lineTo(ix, iy);
    }
    c.closePath();
  }

  function heartPath(c, x, y, r) {
    c.beginPath();
    c.moveTo(x, y + r * 0.3);
    c.bezierCurveTo(x, y - r * 0.4, x - r, y - r * 0.4, x - r, y + r * 0.1);
    c.bezierCurveTo(x - r, y + r * 0.6, x, y + r, x, y + r * 1.3);
    c.bezierCurveTo(x, y + r, x + r, y + r * 0.6, x + r, y + r * 0.1);
    c.bezierCurveTo(x + r, y - r * 0.4, x, y - r * 0.4, x, y + r * 0.3);
    c.closePath();
  }

  const COLORS = ["#FFD93D", "#FF6B6B", "#4ECDC4", "#6C5CE7", "#FF85C0", "#2ED573", "#45AAF2"];

  function spawnBurst(cx, cy) {
    const count = 18 + Math.floor(Math.random() * 10);
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 2 + Math.random() * 4;
      particles.push({
        x: cx,
        y: cy,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        gravity: 0.06,
        life: 0,
        maxLife: 60 + Math.random() * 40,
        size: 6 + Math.random() * 8,
        shape: Math.random() < 0.5 ? "star" : "heart",
        color: COLORS[Math.floor(Math.random() * COLORS.length)],
        rotation: Math.random() * Math.PI * 2,
        spin: (Math.random() - 0.5) * 0.2
      });
    }
  }

  function tick(now) {
    if (!running) return;
    const elapsed = now - startTime;
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    if (elapsed < durationMs && Math.random() < 0.08) {
      spawnBurst(
        canvas.width * (0.2 + Math.random() * 0.6),
        canvas.height * (0.15 + Math.random() * 0.4)
      );
    }

    particles = particles.filter((p) => p.life < p.maxLife);
    for (const p of particles) {
      p.life++;
      p.vy += p.gravity;
      p.x += p.vx;
      p.y += p.vy;
      p.rotation += p.spin;
      const alpha = Math.max(0, 1 - p.life / p.maxLife);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rotation);
      ctx.fillStyle = p.color;
      if (p.shape === "star") starPath(ctx, 0, 0, p.size);
      else heartPath(ctx, 0, 0, p.size * 0.8);
      ctx.fill();
      ctx.restore();
    }

    if (elapsed < durationMs + 1500) {
      raf = requestAnimationFrame(tick);
    } else {
      running = false;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    }
  }

  function start(canvasEl, durationMsArg) {
    canvas = canvasEl;
    ctx = canvas.getContext("2d");
    resize();
    particles = [];
    durationMs = durationMsArg || 6000;
    startTime = performance.now();
    running = true;
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(tick);
  }

  function stop() {
    running = false;
    cancelAnimationFrame(raf);
    if (ctx && canvas) ctx.clearRect(0, 0, canvas.width, canvas.height);
  }

  window.addEventListener("resize", resize);

  return { start, stop };
})();
