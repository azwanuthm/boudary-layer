// src/simulation.js
// Enjin Visualisasi Canvas 2D 60 FPS:
// 1) FlatPlateSimulation (Tab 1: 3 Rejim + δ & δ_t + Skala Y + Prob Interaktif)
// 2) LectureDemoSimulation (Tab 2A: Demonstrasi Kuliah 4 Babak + Dye Line Ungu)
// 3) PrandtlLabSimulation (Tab 2B: Makmal Interaktif Nombor Prandtl Pr = 0.01..1000)

import {
  calcLocalStation,
  smoothBlend,
  uStarLaminar,
  uStarTurbulent,
  uStarBlended,
  thermalToVelRatio,
} from './physics.js';

function thermalColor(warmthFrac, isHeating = true) {
  const t = Math.max(0, Math.min(1, warmthFrac));
  if (isHeating) {
    // Biru sejuk -> oren -> merah panas
    const r = Math.round(2 + (234 - 2) * t);
    const g = Math.round(132 + (68 - 132) * t);
    const b = Math.round(199 + (18 - 199) * t);
    return `rgb(${r},${g},${b})`;
  }
  // Penyejukan plat (T_s < T_inf): merah/oren -> biru sejuk dekat dinding
  const r = Math.round(220 + (2 - 220) * t);
  const g = Math.round(75 + (132 - 75) * t);
  const b = Math.round(38 + (225 - 38) * t);
  return `rgb(${r},${g},${b})`;
}

function drawPill(ctx, cx, cy, text, bg, border, fg, fontSize = 10) {
  ctx.save();
  ctx.font = `700 ${fontSize}px Inter, system-ui, sans-serif`;
  const tw = ctx.measureText(text).width;
  const pw = tw + 14;
  const ph = fontSize + 8;
  const rx = cx - pw / 2;
  const ry = cy - ph / 2;

  ctx.fillStyle = bg;
  ctx.strokeStyle = border;
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.roundRect(rx, ry, pw, ph, ph / 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = fg;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, cx, cy + 0.5);
  ctx.restore();
}

function drawArrow(ctx, x1, y1, x2, y2, head = 5) {
  const angle = Math.atan2(y2 - y1, x2 - x1);
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(x2, y2);
  ctx.lineTo(x2 - head * Math.cos(angle - Math.PI / 6), y2 - head * Math.sin(angle - Math.PI / 6));
  ctx.lineTo(x2 - head * Math.cos(angle + Math.PI / 6), y2 - head * Math.sin(angle + Math.PI / 6));
  ctx.closePath();
  ctx.fill();
}

function drawGrid(ctx, w, h) {
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = '#e2e8f0';
  ctx.lineWidth = 1;
  for (let gx = 0; gx < w; gx += 28) {
    ctx.beginPath();
    ctx.moveTo(gx, 0);
    ctx.lineTo(gx, h);
    ctx.stroke();
  }
  for (let gy = 0; gy < h; gy += 28) {
    ctx.beginPath();
    ctx.moveTo(0, gy);
    ctx.lineTo(w, gy);
    ctx.stroke();
  }
}

function drawPlate(ctx, x0, x1, y0, plateH, label, isHot = false, isCold = false) {
  const w = x1 - x0;
  ctx.save();
  if (isHot) {
    const grad = ctx.createLinearGradient(0, y0, 0, y0 + plateH);
    grad.addColorStop(0, '#ea580c');
    grad.addColorStop(0.35, '#9a3412');
    grad.addColorStop(1, '#1e293b');
    ctx.fillStyle = grad;
  } else if (isCold) {
    const grad = ctx.createLinearGradient(0, y0, 0, y0 + plateH);
    grad.addColorStop(0, '#0284c7');
    grad.addColorStop(0.4, '#0369a1');
    grad.addColorStop(1, '#0f172a');
    ctx.fillStyle = grad;
  } else {
    ctx.fillStyle = '#0f172a';
  }
  ctx.beginPath();
  ctx.roundRect(x0, y0, w, plateH, 2);
  ctx.fill();

  // Garisan serong halus (hatching)
  ctx.save();
  ctx.beginPath();
  ctx.rect(x0, y0, w, plateH);
  ctx.clip();
  ctx.strokeStyle = 'rgba(255,255,255,0.14)';
  ctx.lineWidth = 1.4;
  for (let hx = x0 - plateH; hx < x1 + plateH; hx += 12) {
    ctx.beginPath();
    ctx.moveTo(hx, y0 + plateH);
    ctx.lineTo(hx + plateH, y0);
    ctx.stroke();
  }
  ctx.restore();

  ctx.strokeStyle = isHot ? '#dc2626' : (isCold ? '#38bdf8' : '#0f172a');
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.lineTo(x1, y0);
  ctx.stroke();

  ctx.fillStyle = isHot ? '#ffedd5' : '#e2e8f0';
  ctx.font = '700 10px Inter, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, (x0 + x1) / 2, y0 + plateH / 2 + 0.5);
  ctx.restore();
}

// =========================================================================
// 1. SIMULASI UTAMA PLAT RATA (TAB 1)
// =========================================================================
export class FlatPlateSimulation {
  constructor(canvas, onProbeChange) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.onProbeChange = onProbeChange;

    this.res = null;
    this.paused = false;
    this.showTrails = true;
    this.showThermalLayer = true;
    this.quizMode = false;

    this.isDragging = false;
    this.time = 0;
    this.width = 640;
    this.height = 330;
    this.box = { x0: 66, x1: 608, y0: 274, maxH: 205 };

    this.particles = [];
    this._initParticles(105);
    this._bindEvents();
    this.resize();
  }

  _initParticles(count) {
    this.particles = [];
    const rows = 9;
    const cols = Math.ceil(count / rows);
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        this.particles.push({
          xFrac: (c + (r % 2) * 0.45) / cols,
          yNorm: 0.05 + (r / rows) * 0.90, // 0 = top, 1 = plate
          yOriginNorm: 0.05 + (r / rows) * 0.90,
          phase: (r * 1.7 + c * 2.3) % (Math.PI * 2),
          freq: 6.5 + (c % 4) * 1.8,
        });
      }
    }
  }

  _bindEvents() {
    const getXFromEvent = (e) => {
      if (!this.res) return 0.5;
      const rect = this.canvas.getBoundingClientRect();
      const clientX = e.touches ? e.touches[0].clientX : e.clientX;
      const px = clientX - rect.left;
      const frac = (px - this.box.x0) / Math.max(1, this.box.x1 - this.box.x0);
      const clamped = Math.max(0.02, Math.min(1, frac));
      return Number((clamped * this.res.params.L).toFixed(2));
    };

    this.canvas.addEventListener('pointerdown', (e) => {
      this.isDragging = true;
      this.canvas.setPointerCapture(e.pointerId);
      const nx = getXFromEvent(e);
      if (this.onProbeChange) this.onProbeChange(nx);
    });

    this.canvas.addEventListener('pointermove', (e) => {
      if (!this.isDragging) return;
      const nx = getXFromEvent(e);
      if (this.onProbeChange) this.onProbeChange(nx);
    });

    const stop = () => { this.isDragging = false; };
    this.canvas.addEventListener('pointerup', stop);
    this.canvas.addEventListener('pointercancel', stop);
    this.canvas.addEventListener('pointerleave', stop);
    window.addEventListener('resize', () => this.resize());
  }

  resize() {
    const parent = this.canvas.parentElement;
    if (!parent) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const rect = parent.getBoundingClientRect();
    const w = Math.max(320, rect.width);
    const h = Math.max(315, Math.min(355, Math.round(w * 0.55)));

    this.width = w;
    this.height = h;
    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(h * dpr);
    this.canvas.style.width = `${w}px`;
    this.canvas.style.height = `${h}px`;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const x0 = Math.max(58, Math.round(w * 0.105));
    const x1 = w - Math.max(20, Math.round(w * 0.04));
    const y0 = h - 54;
    const maxH = y0 - 66;
    this.box = { x0, x1, y0, maxH };
    if (this.res) this.draw();
  }

  setData(res) {
    this.res = res;
    if (this.paused) this.draw();
  }

  setOptions({ paused, showTrails, showThermalLayer, quizMode } = {}) {
    if (typeof paused === 'boolean') this.paused = paused;
    if (typeof showTrails === 'boolean') this.showTrails = showTrails;
    if (typeof showThermalLayer === 'boolean') this.showThermalLayer = showThermalLayer;
    if (typeof quizMode === 'boolean') this.quizMode = quizMode;
    this.draw();
  }

  getVerticalExaggeration() {
    if (!this.res) return 1;
    const { x0, x1, maxH } = this.box;
    const pxPerMmX = (x1 - x0) / (this.res.params.L * 1000);
    const pxPerMmY = maxH / this.res.yScaleMaxMm;
    return pxPerMmY / Math.max(pxPerMmX, 1e-6);
  }

  xToPx(x) {
    const { x0, x1 } = this.box;
    return x0 + (x / this.res.params.L) * (x1 - x0);
  }

  mmToPxY(mm) {
    return Math.min(this.box.maxH + 14, (mm / this.res.yScaleMaxMm) * this.box.maxH);
  }

  step(dt) {
    if (this.paused || !this.res) return;
    this.time += dt;

    const { x0, x1, y0, maxH } = this.box;
    const L = this.res.params.L;
    const U = this.res.params.uInf;
    const baseSpeedFrac = 0.14 + 0.18 * Math.log10(1 + U * 1.4);

    for (const p of this.particles) {
      const px = p.xFrac * this.width;
      let uScale = 1.0;
      let vNormRate = 0;

      if (px >= x0 && px <= x1) {
        const xM = ((px - x0) / (x1 - x0)) * L;
        const st = calcLocalStation(xM, this.res.params);
        const dPx = this.mmToPxY(st.deltaMm);
        const py = (y0 - maxH) + p.yNorm * maxH;
        const distWall = Math.max(0, y0 - py);

        if (distWall < dPx && dPx > 2) {
          const eta = distWall / dPx;
          const uR = uStarBlended(eta, st.alpha);
          const damp = Math.sin(Math.PI * eta);

          if (st.regime === 'laminar') {
            uScale = Math.max(0.04, uR);
            vNormRate = -0.055 * eta * (1 - eta);
          } else if (st.regime === 'transition') {
            uScale = Math.max(0.05, uR);
            vNormRate = 0.24 * st.alpha * Math.sin(0.075 * px - 8.2 * this.time) * damp;
          } else {
            const uFluct = 0.14 * Math.sin(p.freq * this.time + p.phase) * damp;
            const vFluct = 0.32 * Math.sin(p.freq * 1.25 * this.time + p.phase + 0.045 * px) * damp;
            uScale = Math.max(0.04, uR + uFluct);
            vNormRate = vFluct;
          }
        }
      }

      p.lastUScale = uScale;
      p.lastVRate = vNormRate;
      p.xFrac += baseSpeedFrac * uScale * dt;
      p.yNorm += vNormRate * dt;

      if (p.yNorm > 0.985) p.yNorm = 0.985;
      if (p.yNorm < 0.02) p.yNorm = 0.02;

      if (p.xFrac > 1.02) {
        p.xFrac = -0.02;
        p.yNorm = p.yOriginNorm;
      }
    }
  }

  draw() {
    const ctx = this.ctx;
    const res = this.res;
    if (!res) return;

    const { x0, x1, y0, maxH } = this.box;
    const L = res.params.L;
    const isHot = res.params.Ts > res.params.Tinf + 0.2;
    const isCold = res.params.Ts < res.params.Tinf - 0.2;

    ctx.clearRect(0, 0, this.width, this.height);
    drawGrid(ctx, this.width, this.height);

    // 1. Lorekan 3 Zon (Laminar, Peralihan, Bergelora)
    const pxC1 = Math.max(x0, Math.min(x1, this.xToPx(res.x_c1)));
    const pxC2 = Math.max(x0, Math.min(x1, this.xToPx(res.x_c2)));

    if (!res.params.tripped) {
      if (pxC1 > x0) {
        ctx.fillStyle = 'rgba(239, 246, 255, 0.65)';
        ctx.fillRect(x0, 44, pxC1 - x0, y0 - 44);
      }
      if (pxC2 > pxC1) {
        ctx.fillStyle = 'rgba(255, 251, 235, 0.85)';
        ctx.fillRect(pxC1, 44, pxC2 - pxC1, y0 - 44);
      }
      if (x1 > pxC2) {
        ctx.fillStyle = 'rgba(255, 241, 242, 0.70)';
        ctx.fillRect(pxC2, 44, x1 - pxC2, y0 - 44);
      }
    } else {
      ctx.fillStyle = 'rgba(255, 241, 242, 0.72)';
      ctx.fillRect(x0, 44, x1 - x0, y0 - 44);
    }

    // 2. Paksi Y Dinamik (mm) di sebelah kiri
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x0, y0 - maxH - 8);
    ctx.stroke();

    ctx.fillStyle = '#64748b';
    ctx.font = '600 9.5px JetBrains Mono, monospace';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    [0, 0.5, 1].forEach((f) => {
      const py = y0 - f * maxH;
      const valMm = Math.round(f * res.yScaleMaxMm);
      ctx.beginPath();
      ctx.moveTo(x0 - 4, py);
      ctx.lineTo(x0, py);
      ctx.stroke();
      ctx.fillText(`${valMm}mm`, x0 - 7, py);
    });

    // 3. Kawasan & Lengkung Lapisan Terma δ_t(x) (jika aktif)
    if (this.showThermalLayer) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(x0, 42, x1 - x0, y0 - 42);
      ctx.clip();

      ctx.beginPath();
      ctx.moveTo(x0, y0);
      res.stations.forEach((s) => {
        ctx.lineTo(this.xToPx(s.x), y0 - this.mmToPxY(s.deltaTMm));
      });
      ctx.lineTo(x1, y0);
      ctx.closePath();

      const tGrad = ctx.createLinearGradient(0, y0, 0, y0 - maxH);
      if (isCold) {
        tGrad.addColorStop(0, 'rgba(14, 165, 233, 0.30)');
        tGrad.addColorStop(1, 'rgba(186, 230, 253, 0.04)');
      } else {
        tGrad.addColorStop(0, 'rgba(234, 88, 12, 0.32)');
        tGrad.addColorStop(0.5, 'rgba(249, 115, 22, 0.14)');
        tGrad.addColorStop(1, 'rgba(254, 215, 170, 0.03)');
      }
      ctx.fillStyle = tGrad;
      ctx.fill();

      // Garis lengkung putus-putus δ_t(x)
      ctx.strokeStyle = isCold ? '#0284c7' : '#ea580c';
      ctx.lineWidth = 2.2;
      ctx.setLineDash([6, 4]);
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      res.stations.forEach((s) => {
        ctx.lineTo(this.xToPx(s.x), y0 - this.mmToPxY(s.deltaTMm));
      });
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    }

    // 4. Lengkung Lapisan Halaju δ(x) 3 Segmen (Laminar / Peralihan / Bergelora)
    const segs = { laminar: [], transition: [], turbulent: [] };
    segs[res.params.tripped ? 'turbulent' : 'laminar'].push({ px: x0, py: y0 });
    res.stations.forEach((s) => {
      segs[s.regime].push({ px: this.xToPx(s.x), py: y0 - this.mmToPxY(s.deltaMm) });
    });
    if (segs.laminar.length && segs.transition.length) segs.transition.unshift(segs.laminar[segs.laminar.length - 1]);
    if (segs.transition.length && segs.turbulent.length) segs.turbulent.unshift(segs.transition[segs.transition.length - 1]);
    else if (segs.laminar.length && segs.turbulent.length) segs.turbulent.unshift(segs.laminar[segs.laminar.length - 1]);

    const segColors = {
      laminar: { fill: 'rgba(14, 165, 233, 0.14)', stroke: '#0284c7' },
      transition: { fill: 'rgba(245, 158, 11, 0.16)', stroke: '#d97706' },
      turbulent: { fill: 'rgba(244, 63, 94, 0.15)', stroke: '#e11d48' },
    };

    ['laminar', 'transition', 'turbulent'].forEach((k) => {
      const pts = segs[k];
      if (pts.length < 2) return;
      ctx.beginPath();
      ctx.moveTo(pts[0].px, pts[0].py);
      for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].px, pts[i].py);
      ctx.lineTo(pts[pts.length - 1].px, y0);
      ctx.lineTo(pts[0].px, y0);
      ctx.closePath();
      ctx.fillStyle = segColors[k].fill;
      ctx.fill();

      ctx.beginPath();
      ctx.moveTo(pts[0].px, pts[0].py);
      for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].px, pts[i].py);
      ctx.strokeStyle = segColors[k].stroke;
      ctx.lineWidth = 2.8;
      ctx.stroke();
    });

    // Gelombang Tollmien-Schlichting halus dalam zon Peralihan
    if (!res.params.tripped && pxC2 - pxC1 > 24) {
      ctx.save();
      ctx.strokeStyle = 'rgba(180, 83, 9, 0.65)';
      ctx.lineWidth = 1.4;
      ctx.setLineDash([3, 2]);
      ctx.beginPath();
      for (let px = pxC1 + 3; px <= pxC2 - 3; px += 4) {
        const f = (px - pxC1) / (pxC2 - pxC1);
        const xM = ((px - x0) / (x1 - x0)) * L;
        const dPx = this.mmToPxY(calcLocalStation(xM, res.params).deltaMm);
        const amp = Math.min(dPx * 0.22, 2 + 5 * f);
        const wy = y0 - dPx * 0.48 + Math.sin(f * Math.PI * 5 - this.time * 4) * amp;
        if (px === pxC1 + 3) ctx.moveTo(px, wy);
        else ctx.lineTo(px, wy);
      }
      ctx.stroke();
      ctx.restore();
    }

    // Sublapisan Likat (Viscous Sublayer) dalam Zon Bergelora
    const turbStartPx = res.params.tripped ? x0 : pxC2;
    if (x1 - turbStartPx > 12) {
      ctx.beginPath();
      ctx.moveTo(turbStartPx, y0);
      for (let px = turbStartPx; px <= x1; px += 12) {
        const xM = Math.max(0.01, ((px - x0) / (x1 - x0)) * L);
        const dPx = this.mmToPxY(calcLocalStation(xM, res.params).deltaMm);
        const subH = Math.max(4.5, dPx * 0.08);
        ctx.lineTo(px, y0 - subH);
      }
      ctx.lineTo(x1, y0);
      ctx.closePath();
      ctx.fillStyle = 'rgba(136, 19, 55, 0.34)';
      ctx.fill();
    }

    // 5. Zarah Bendalir & Jejak Halaju (60 FPS)
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, this.width, y0 - 1.5);
    ctx.clip();

    for (const p of this.particles) {
      const px = p.xFrac * this.width;
      const py = (y0 - maxH) + p.yNorm * maxH;
      let col = '#0284c7';

      if (px >= x0 && px <= x1) {
        const xM = ((px - x0) / (x1 - x0)) * L;
        const st = calcLocalStation(xM, res.params);
        const dPx = this.mmToPxY(st.deltaMm);
        const dTPx = this.mmToPxY(st.deltaTMm);
        const distWall = Math.max(0, y0 - py);

        if (this.showThermalLayer && (isHot || isCold) && distWall < dTPx && dTPx > 2) {
          const etaT = distWall / dTPx;
          const warmth = 1 - uStarBlended(etaT, st.alpha);
          col = thermalColor(warmth, isHot);
        } else if (distWall < dPx && dPx > 2) {
          const eta = distWall / dPx;
          if (st.regime === 'laminar') col = '#0ea5e9';
          else if (st.regime === 'transition') col = '#d97706';
          else col = eta < 0.09 ? '#881337' : '#e11d48';
        }
      }

      if (this.showTrails) {
        const uLen = Math.max(4, 20 * (p.lastUScale ?? 1));
        const vLen = (p.lastVRate ?? 0) * 18;
        ctx.strokeStyle = col;
        ctx.globalAlpha = 0.45;
        ctx.lineWidth = 2.0;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(px - uLen, py - vLen);
        ctx.lineTo(px, py);
        ctx.stroke();
        ctx.globalAlpha = 1;
      }

      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.arc(px, py, 2.6, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // 6. Penanda Sempadan x_c1 dan x_c2
    if (!res.params.tripped) {
      if (res.x_c1 > 0.02 && res.x_c1 < L) {
        ctx.save();
        ctx.strokeStyle = '#94a3b8';
        ctx.lineWidth = 1.4;
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.moveTo(pxC1, 44);
        ctx.lineTo(pxC1, y0);
        ctx.stroke();
        ctx.restore();
        drawPill(ctx, pxC1, 52, `x_c1=${res.x_c1.toFixed(2)}m`, '#ffffff', '#cbd5e1', '#334155', 9);
      }
      if (res.x_c2 > 0.02 && res.x_c2 < L) {
        ctx.save();
        ctx.strokeStyle = '#94a3b8';
        ctx.lineWidth = 1.4;
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.moveTo(pxC2, 44);
        ctx.lineTo(pxC2, y0);
        ctx.stroke();
        ctx.restore();
        const yB = (pxC2 - pxC1 < 76) ? 72 : 52;
        drawPill(ctx, pxC2, yB, `x_c2=${res.x_c2.toFixed(2)}m`, '#ffffff', '#cbd5e1', '#334155', 9);
      }
    } else {
      // Simbol wayar pengganggu (trip wire) pada x = 0
      ctx.fillStyle = '#dc2626';
      ctx.beginPath();
      ctx.arc(x0 + 3, y0 - 4, 4.5, 0, Math.PI * 2);
      ctx.fill();
      drawPill(ctx, x0 + 52, 52, '⚡ Trip Wire (x=0)', '#fee2e2', '#dc2626', '#991b1b', 9);
    }

    // 7. Garis Prob Interaktif + Profil Halaju Mini pada Prob
    const pX = this.xToPx(res.probe.x);
    const pDPx = this.mmToPxY(res.probe.deltaMm);
    const pYDot = y0 - pDPx;

    ctx.save();
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 1.8;
    ctx.setLineDash([5, 4]);
    ctx.beginPath();
    ctx.moveTo(pX, 34);
    ctx.lineTo(pX, y0);
    ctx.stroke();
    ctx.setLineDash([]);

    // Profil halaju mini di sebelah kanan prob
    if (pDPx > 16) {
      const vecW = Math.min(44, Math.max(20, x1 - pX - 4));
      ctx.strokeStyle = '#0f172a';
      ctx.fillStyle = 'rgba(15, 23, 42, 0.10)';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(pX, y0);
      for (let i = 1; i <= 20; i++) {
        const eta = i / 20;
        const uR = uStarBlended(eta, res.probe.alpha);
        ctx.lineTo(pX + uR * vecW, y0 - eta * pDPx);
      }
      ctx.lineTo(pX, y0 - pDPx);
      ctx.closePath();
      ctx.fill();

      ctx.beginPath();
      ctx.moveTo(pX, y0);
      for (let i = 1; i <= 20; i++) {
        const eta = i / 20;
        const uR = uStarBlended(eta, res.probe.alpha);
        ctx.lineTo(pX + uR * vecW, y0 - eta * pDPx);
      }
      ctx.stroke();
    }

    // Titik δ pada prob
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(pX, pYDot, 4.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    const clampedHandleX = Math.max(x0 + 36, Math.min(x1 - 36, pX));
    drawPill(ctx, clampedHandleX, 20, `Prob x = ${res.probe.x.toFixed(2)} m`, '#0f172a', '#475569', '#ffffff', 10);
    ctx.restore();

    // 8. Lencana Skala Menegak Dibesarkan (Vertical Exaggeration!) di kanan atas
    const exag = this.getVerticalExaggeration();
    const exagText = `Skala Y Dibesarkan: ${exag >= 10 ? Math.round(exag) : exag.toFixed(1)}× (δ ≪ x)`;
    drawPill(ctx, x1 - 92, 20, exagText, '#f8fafc', '#94a3b8', '#334155', 9.5);

    // 9. Plat Rata Pepejal + Tanda Senggatan Paksi-x
    const plateLbl = isHot
      ? `PLAT RATA DIPANASKAN (T_s = ${res.params.Ts}°C > T_∞ = ${res.params.Tinf}°C, u = 0)`
      : isCold
        ? `PLAT RATA DISEJUKKAN (T_s = ${res.params.Ts}°C < T_∞ = ${res.params.Tinf}°C, u = 0)`
        : `PLAT RATA ISOTERMA (T_s = T_∞ = ${res.params.Ts}°C, u = 0)`;
    drawPlate(ctx, x0, x1, y0, 20, plateLbl, isHot, isCold);

    ctx.fillStyle = '#475569';
    ctx.strokeStyle = '#64748b';
    ctx.lineWidth = 1.2;
    ctx.font = '600 10px JetBrains Mono, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    [0, 0.25, 0.5, 0.75, 1.0].forEach((f) => {
      const tx = x0 + f * (x1 - x0);
      ctx.beginPath();
      ctx.moveTo(tx, y0 + 20);
      ctx.lineTo(tx, y0 + 26);
      ctx.stroke();
      ctx.fillText(`${(f * L).toFixed(2)}m`, tx, y0 + 29);
    });
  }
}

// =========================================================================
// 2. DEMONSTRASI KULIAH 4 BABAK (TAB 2A — CANVAS 2D 60 FPS)
// =========================================================================
export const LECTURE_SCENES = {
  1: {
    tag: 'BABAK 1 / 4',
    title: 'Aliran Seragam Menghampiri Plat (U∞)',
    dotColor: '#0284c7',
    desc: 'Di hulu sebelum menyentuh plat (x < 0), bendalir bergerak seragam pada halaju aliran bebas U∞ tanpa sebarang tegasan ricih (∂u/∂y = 0). Perhatikan panjang jejak setiap zarah adalah sama dari bawah hingga ke atas.',
    formula: 'u(x < 0, y) = U∞   |   v = 0   |   ∂u/∂y = 0',
    prompt: 'Apakah yang berlaku kepada lapisan zarah paling bawah sebaik sahaja ia menyentuh permukaan pepejal di x = 0?',
  },
  2: {
    tag: 'BABAK 2 / 4',
    title: 'Syarat Tanpa Gelincir (No-Slip) & Garis Penanda Ungu',
    dotColor: '#dc2626',
    desc: 'Zarah yang menyentuh permukaan pepejal (y = 0) terhenti sepenuhnya (u = 0) akibat lekatan molekul. Perhatikan garis penanda bendalir (dye line) ungu: ia bermula lurus menegak, tetapi segera membengkok dan mericih kerana tapak bawah tersekat manakala lapisan atas terus meluncur laju.',
    formula: 'Pada y = 0:  u(x, 0) = 0  (Syarat Tanpa Gelincir)',
    prompt: 'Mengapakah garis penanda bendalir yang asalnya menegak membengkok ke hadapan apabila melalui plat?',
  },
  3: {
    tag: 'BABAK 3 / 4',
    title: 'Pertumbuhan Lapisan Sempadan Laminar δ(x) & Ricihan τ_w',
    dotColor: '#0284c7',
    desc: 'Semakin jauh ke hilir, kesan perlambatan likat meresap lebih tinggi membentuk lapisan sempadan δ(x) ∝ √x. Kerana bendalir dekat dinding perlahan, garis aliran terpesong sedikit ke atas (v > 0) bagi memenuhi keabadian jisim, manakala kecerunan fizikal dinding ∂u/∂y dan τ_w semakin menurun.',
    formula: 'δ(x) = 5.0·x / √Re_x   |   τ_w = μ·(∂u/∂y)|y=0 ∝ x^(-1/2)',
    prompt: 'Apabila δ(x) semakin tebal ke hilir dalam zon laminar, adakah tegasan ricih dinding τ_w semakin besar atau semakin kecil?',
  },
  4: {
    tag: 'BABAK 4 / 4',
    title: '3 Rejim Aliran (Laminar → Peralihan → Bergelora + Sublapisan Likat)',
    dotColor: '#e11d48',
    desc: 'Melepasi Re_x = 5×10⁵, aliran memasuki Zon Peralihan (kuning) dengan gelombang ketidakstabilan Tollmien–Schlichting. Melepasi Re_x = 1×10⁶, aliran menjadi Bergelora (merah) dengan pencampuran pusaran kuat—tetapi tepat di dinding masih wujud Sublapisan Likat nipis yang menajamkan kecerunan dinding dan melonjakkan kedua-dua C_f dan h_x!',
    formula: 'Laminar (<5×10⁵) → Peralihan (5×10⁵–10⁶) → Bergelora (>10⁶)',
    prompt: 'Mengapakah profil bergelora lebih "tumpul" di bahagian tengah tetapi menghasilkan geseran (C_f) dan pemindahan haba (h_x) jauh lebih tinggi?',
  },
};

export class LectureDemoSimulation {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.scene = 1;
    this.playing = true;
    this.showTrails = true;
    this.time = 0;

    this.width = 760;
    this.height = 310;
    this.x0 = 120;
    this.x1 = 735;
    this.y0 = 258;
    this.xC1 = 350;
    this.xC2 = 490;

    this.particles = [];
    this.dyePts = [];
    this._initParticles();
    this.resetDye();
    this.resize();
    window.addEventListener('resize', () => this.resize());
  }

  _initParticles() {
    this.particles = [];
    const rows = 8, cols = 10;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        this.particles.push({
          xFrac: (c + (r % 2) * 0.45) / cols,
          yNorm: 0.08 + (r / rows) * 0.88,
          yOriginNorm: 0.08 + (r / rows) * 0.88,
          phase: (r * 1.7 + c * 2.1) % (Math.PI * 2),
          freq: 6.5 + (c % 4) * 1.8,
        });
      }
    }
  }

  resetDye() {
    this.dyePts = [];
    const n = 18;
    for (let i = 0; i < n; i++) {
      this.dyePts.push({
        x: this.x0 + 4,
        yNorm: 1 - (i / (n - 1)) * 0.68, // 1 di dinding, 0.32 di aliran bebas
        isWall: i === 0,
      });
    }
  }

  setScene(sc) {
    this.scene = sc;
    this.time = 0;
    this.resetDye();
    this.draw();
  }

  setOptions({ playing, showTrails } = {}) {
    if (typeof playing === 'boolean') this.playing = playing;
    if (typeof showTrails === 'boolean') this.showTrails = showTrails;
    this.draw();
  }

  reset() {
    this.time = 0;
    this._initParticles();
    this.resetDye();
    this.draw();
  }

  resize() {
    const parent = this.canvas.parentElement;
    if (!parent) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const rect = parent.getBoundingClientRect();
    const w = Math.max(320, rect.width);
    const h = Math.max(280, Math.min(340, Math.round(w * 0.40)));

    this.width = w;
    this.height = h;
    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(h * dpr);
    this.canvas.style.width = `${w}px`;
    this.canvas.style.height = `${h}px`;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    this.x0 = Math.round(w * 0.16);
    this.x1 = w - 22;
    this.y0 = h - 46;
    const plateW = this.x1 - this.x0;
    this.xC1 = this.x0 + plateW * 0.37;
    this.xC2 = this.x0 + plateW * 0.60;
    this.resetDye();
    this.draw();
  }

  _alphaAt(px) {
    if (this.scene < 4 || px <= this.xC1) return 0;
    if (px >= this.xC2) return 1;
    return smoothBlend((px - this.xC1) / (this.xC2 - this.xC1));
  }

  _deltaPx(px) {
    if (px <= this.x0) return 0;
    const dxNorm = (px - this.x0) / Math.max(1, this.x1 - this.x0);
    const dLam = (this.y0 - 65) * 0.48 * Math.sqrt(dxNorm);
    if (this.scene < 4) return dLam;
    const dTurb = (this.y0 - 65) * 0.88 * Math.pow(dxNorm, 0.8);
    const a = this._alphaAt(px);
    return (1 - a) * dLam + a * dTurb;
  }

  step(dt) {
    if (!this.playing) return;
    this.time += dt;
    const sc = this.scene;
    const topY = 42;
    const spanY = this.y0 - topY;
    const baseSpeedPx = Math.max(105, this.width * 0.18);

    // Dye line Babak 2
    if (sc === 2 && this.dyePts.length > 0) {
      let maxX = 0;
      const dRef = spanY * 0.42;
      for (const pt of this.dyePts) {
        if (!pt.isWall) {
          const py = topY + pt.yNorm * spanY;
          const dist = Math.max(0, this.y0 - py);
          const eta = Math.min(1, dist / dRef);
          pt.x += baseSpeedPx * uStarLaminar(eta) * dt;
        }
        if (pt.x > maxX) maxX = pt.x;
      }
      if (maxX > this.x1 - 24) {
        for (const pt of this.dyePts) pt.x = this.x0 + 4;
      }
    }

    for (const p of this.particles) {
      const px = p.xFrac * this.width;
      const py = topY + p.yNorm * spanY;
      let uScale = 1.0;
      let vRate = 0;

      if (px >= this.x0 && sc >= 2) {
        const dist = Math.max(0, this.y0 - py);
        const dPx = sc === 2 ? spanY * 0.38 : this._deltaPx(px);
        if (dist < dPx && dPx > 2) {
          const eta = dist / dPx;
          if (sc === 2 || sc === 3) {
            uScale = Math.max(0.03, uStarLaminar(eta));
            vRate = -0.05 * eta * (1 - eta);
          } else {
            const a = this._alphaAt(px);
            const damp = Math.sin(Math.PI * eta);
            uScale = Math.max(0.03, uStarBlended(eta, a));
            if (a === 0) vRate = -0.04 * eta * (1 - eta);
            else if (a < 1) vRate = 0.25 * a * Math.sin(0.065 * px - 7.5 * this.time) * damp;
            else {
              uScale = Math.max(0.03, uScale + 0.14 * Math.sin(p.freq * this.time + p.phase) * damp);
              vRate = 0.34 * Math.sin(p.freq * 1.25 * this.time + p.phase + 0.04 * px) * damp;
            }
          }
        }
      }

      p.lastU = uScale;
      p.lastV = vRate;
      p.xFrac += (baseSpeedPx * uScale * dt) / this.width;
      p.yNorm += vRate * dt;
      if (p.yNorm > 0.985) p.yNorm = 0.985;
      if (p.yNorm < 0.04) p.yNorm = 0.04;
      if (p.xFrac > 1.02) {
        p.xFrac = -0.02;
        p.yNorm = p.yOriginNorm;
      }
    }
  }

  draw() {
    const ctx = this.ctx;
    const sc = this.scene;
    const { width: w, height: h, x0, x1, y0, xC1, xC2 } = this;
    const topY = 42;
    const spanY = y0 - topY;

    ctx.clearRect(0, 0, w, h);
    drawGrid(ctx, w, h);

    // Latar belakang mengikut babak
    if (sc === 3) {
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      for (let x = x0; x <= x1; x += 10) ctx.lineTo(x, y0 - this._deltaPx(x));
      ctx.lineTo(x1, y0);
      ctx.closePath();
      ctx.fillStyle = 'rgba(14, 165, 233, 0.14)';
      ctx.fill();

      ctx.beginPath();
      ctx.moveTo(x0, y0);
      for (let x = x0; x <= x1; x += 10) ctx.lineTo(x, y0 - this._deltaPx(x));
      ctx.strokeStyle = '#0284c7';
      ctx.lineWidth = 2.8;
      ctx.stroke();

      // 3 stesen profil halaju kemas
      [0.2, 0.52, 0.82].forEach((f, idx) => {
        const xp = x0 + f * (x1 - x0);
        const dp = this._deltaPx(xp);
        const maxLen = Math.min(62, (x1 - x0) * 0.10);
        ctx.strokeStyle = '#94a3b8';
        ctx.setLineDash([3, 3]);
        ctx.beginPath();
        ctx.moveTo(xp, y0);
        ctx.lineTo(xp, y0 - dp - 6);
        ctx.stroke();
        ctx.setLineDash([]);

        ctx.strokeStyle = '#0369a1';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(xp, y0);
        for (let i = 1; i <= 18; i++) {
          const eta = i / 18;
          ctx.lineTo(xp + uStarLaminar(eta) * maxLen, y0 - eta * dp);
        }
        ctx.stroke();

        ctx.fillStyle = '#475569';
        ctx.font = '700 10px Inter, system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(`x${idx + 1}`, xp, y0 + 32);
      });
    } else if (sc === 4) {
      ctx.fillStyle = 'rgba(239, 246, 255, 0.65)';
      ctx.fillRect(x0, 44, xC1 - x0, y0 - 44);
      ctx.fillStyle = 'rgba(255, 251, 235, 0.85)';
      ctx.fillRect(xC1, 44, xC2 - xC1, y0 - 44);
      ctx.fillStyle = 'rgba(255, 241, 242, 0.72)';
      ctx.fillRect(xC2, 44, x1 - xC2, y0 - 44);

      const drawSeg = (a, b, fill, stroke) => {
        ctx.beginPath();
        ctx.moveTo(a, y0 - this._deltaPx(a));
        for (let x = a; x <= b; x += 6) ctx.lineTo(x, y0 - this._deltaPx(x));
        ctx.lineTo(b, y0 - this._deltaPx(b));
        ctx.lineTo(b, y0);
        ctx.lineTo(a, y0);
        ctx.closePath();
        ctx.fillStyle = fill;
        ctx.fill();

        ctx.beginPath();
        ctx.moveTo(a, y0 - this._deltaPx(a));
        for (let x = a; x <= b; x += 6) ctx.lineTo(x, y0 - this._deltaPx(x));
        ctx.lineTo(b, y0 - this._deltaPx(b));
        ctx.strokeStyle = stroke;
        ctx.lineWidth = 2.8;
        ctx.stroke();
      };
      drawSeg(x0, xC1, 'rgba(14,165,233,0.16)', '#0284c7');
      drawSeg(xC1, xC2, 'rgba(245,158,11,0.18)', '#d97706');
      drawSeg(xC2, x1, 'rgba(244,63,94,0.17)', '#e11d48');

      // Sublapisan likat
      ctx.beginPath();
      ctx.moveTo(xC2, y0);
      for (let x = xC2; x <= x1; x += 12) ctx.lineTo(x, y0 - Math.max(5, this._deltaPx(x) * 0.085));
      ctx.lineTo(x1, y0);
      ctx.closePath();
      ctx.fillStyle = 'rgba(136,19,55,0.34)';
      ctx.fill();

      // Garis sempadan & label 3 zon
      [
        { x: xC1, txt: 'Re = 5×10⁵' },
        { x: xC2, txt: 'Re = 1×10⁶' },
      ].forEach((m) => {
        ctx.strokeStyle = '#64748b';
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.moveTo(m.x, 48);
        ctx.lineTo(m.x, y0);
        ctx.stroke();
        ctx.setLineDash([]);
        drawPill(ctx, m.x, 54, m.txt, '#ffffff', '#cbd5e1', '#334155', 9);
      });

      ctx.font = '800 10.5px Inter, system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#0369a1';
      ctx.fillText('LAMINAR', (x0 + xC1) / 2, 76);
      ctx.fillStyle = '#b45309';
      ctx.fillText('PERALIHAN', (xC1 + xC2) / 2, 76);
      ctx.fillStyle = '#be123c';
      ctx.fillText('BERGELORA + SUBLAPISAN LIKAT', (xC2 + x1) / 2, 76);
    }

    // Aliran bebas masuk di kiri
    ctx.strokeStyle = '#0284c7';
    ctx.fillStyle = '#0284c7';
    ctx.lineWidth = 2;
    for (let y = topY + 34; y <= y0 - 24; y += 44) {
      drawArrow(ctx, 22, y, x0 - 24, y, 5.5);
    }
    ctx.font = '800 12px Inter, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#0369a1';
    ctx.fillText('U∞', (22 + x0 - 24) / 2, topY + 18);

    // Zarah bendalir
    for (const p of this.particles) {
      const px = p.xFrac * w;
      const py = topY + p.yNorm * spanY;
      let col = '#0284c7';
      if (px >= x0 && sc >= 2) {
        const dist = Math.max(0, y0 - py);
        const dPx = sc === 2 ? spanY * 0.38 : this._deltaPx(px);
        if (dist < dPx && dPx > 2) {
          if (sc === 2) col = dist < 6 ? '#dc2626' : '#0ea5e9';
          else if (sc === 3) col = '#0ea5e9';
          else {
            const a = this._alphaAt(px);
            col = a === 0 ? '#0ea5e9' : (a < 1 ? '#d97706' : (dist / dPx < 0.09 ? '#881337' : '#e11d48'));
          }
        }
      }
      if (this.showTrails) {
        ctx.strokeStyle = col;
        ctx.globalAlpha = 0.45;
        ctx.lineWidth = 2;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(px - Math.max(4, 20 * (p.lastU ?? 1)), py - (p.lastV ?? 0) * 16);
        ctx.lineTo(px, py);
        ctx.stroke();
        ctx.globalAlpha = 1;
      }
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.arc(px, py, 2.7, 0, Math.PI * 2);
      ctx.fill();
    }

    // Garis Penanda Bendalir (Dye Line) Ungu pada Babak 2
    if (sc === 2 && this.dyePts.length > 0) {
      ctx.strokeStyle = '#7c3aed';
      ctx.lineWidth = 3.6;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      this.dyePts.forEach((pt, idx) => {
        const py = topY + pt.yNorm * spanY;
        if (idx === 0) ctx.moveTo(pt.x, py);
        else ctx.lineTo(pt.x, py);
      });
      ctx.stroke();

      // Titik zarah pegun di permukaan plat
      for (let x = x0 + 25; x <= x1 - 15; x += 56) {
        ctx.fillStyle = '#dc2626';
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(x, y0 - 2, 3.6, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      drawPill(ctx, (x0 + x1) / 2, 54, 'Garis Penanda Ungu (Dye Line): tapak u = 0, atas mericih laju!', '#faf5ff', '#c084fc', '#6b21a8', 10);
    }

    // Tajuk babak di kiri atas
    const info = LECTURE_SCENES[sc];
    drawPill(ctx, 165, 19, `${info.tag}: ${info.title.slice(0, 34)}`, '#ffffff', '#cbd5e1', '#0f172a', 10);

    // Plat pepejal
    drawPlate(ctx, x0, x1, y0, 20, 'PLAT RATA PEPEJAL (y = 0, u = 0)', false, false);
  }
}

// =========================================================================
// 3. MAKMAL NOMBOR PRANDTL INTERAKTIF (TAB 2B — CANVAS 2D 60 FPS)
// =========================================================================
export class PrandtlLabSimulation {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.pr = 0.71;
    this.playing = true;
    this.showTrails = true;

    this.width = 680;
    this.height = 290;
    this.x0 = 96;
    this.x1 = 620;
    this.y0 = 242;

    this.particles = [];
    this._initParticles();
    this.resize();
    window.addEventListener('resize', () => this.resize());
  }

  _initParticles() {
    this.particles = [];
    const rows = 8, cols = 10;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        this.particles.push({
          xFrac: (c + (r % 2) * 0.45) / cols,
          yNorm: 0.08 + (r / rows) * 0.88,
          yOriginNorm: 0.08 + (r / rows) * 0.88,
        });
      }
    }
  }

  setPr(pr) {
    this.pr = Math.max(0.005, Math.min(1000, pr));
    this.draw();
  }

  setOptions({ playing, showTrails } = {}) {
    if (typeof playing === 'boolean') this.playing = playing;
    if (typeof showTrails === 'boolean') this.showTrails = showTrails;
    this.draw();
  }

  resize() {
    const parent = this.canvas.parentElement;
    if (!parent) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const rect = parent.getBoundingClientRect();
    const w = Math.max(320, rect.width);
    const h = Math.max(265, Math.min(310, Math.round(w * 0.42)));

    this.width = w;
    this.height = h;
    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(h * dpr);
    this.canvas.style.width = `${w}px`;
    this.canvas.style.height = `${h}px`;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    this.x0 = Math.round(w * 0.14);
    this.x1 = w - 58;
    this.y0 = h - 42;
    this.draw();
  }

  _deltaPx(px) {
    if (px <= this.x0) return 0;
    const f = (px - this.x0) / Math.max(1, this.x1 - this.x0);
    return (this.y0 - 44) * 0.28 * Math.sqrt(f);
  }

  _deltaTPx(px) {
    const ratio = thermalToVelRatio(this.pr, 0);
    return Math.min(this.y0 - 24, this._deltaPx(px) * ratio);
  }

  step(dt) {
    if (!this.playing) return;
    const topY = 24;
    const spanY = this.y0 - topY;
    const speedPx = Math.max(95, this.width * 0.16);

    for (const p of this.particles) {
      const px = p.xFrac * this.width;
      const py = topY + p.yNorm * spanY;
      let uScale = 1.0;
      let vRate = 0;

      if (px >= this.x0 && px <= this.x1) {
        const dist = Math.max(0, this.y0 - py);
        const dV = this._deltaPx(px);
        if (dist < dV && dV > 2) {
          const eta = dist / dV;
          uScale = Math.max(0.04, uStarLaminar(eta));
          vRate = -0.04 * eta * (1 - eta);
        }
      }

      p.lastU = uScale;
      p.xFrac += (speedPx * uScale * dt) / this.width;
      p.yNorm += vRate * dt;
      if (p.yNorm > 0.985) p.yNorm = 0.985;
      if (p.yNorm < 0.04) p.yNorm = 0.04;
      if (p.xFrac > 1.02) {
        p.xFrac = -0.02;
        p.yNorm = p.yOriginNorm;
      }
    }
  }

  draw() {
    const ctx = this.ctx;
    const { width: w, height: h, x0, x1, y0 } = this;
    const topY = 24;
    const spanY = y0 - topY;

    ctx.clearRect(0, 0, w, h);
    drawGrid(ctx, w, h);

    // Kawasan terma
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    for (let x = x0; x <= x1; x += 8) ctx.lineTo(x, y0 - this._deltaTPx(x));
    ctx.lineTo(x1, y0);
    ctx.closePath();
    const grad = ctx.createLinearGradient(0, y0, 0, topY);
    grad.addColorStop(0, 'rgba(239, 68, 68, 0.40)');
    grad.addColorStop(0.5, 'rgba(249, 115, 22, 0.18)');
    grad.addColorStop(1, 'rgba(254, 215, 170, 0.04)');
    ctx.fillStyle = grad;
    ctx.fill();

    // Lengkung δ_t (oren putus-putus)
    ctx.strokeStyle = '#ea580c';
    ctx.lineWidth = 2.8;
    ctx.setLineDash([7, 4]);
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    for (let x = x0; x <= x1; x += 8) ctx.lineTo(x, y0 - this._deltaTPx(x));
    ctx.stroke();
    ctx.setLineDash([]);

    // Lengkung δ (biru pejal)
    ctx.strokeStyle = '#0284c7';
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    for (let x = x0; x <= x1; x += 8) ctx.lineTo(x, y0 - this._deltaPx(x));
    ctx.stroke();

    // Aliran sejuk di kiri
    ctx.strokeStyle = '#0284c7';
    ctx.fillStyle = '#0284c7';
    ctx.lineWidth = 1.8;
    for (let y = topY + 40; y <= y0 - 24; y += 44) drawArrow(ctx, 18, y, x0 - 18, y, 5);
    ctx.font = '700 11px Inter, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('U∞, T∞', (18 + x0 - 18) / 2, topY + 22);

    // Zarah berwarna suhu sebenar
    for (const p of this.particles) {
      const px = p.xFrac * w;
      const py = topY + p.yNorm * spanY;
      let warmth = 0;
      if (px >= x0 && px <= x1) {
        const dist = Math.max(0, y0 - py);
        const dT = this._deltaTPx(px);
        if (dist < dT && dT > 2) {
          warmth = 1 - uStarLaminar(dist / dT);
        }
      }
      const col = thermalColor(warmth, true);
      if (this.showTrails) {
        ctx.strokeStyle = col;
        ctx.globalAlpha = 0.45;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(px - Math.max(4, 18 * (p.lastU ?? 1)), py);
        ctx.lineTo(px, py);
        ctx.stroke();
        ctx.globalAlpha = 1;
      }
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.arc(px, py, 2.7, 0, Math.PI * 2);
      ctx.fill();
    }

    // Penunjuk hujung kanan δ & δ_t
    const yEndV = y0 - this._deltaPx(x1);
    const yEndT = y0 - this._deltaTPx(x1);

    ctx.strokeStyle = '#0284c7';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x1 + 10, y0);
    ctx.lineTo(x1 + 10, yEndV);
    ctx.stroke();
    ctx.fillStyle = '#0369a1';
    ctx.font = '800 11px Inter, system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('δ', x1 + 15, yEndV + 3);

    ctx.strokeStyle = '#ea580c';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x1 + 32, y0);
    ctx.lineTo(x1 + 32, yEndT);
    ctx.stroke();
    ctx.fillStyle = '#c2410c';
    ctx.fillText('δₜ', x1 + 37, Math.max(16, yEndT + 3));

    drawPlate(ctx, x0, x1, y0, 20, 'PLAT DIPANASKAN (T_s > T_∞, u = 0)', true, false);
  }
}
