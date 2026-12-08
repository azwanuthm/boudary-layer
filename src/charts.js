// src/charts.js
// Graf 1 (Chart.js): Analogi Geseran & Haba (C_f,x & h_x lwn x) + Kunci Paksi
// Graf 2 (Canvas 2D): Profil Bertindih Halaju u/U_inf & Suhu θ(y) + Garis Tangen ∂u/∂y|y=0

import {
  Chart,
  LineController,
  LineElement,
  PointElement,
  LinearScale,
  Title,
  Tooltip,
  Legend,
  Filler,
} from 'chart.js';
import {
  uStarLaminar,
  uStarTurbulent,
  uStarBlended,
  thetaStarAt,
  thermalToVelRatio,
} from './physics.js';

Chart.register(
  LineController,
  LineElement,
  PointElement,
  LinearScale,
  Title,
  Tooltip,
  Legend,
  Filler
);

const analogyOverlayPlugin = {
  id: 'flatPlateOverlay',
  afterDatasetsDraw(chart) {
    const meta = chart.options.plugins?.flatPlateOverlay;
    if (!meta) return;

    const { ctx, chartArea, scales } = chart;
    if (!chartArea || !scales.x) return;

    const xScale = scales.x;
    const { top, bottom, left, right } = chartArea;
    ctx.save();

    // 1. Lorekan zon peralihan x_c1..x_c2
    if (!meta.tripped && meta.x_c1 < meta.L) {
      const px1 = Math.max(left, Math.min(right, xScale.getPixelForValue(meta.x_c1)));
      const px2 = Math.max(left, Math.min(right, xScale.getPixelForValue(Math.min(meta.L, meta.x_c2))));
      if (px2 > px1) {
        ctx.fillStyle = 'rgba(251, 191, 36, 0.14)';
        ctx.fillRect(px1, top, px2 - px1, bottom - top);
      }
      ctx.strokeStyle = 'rgba(217, 119, 6, 0.65)';
      ctx.lineWidth = 1.1;
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.moveTo(px1, top);
      ctx.lineTo(px1, bottom);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.fillStyle = '#b45309';
      ctx.font = '700 8.5px Inter, system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('x_c1', px1, top + 9);
    }

    // 2. Garisan prob aktif x
    if (typeof meta.probeX === 'number') {
      const px = xScale.getPixelForValue(meta.probeX);
      if (px >= left && px <= right) {
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 1.8;
        ctx.setLineDash([5, 3]);
        ctx.beginPath();
        ctx.moveTo(px, top);
        ctx.lineTo(px, bottom);
        ctx.stroke();
        ctx.setLineDash([]);

        ctx.fillStyle = '#0f172a';
        ctx.font = '700 8.5px Inter, system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('Prob', px, bottom - 4);
      }
    }

    // 3. Label nilai pada prob (disembunyikan dalam Quiz Mode)
    if (meta.probeCallouts && !meta.quizMode) {
      const placed = meta.probeCallouts.map((c) => {
        const yS = scales[c.yAxisID || 'y'];
        const py = yS ? Math.max(top + 12, Math.min(bottom - 12, yS.getPixelForValue(c.value))) : top + 16;
        return { ...c, py };
      });
      if (placed.length === 2 && Math.abs(placed[0].py - placed[1].py) < 18) {
        const mid = (placed[0].py + placed[1].py) / 2;
        placed[0].py = Math.max(top + 12, mid - 10);
        placed[1].py = Math.min(bottom - 12, mid + 10);
      }
      placed.forEach((c) => {
        ctx.font = '700 9px JetBrains Mono, monospace';
        const tw = ctx.measureText(c.text).width;
        const bx = Math.max(left + 4, right - tw - 22);
        const by = c.py - 8;
        ctx.fillStyle = 'rgba(255,255,255,0.94)';
        ctx.strokeStyle = c.color;
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.roundRect(bx, by, tw + 8, 16, 4);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = c.color;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(c.text, bx + 4, c.py);
      });
    }

    ctx.restore();
  },
};

Chart.register(analogyOverlayPlugin);

export class BoundaryLayerCharts {
  constructor(analogyCanvas, profileCanvas) {
    this.analogyCanvas = analogyCanvas;
    this.profileCanvas = profileCanvas;
    this.analogyChart = null;
    this.lastRes = null;
    this.quizMode = false;
    this.showTangent = true;
    this.showThermalProfile = true;
    this.lockedY = false;

    window.addEventListener('resize', () => {
      if (this.lastRes) this.drawProfileCanvas(this.lastRes);
    });
  }

  setYAxisLock(locked) {
    this.lockedY = Boolean(locked);
    if (!this.analogyChart) return;
    const y0 = this.analogyChart.scales.y;
    const y1 = this.analogyChart.scales.y1;
    if (locked && y0 && y1) {
      this.analogyChart.options.scales.y.min = y0.min;
      this.analogyChart.options.scales.y.max = y0.max;
      this.analogyChart.options.scales.y1.min = y1.min;
      this.analogyChart.options.scales.y1.max = y1.max;
    } else {
      delete this.analogyChart.options.scales.y.min;
      delete this.analogyChart.options.scales.y.max;
      delete this.analogyChart.options.scales.y1.min;
      delete this.analogyChart.options.scales.y1.max;
    }
    this.analogyChart.update('none');
  }

  update(res, { quizMode, showTangent, showThermalProfile } = {}) {
    this.lastRes = res;
    if (typeof quizMode === 'boolean') this.quizMode = quizMode;
    if (typeof showTangent === 'boolean') this.showTangent = showTangent;
    if (typeof showThermalProfile === 'boolean') this.showThermalProfile = showThermalProfile;

    this._updateAnalogyChart(res);
    this.drawProfileCanvas(res);
  }

  _updateAnalogyChart(res) {
    const L = res.params.L;
    const cfPoints = res.stations.map((s) => ({ x: s.x, y: s.cf * 1000 })); // C_f,x × 10³
    const hPoints = res.stations.map((s) => ({ x: s.x, y: s.h_x }));

    const probeCallouts = [
      { value: res.probe.cf * 1000, text: `Cf×10³: ${(res.probe.cf * 1000).toFixed(2)}`, color: '#e11d48', yAxisID: 'y' },
      { value: res.probe.h_x, text: `h_x: ${res.probe.h_x >= 1000 ? res.probe.h_x.toFixed(0) : res.probe.h_x.toFixed(1)}`, color: '#059669', yAxisID: 'y1' },
    ];

    const overlayCfg = {
      L,
      x_c1: res.x_c1,
      x_c2: res.x_c2,
      tripped: res.params.tripped,
      probeX: res.probe.x,
      quizMode: this.quizMode,
      probeCallouts,
    };

    if (!this.analogyChart) {
      this.analogyChart = new Chart(this.analogyCanvas.getContext('2d'), {
        type: 'line',
        data: {
          datasets: [
            {
              label: 'Geseran C_f,x (×10⁻³)',
              data: cfPoints,
              borderColor: '#e11d48',
              backgroundColor: 'rgba(225, 29, 72, 0.08)',
              borderWidth: 2.3,
              pointRadius: 0,
              yAxisID: 'y',
              tension: 0.2,
            },
            {
              label: 'Perolakan h_x (W/m²·K)',
              data: hPoints,
              borderColor: '#059669',
              borderWidth: 2.3,
              borderDash: [5, 3],
              pointRadius: 0,
              yAxisID: 'y1',
              tension: 0.2,
            },
          ],
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          animation: { duration: 100 },
          interaction: { mode: 'nearest', axis: 'x', intersect: false },
          plugins: {
            legend: {
              display: true,
              position: 'top',
              labels: { boxWidth: 12, font: { size: 10, weight: '600' }, padding: 6 },
            },
            tooltip: {
              enabled: !this.quizMode,
              callbacks: {
                title: (items) => `Jarak x = ${Number(items[0].parsed.x).toFixed(2)} m`,
                label: (item) =>
                  item.datasetIndex === 0
                    ? `C_f,x: ${(item.parsed.y / 1000).toFixed(5)}`
                    : `h_x: ${item.parsed.y.toFixed(1)} W/m²·K`,
              },
            },
            flatPlateOverlay: overlayCfg,
          },
          scales: {
            x: {
              type: 'linear',
              min: 0,
              max: L,
              title: { display: true, text: 'Kedudukan Sepanjang Plat x (m)', font: { size: 9.5, weight: '600' } },
              ticks: { maxTicksLimit: 6, font: { size: 9.5 } },
              grid: { color: '#f1f5f9' },
            },
            y: {
              type: 'linear',
              position: 'left',
              beginAtZero: true,
              title: { display: true, text: 'C_f,x (×10⁻³)', color: '#e11d48', font: { size: 9.5, weight: '600' } },
              ticks: { color: '#e11d48', font: { size: 9 } },
              grid: { color: '#f1f5f9' },
            },
            y1: {
              type: 'linear',
              position: 'right',
              beginAtZero: true,
              title: { display: true, text: 'h_x (W/m²·K)', color: '#059669', font: { size: 9.5, weight: '600' } },
              ticks: { color: '#059669', font: { size: 9 } },
              grid: { drawOnChartArea: false },
            },
          },
        },
      });
    } else {
      this.analogyChart.data.datasets[0].data = cfPoints;
      this.analogyChart.data.datasets[1].data = hPoints;
      this.analogyChart.options.scales.x.max = L;
      this.analogyChart.options.plugins.tooltip.enabled = !this.quizMode;
      this.analogyChart.options.plugins.flatPlateOverlay = overlayCfg;
      this.analogyChart.update('none');
    }
  }

  /**
   * Graf 2: Profil Bertindih Halaju u/U_inf & Suhu θ(y) + Garis Tangen Dinding (∂u/∂y|y=0)
   * Memaparkan pada paksi y/δ yang sama supaya pelajar melihat hubungan δ vs δ_t & kecerunan dinding secara langsung.
   */
  drawProfileCanvas(res) {
    const canvas = this.profileCanvas;
    if (!canvas || !res) return;
    const parent = canvas.parentElement;
    if (!parent) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const rect = parent.getBoundingClientRect();
    const W = Math.max(280, rect.width);
    const H = 215;

    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    canvas.style.width = `${W}px`;
    canvas.style.height = `${H}px`;

    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);

    const pad = { l: 46, r: 18, t: 20, b: 30 };
    const plotW = W - pad.l - pad.r;
    const plotH = H - pad.t - pad.b;

    const p = res.probe;
    // Julat menegak y/δ: sekurang-kurangnya 1.25; jika δ_t > δ (cth. logam cecair), besarkan hingga 2.6 agar perbezaan jelas
    const yMaxNorm = this.showThermalProfile
      ? Math.max(1.22, Math.min(2.8, p.dtRatio * 1.12))
      : 1.22;

    const sx = (u) => pad.l + (u / 1.08) * plotW;
    const sy = (eta) => pad.t + plotH - (eta / yMaxNorm) * plotH;

    // Latar belakang & grid
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(0, 0, W, H);

    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 1;
    for (let i = 0; i <= 4; i++) {
      const gx = sx(i * 0.25);
      ctx.beginPath();
      ctx.moveTo(gx, pad.t);
      ctx.lineTo(gx, pad.t + plotH);
      ctx.stroke();

      const gy = pad.t + (plotH * i) / 4;
      ctx.beginPath();
      ctx.moveTo(pad.l, gy);
      ctx.lineTo(pad.l + plotW, gy);
      ctx.stroke();
    }

    // Garis rujukan y = δ (eta = 1)
    const yDeltaPx = sy(1.0);
    ctx.strokeStyle = '#94a3b8';
    ctx.setLineDash([4, 3]);
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(pad.l, yDeltaPx);
    ctx.lineTo(pad.l + plotW, yDeltaPx);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = '#64748b';
    ctx.font = '700 9px Inter, system-ui, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(`y = δ (${p.deltaMm.toFixed(1)}mm)`, pad.l + plotW - 2, yDeltaPx - 3);

    // Garis rujukan y = δ_t jika berbeza daripada δ
    if (this.showThermalProfile && Math.abs(p.dtRatio - 1.0) > 0.08 && p.dtRatio <= yMaxNorm) {
      const yDtPx = sy(p.dtRatio);
      ctx.strokeStyle = 'rgba(234, 88, 12, 0.55)';
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.moveTo(pad.l, yDtPx);
      ctx.lineTo(pad.l + plotW, yDtPx);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = '#c2410c';
      ctx.textAlign = 'right';
      const lblY = Math.abs(yDtPx - yDeltaPx) < 14 ? yDtPx + 10 : yDtPx - 3;
      ctx.fillText(`y = δₜ (${p.deltaTMm.toFixed(1)}mm)`, pad.l + plotW - 2, lblY);
    }

    // Klip plot supaya tangen tidak melimpah
    ctx.save();
    ctx.beginPath();
    ctx.rect(pad.l, pad.t, plotW, plotH);
    ctx.clip();

    // 1. Ghost curve (rejim bertentangan)
    const showTurbGhost = p.regime === 'laminar';
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 1.8;
    ctx.setLineDash([5, 4]);
    ctx.beginPath();
    ctx.moveTo(sx(0), sy(0));
    for (let i = 1; i <= 48; i++) {
      const eta = (i / 48) * yMaxNorm;
      const uG = showTurbGhost ? uStarTurbulent(eta) : uStarLaminar(eta);
      ctx.lineTo(sx(uG), sy(eta));
    }
    ctx.stroke();
    ctx.setLineDash([]);

    // 2. Profil Suhu Tak Berdimensi θ(y) = (T - T_s)/(T_∞ - T_s) (oren)
    if (this.showThermalProfile) {
      ctx.strokeStyle = '#ea580c';
      ctx.lineWidth = 2.4;
      ctx.setLineDash([6, 3]);
      ctx.beginPath();
      ctx.moveTo(sx(0), sy(0));
      for (let i = 1; i <= 60; i++) {
        const eta = (i / 60) * yMaxNorm;
        const etaT = eta / Math.max(p.dtRatio, 1e-4);
        const th = thetaStarAt(etaT, p.alpha);
        ctx.lineTo(sx(th), sy(eta));
      }
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // 3. Profil Halaju Aktif u/U_inf
    const velCol = p.regime === 'laminar' ? '#0284c7' : (p.regime === 'transition' ? '#d97706' : '#e11d48');
    ctx.strokeStyle = velCol;
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.moveTo(sx(0), sy(0));
    for (let i = 1; i <= 60; i++) {
      const eta = (i / 60) * yMaxNorm;
      const uV = uStarBlended(eta, p.alpha);
      ctx.lineTo(sx(uV), sy(eta));
    }
    ctx.stroke();

    // 4. Garis Tangen Dinding (∂u/∂y|y=0) + Segi Tiga Δu/Δy
    if (this.showTangent) {
      const slope = p.slopeDimless; // du*/dη
      const uEnd = 1.08;
      const etaEnd = uEnd / slope;
      ctx.strokeStyle = '#f59e0b';
      ctx.lineWidth = 2.2;
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.moveTo(sx(0), sy(0));
      ctx.lineTo(sx(uEnd), sy(etaEnd));
      ctx.stroke();
      ctx.setLineDash([]);

      // Segi tiga Δu / Δy berhampiran dinding
      const uTri = Math.min(0.48, slope * 0.28);
      const etaTri = uTri / slope;
      ctx.fillStyle = 'rgba(245, 158, 11, 0.16)';
      ctx.strokeStyle = '#b45309';
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(sx(0), sy(0));
      ctx.lineTo(sx(uTri), sy(0));
      ctx.lineTo(sx(uTri), sy(etaTri));
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    ctx.restore(); // tamat clip

    // Paksi Utama
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(pad.l, pad.t);
    ctx.lineTo(pad.l, pad.t + plotH);
    ctx.lineTo(pad.l + plotW, pad.t + plotH);
    ctx.stroke();

    // Label Paksi X & Y
    ctx.fillStyle = '#475569';
    ctx.font = '600 9.5px JetBrains Mono, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    [0, 0.5, 1.0].forEach((v) => {
      ctx.fillText(v.toFixed(1), sx(v), pad.t + plotH + 4);
    });
    ctx.font = '700 9.5px Inter, system-ui, sans-serif';
    ctx.fillStyle = '#0f172a';
    ctx.fillText('u / U∞  &  θ = (T−T_s)/(T_∞−T_s)', pad.l + plotW / 2, H - 12);

    ctx.font = '600 9px JetBrains Mono, monospace';
    ctx.fillStyle = '#475569';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.fillText('0', pad.l - 5, sy(0));
    ctx.fillText('1.0', pad.l - 5, sy(1.0));
    if (yMaxNorm > 1.5) {
      ctx.fillText(yMaxNorm.toFixed(1), pad.l - 5, pad.t + 4);
    }

    ctx.save();
    ctx.translate(12, pad.t + plotH / 2);
    ctx.rotate(-Math.PI / 2);
    ctx.font = '700 9.5px Inter, system-ui, sans-serif';
    ctx.fillStyle = '#0f172a';
    ctx.textAlign = 'center';
    ctx.fillText('y / δ', 0, 0);
    ctx.restore();

    // Petunjuk mini di bahagian atas plot
    ctx.font = '700 9px Inter, system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillStyle = velCol;
    ctx.fillText('━ Halaju u/U∞', pad.l + 6, 10);
    if (this.showThermalProfile) {
      ctx.fillStyle = '#ea580c';
      ctx.fillText('╍ Suhu θ(y)', pad.l + 84, 10);
    }
    ctx.fillStyle = '#94a3b8';
    ctx.fillText(showTurbGhost ? '╍ Ruj. Bergelora' : '╍ Ruj. Laminar', pad.l + 152, 10);
  }

  resize() {
    if (this.analogyChart) this.analogyChart.resize();
    if (this.lastRes) this.drawProfileCanvas(this.lastRes);
  }
}

/**
 * Graf Profil Bertindih khusus untuk Makmal Prandtl (Tab 2B)
 */
export function drawPrandtlOverlayProfile(canvas, pr) {
  if (!canvas) return;
  const parent = canvas.parentElement;
  if (!parent) return;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const rect = parent.getBoundingClientRect();
  const W = Math.max(250, rect.width);
  const H = 210;

  canvas.width = Math.round(W * dpr);
  canvas.height = Math.round(H * dpr);
  canvas.style.width = `${W}px`;
  canvas.style.height = `${H}px`;

  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, W, H);

  const ratio = thermalToVelRatio(pr, 0);
  const yMaxNorm = Math.max(1.25, Math.min(3.5, ratio * 1.12));
  const pad = { l: 42, r: 16, t: 22, b: 28 };
  const plotW = W - pad.l - pad.r;
  const plotH = H - pad.t - pad.b;

  const sx = (v) => pad.l + (v / 1.06) * plotW;
  const sy = (eta) => pad.t + plotH - (eta / yMaxNorm) * plotH;

  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, W, H);

  // Grid
  ctx.strokeStyle = '#e2e8f0';
  ctx.lineWidth = 1;
  for (let i = 0; i <= 4; i++) {
    const gy = pad.t + (plotH * i) / 4;
    ctx.beginPath();
    ctx.moveTo(pad.l, gy);
    ctx.lineTo(pad.l + plotW, gy);
    ctx.stroke();
  }

  // Garis y = δ
  const yV = sy(1.0);
  ctx.strokeStyle = 'rgba(2, 132, 199, 0.45)';
  ctx.setLineDash([4, 3]);
  ctx.beginPath();
  ctx.moveTo(pad.l, yV);
  ctx.lineTo(pad.l + plotW, yV);
  ctx.stroke();

  // Garis y = δ_t
  if (ratio <= yMaxNorm) {
    const yT = sy(ratio);
    ctx.strokeStyle = 'rgba(234, 88, 12, 0.55)';
    ctx.beginPath();
    ctx.moveTo(pad.l, yT);
    ctx.lineTo(pad.l + plotW, yT);
    ctx.stroke();
  }
  ctx.setLineDash([]);

  // Profil Halaju (biru)
  ctx.strokeStyle = '#0284c7';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(sx(0), sy(0));
  for (let i = 1; i <= 50; i++) {
    const eta = (i / 50) * yMaxNorm;
    ctx.lineTo(sx(uStarLaminar(eta)), sy(eta));
  }
  ctx.stroke();

  // Profil Suhu θ(y) (oren putus)
  ctx.strokeStyle = '#ea580c';
  ctx.lineWidth = 2.6;
  ctx.setLineDash([6, 3]);
  ctx.beginPath();
  ctx.moveTo(sx(0), sy(0));
  for (let i = 1; i <= 60; i++) {
    const eta = (i / 60) * yMaxNorm;
    ctx.lineTo(sx(uStarLaminar(eta / Math.max(ratio, 1e-4))), sy(eta));
  }
  ctx.stroke();
  ctx.setLineDash([]);

  // Paksi
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(pad.l, pad.t);
  ctx.lineTo(pad.l, pad.t + plotH);
  ctx.lineTo(pad.l + plotW, pad.t + plotH);
  ctx.stroke();

  ctx.fillStyle = '#0f172a';
  ctx.font = '700 9.5px Inter, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('u/U∞ (biru)  vs.  θ(y) (oren)', pad.l + plotW / 2, H - 6);

  ctx.fillStyle = '#475569';
  ctx.font = '600 9px JetBrains Mono, monospace';
  ctx.textAlign = 'right';
  ctx.fillText('0', pad.l - 5, sy(0) + 3);
  ctx.fillText('δ', pad.l - 5, sy(1.0) + 3);
  if (ratio <= yMaxNorm && Math.abs(sy(ratio) - sy(1.0)) > 12) {
    ctx.fillStyle = '#c2410c';
    ctx.fillText('δₜ', pad.l - 5, sy(ratio) + 3);
  }
}
