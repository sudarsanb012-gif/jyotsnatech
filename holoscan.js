/**
 * HoloScan.js — Interactive Rocket Hologram Engine
 * Engineered for Jyotsnatech: Full-Screen Hero Viewport Particle Matrix
 * High-performance, zero-latency particle cloud sampled from rocket coordinates.
 * Coordinated with Jyotsnatech Palette: Royal Blue (#2563EB), Solar Yellow (#FFC72C),
 * Amber (#F59E0B), and Sky Blue (#38BDF8).
 * Features: Kinetic mouse/touch repulsion, orbiting telemetry particles, HUD scanner rings,
 * ascending energetic sparks, and ambient cosmic dust.
 */

(function () {
  'use strict';

  function setupHoloScan() {
    const canvas = document.getElementById('holoscan-canvas');
    const heroSection = document.getElementById('home');
    if (!canvas || !heroSection) return;

    const ctx = canvas.getContext('2d');

    let particleArray = [];
    let baseParticles = [];
    let orbitalParticles = [];
    let cosmicDust = [];
    let globalTime = 0;
    let gridCanvas = null;
    let animationFrameId = null;

    const mouse = {
      x: null,
      y: null,
      radius: 140
    };

    function updateMouse(clientX, clientY) {
      const rect = canvas.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      mouse.x = (clientX - rect.left) * (canvas.width / rect.width);
      mouse.y = (clientY - rect.top) * (canvas.height / rect.height);
    }

    heroSection.addEventListener('mousemove', function (e) {
      updateMouse(e.clientX, e.clientY);
    });

    heroSection.addEventListener('mouseleave', function () {
      mouse.x = null;
      mouse.y = null;
    });

    heroSection.addEventListener('touchstart', function (e) {
      if (e.touches && e.touches.length > 0) {
        updateMouse(e.touches[0].clientX, e.touches[0].clientY);
      }
    }, { passive: true });

    heroSection.addEventListener('touchmove', function (e) {
      if (e.touches && e.touches.length > 0) {
        updateMouse(e.touches[0].clientX, e.touches[0].clientY);
      }
    }, { passive: true });

    heroSection.addEventListener('touchend', function () {
      setTimeout(function () {
        mouse.x = null;
        mouse.y = null;
      }, 500);
    });

    heroSection.addEventListener('touchcancel', function () {
      mouse.x = null;
      mouse.y = null;
    });

    // 1. Subtle Telemetry Grid (Royal Blue & Amber coordinate tint)
    function buildGridCanvas() {
      gridCanvas = document.createElement('canvas');
      gridCanvas.width = canvas.width;
      gridCanvas.height = canvas.height;
      const gctx = gridCanvas.getContext('2d');
      const gridSize = 64;

      gctx.strokeStyle = 'rgba(37, 99, 235, 0.04)';
      gctx.lineWidth = 0.6;
      gctx.beginPath();
      for (let x = 0; x <= canvas.width; x += gridSize) {
        gctx.moveTo(x, 0);
        gctx.lineTo(x, canvas.height);
      }
      for (let y = 0; y <= canvas.height; y += gridSize) {
        gctx.moveTo(0, y);
        gctx.lineTo(canvas.width, y);
      }
      gctx.stroke();

      // Telemetry coordinate crosshairs at grid intersections
      gctx.fillStyle = 'rgba(255, 199, 44, 0.12)';
      for (let x = gridSize * 2; x < canvas.width; x += gridSize * 3) {
        for (let y = gridSize * 2; y < canvas.height; y += gridSize * 3) {
          gctx.fillRect(x - 2, y - 2, 4, 4);
        }
      }
    }

    // 2. Ambient Cosmic Dust & Micro-Sparkles (Royal Blue, Solar Yellow, Amber, Sky Blue)
    class CosmicStar {
      constructor() {
        this.reset();
        this.y = Math.random() * canvas.height;
      }

      reset() {
        this.x = Math.random() * canvas.width;
        this.y = Math.random() * canvas.height;
        this.size = Math.random() * 1.6 + 0.4;
        this.baseAlpha = Math.random() * 0.5 + 0.2;
        this.speedY = (Math.random() - 0.5) * 0.2;
        this.speedX = (Math.random() - 0.5) * 0.2;
        this.twinkleSpeed = Math.random() * 0.035 + 0.01;
        this.twinkleOffset = Math.random() * Math.PI * 2;
        const colorType = Math.random();
        if (colorType < 0.45) {
          this.color = '37, 99, 235';   // Royal Blue
        } else if (colorType < 0.75) {
          this.color = '255, 199, 44';  // Solar Yellow
        } else if (colorType < 0.90) {
          this.color = '56, 189, 248';  // Sky Blue
        } else {
          this.color = '245, 158, 11';  // Warm Amber
        }
      }

      update() {
        this.x += this.speedX;
        this.y += this.speedY;
        if (this.x < 0 || this.x > canvas.width || this.y < 0 || this.y > canvas.height) {
          this.reset();
        }
      }

      draw() {
        const alpha = this.baseAlpha * (Math.sin(globalTime * this.twinkleSpeed + this.twinkleOffset) * 0.35 + 0.65);
        ctx.fillStyle = `rgba(${this.color}, ${alpha.toFixed(2)})`;
        ctx.beginPath();
        ctx.arc(this.x, this.y, this.size, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    function initCosmicDust() {
      cosmicDust = [];
      const count = Math.min(220, Math.floor((canvas.width * canvas.height) / 10000));
      for (let i = 0; i < count; i++) {
        cosmicDust.push(new CosmicStar());
      }
    }

    // 3. Rocket Hologram Particle with Physics & Glitch Dynamics
    class RocketParticle {
      constructor(originX, originY, brightness, colorBucket) {
        this.x = originX + (Math.random() - 0.5) * 80;
        this.y = originY + (Math.random() - 0.5) * 80;
        this.originX = originX;
        this.originY = originY;

        this.baseBrightness = brightness / 255;
        this.size = this.baseBrightness * 2.4 + 0.7;
        this.baseAlpha = Math.min(1, this.baseBrightness * 0.95 + 0.2);
        this.alpha = 0;

        this.colorBucket = colorBucket || 0;

        this.ease = 0.048 + Math.random() * 0.02;
        this.friction = 0.90;
        this.vx = 0;
        this.vy = 0;

        this.glitchX = 0;
        this.glitchY = 0;
        this.glitchTimer = 0;

        this.flickerOffset = Math.random() * Math.PI * 2;
        this.flickerSpeed = Math.random() * 0.04 + 0.01;
      }

      update() {
        if (this.alpha < this.baseAlpha) this.alpha += 0.02;

        // Kinetic mouse repulsion physics
        if (mouse.x !== null) {
          const dx = mouse.x - this.x;
          const dy = mouse.y - this.y;
          const dist2 = dx * dx + dy * dy;
          const r2 = mouse.radius * mouse.radius;
          if (dist2 < r2) {
            const dist = Math.sqrt(dist2);
            const force = (mouse.radius - dist) / mouse.radius;
            const power = force * force * 6.2;
            this.vx -= (dx / dist) * power;
            this.vy -= (dy / dist) * power;
          }
        }

        this.vx += (this.originX - this.x) * this.ease;
        this.vy += (this.originY - this.y) * this.ease;
        this.vx *= this.friction;
        this.vy *= this.friction;
        this.x += this.vx;
        this.y += this.vy;

        // Occasional micro-glitch for sci-fi holographic realism
        this.glitchTimer--;
        if (this.glitchTimer <= 0) {
          if (Math.random() < 0.0018) {
            this.glitchX = (Math.random() - 0.5) * 7;
            this.glitchY = (Math.random() - 0.5) * 4;
            this.glitchTimer = Math.floor(Math.random() * 4) + 1;
          } else {
            this.glitchX = 0;
            this.glitchY = 0;
          }
        }
      }
    }

    // High performance batched rendering
    function drawRocketParticlesBatched() {
      if (particleArray.length === 0) return;

      const buckets = [[], [], []];
      for (let i = 0; i < particleArray.length; i++) {
        const p = particleArray[i];
        if (p.alpha < 0.01 || p.size < 0.25) continue;
        const bIdx = p.colorBucket < 3 ? p.colorBucket : 0;
        buckets[bIdx].push(p);
      }

      // Brand Color Palette:
      // 0: Deep Royal Blue
      // 1: Solar Yellow & Gold Glow
      // 2: Electric Sky Blue
      const colors = [
        (a) => `rgba(37, 99, 235, ${a})`,    // Royal Blue
        (a) => `rgba(255, 199, 44, ${a})`,   // Solar Yellow
        (a) => `rgba(56, 189, 248, ${a})`    // Sky Blue
      ];

      for (let b = 0; b < 3; b++) {
        const list = buckets[b];
        if (list.length === 0) continue;

        const colorFn = colors[b];
        const alphaGroups = [[], [], [], []];

        for (let i = 0; i < list.length; i++) {
          const p = list[i];
          const flicker = Math.sin(globalTime * p.flickerSpeed + p.flickerOffset) * 0.12 + 0.88;
          const a = Math.min(p.alpha * flicker, 1);
          const level = Math.min(3, Math.floor(a * 4));
          alphaGroups[level].push({ p, a });
        }

        for (let g = 0; g < 4; g++) {
          const group = alphaGroups[g];
          if (group.length === 0) continue;

          const avgAlpha = Math.min(1, ((g + 0.6) / 4) * 1.15);
          ctx.fillStyle = colorFn(avgAlpha.toFixed(2));
          ctx.beginPath();

          for (let j = 0; j < group.length; j++) {
            const item = group[j];
            const px = item.p.x + item.p.glitchX;
            const py = item.p.y + item.p.glitchY;
            ctx.moveTo(px + item.p.size, py);
            ctx.arc(px, py, item.p.size, 0, Math.PI * 2);
          }
          ctx.fill();
        }
      }
    }

    // 4. Orbiting Telemetry Particles (Encircling the Rocket)
    class OrbitalParticle {
      constructor(cx, cy, radius, dpr) {
        this.cx = cx;
        this.cy = cy;
        this.radius = radius;
        this.angle = Math.random() * Math.PI * 2;
        this.speed = (Math.random() * 0.006 + 0.003) * (Math.random() < 0.5 ? 1 : -1);
        this.size = (Math.random() * 2.0 + 0.6) * dpr;
        this.alpha = Math.random() * 0.55 + 0.35;
        this.yScale = 0.28;
        this.isBlue = Math.random() > 0.5;
      }

      update() {
        this.angle += this.speed;
      }

      getPos() {
        return {
          x: this.cx + Math.cos(this.angle) * this.radius,
          y: this.cy + Math.sin(this.angle) * this.radius * this.yScale
        };
      }
    }

    function drawOrbitalsBatched() {
      if (orbitalParticles.length === 0) return;
      for (let i = 0; i < orbitalParticles.length; i++) {
        const p = orbitalParticles[i];
        const pos = p.getPos();
        ctx.fillStyle = p.isBlue 
          ? `rgba(37, 99, 235, ${p.alpha.toFixed(2)})` 
          : `rgba(255, 199, 44, ${p.alpha.toFixed(2)})`;
        ctx.beginPath();
        ctx.arc(pos.x, pos.y, p.size, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // 5. Hologram Projector Rings (Subtle Elliptical HUD)
    function drawHudRings(cx, cy, dpr) {
      ctx.save();
      const ringW = 280 * dpr;
      const ringH = ringW * 0.3;

      // Base HUD Ring 1 (Royal Blue)
      ctx.strokeStyle = 'rgba(37, 99, 235, 0.20)';
      ctx.lineWidth = 1 * dpr;
      ctx.setLineDash([8 * dpr, 6 * dpr]);
      ctx.beginPath();
      ctx.ellipse(cx, cy + 90 * dpr, ringW, ringH, 0, 0, Math.PI * 2);
      ctx.stroke();

      // Base HUD Ring 2 (Solar Yellow / Gold)
      ctx.strokeStyle = 'rgba(255, 199, 44, 0.24)';
      ctx.lineWidth = 1 * dpr;
      ctx.setLineDash([4 * dpr, 8 * dpr]);
      ctx.beginPath();
      ctx.ellipse(cx, cy + 90 * dpr, ringW * 0.75, ringH * 0.75, 0, 0, Math.PI * 2);
      ctx.stroke();

      ctx.restore();
    }

    let rocketMetrics = { cx: 0, cy: 0, drawW: 0, drawH: 0 };

    function initHoloScan() {
      const rect = heroSection.getBoundingClientRect();
      const cssW = heroSection.offsetWidth || window.innerWidth || 1200;
      const cssH = heroSection.offsetHeight || window.innerHeight || 800;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);

      canvas.width = Math.round(cssW * dpr);
      canvas.height = Math.round(cssH * dpr);

      const isDesktop = cssW >= 1024;
      // Position the rocket on the right side on desktop, center on mobile
      const cx = isDesktop ? canvas.width * 0.68 : canvas.width * 0.5;
      const cy = isDesktop ? canvas.height * 0.48 : canvas.height * 0.60;

      // Responsive rocket hologram scale
      const targetW = isDesktop 
        ? Math.min(canvas.width * 0.65, 1050 * dpr)
        : Math.min(canvas.width * 0.94, 640 * dpr);

      // Aspect ratio of the sampled rocket (1024 / 571 = 1.793)
      const targetH = targetW / 1.793;

      const startX = Math.round(cx - targetW / 2);
      const startY = Math.round(cy - targetH / 2);
      const baseY = startY + targetH;

      rocketMetrics = { cx, cy, baseY, drawW: targetW, drawH: targetH };

      particleArray = [];

      const rawPoints = window.ROCKET_HOLO_POINTS || [];
      for (let i = 0; i < rawPoints.length; i++) {
        const pt = rawPoints[i];
        const originX = startX + pt[0] * targetW;
        const originY = startY + pt[1] * targetH;
        particleArray.push(new RocketParticle(originX, originY, pt[2], pt[3]));
      }

      // Orbiting particles encircling the rocket
      orbitalParticles = [];
      const orbitCount = 24;
      for (let i = 0; i < orbitCount; i++) {
        orbitalParticles.push(new OrbitalParticle(cx, cy, 250 * dpr + Math.random() * 80 * dpr, dpr));
      }

      initCosmicDust();
      buildGridCanvas();
    }

    function animate() {
      globalTime++;

      ctx.clearRect(0, 0, canvas.width, canvas.height);
      const dpr = Math.min(window.devicePixelRatio || 1, 2);

      // 0. Static telemetry grid
      if (gridCanvas) {
        ctx.drawImage(gridCanvas, 0, 0);
      }

      // 1. HUD Rings at base
      drawHudRings(rocketMetrics.cx, rocketMetrics.cy, dpr);

      // 2. Ambient Cosmic Dust
      for (let i = 0; i < cosmicDust.length; i++) {
        cosmicDust[i].update();
        cosmicDust[i].draw();
      }

      // 3. Orbital Particles
      for (let i = 0; i < orbitalParticles.length; i++) {
        orbitalParticles[i].update();
      }
      drawOrbitalsBatched();

      // 4. Rocket Hologram Particles
      for (let i = 0; i < particleArray.length; i++) {
        if (Math.random() > 0.975) {
          particleArray[i].x += (Math.random() - 0.5) * 0.35;
          particleArray[i].y += (Math.random() - 0.5) * 0.35;
        }
        particleArray[i].update();
      }
      drawRocketParticlesBatched();

      animationFrameId = requestAnimationFrame(animate);
    }

    // Launch immediately
    initHoloScan();
    animate();

    let resizeTimer;
    window.addEventListener('resize', function () {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(function () {
        initHoloScan();
      }, 150);
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', setupHoloScan);
  } else {
    setupHoloScan();
  }
})();
