// src/reportExporter.js
// Penjana Laporan 1-Klik HTML Kendiri (100% Luar Talian, Sedia Cetak PDF A4)

import { uStarBlended, thetaStarAt, formatDrag, formatShear, formatHeatRate, formatFlux } from './physics.js';

function esc(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function fmtSci(num) {
  if (num <= 0) return '0';
  const e = Math.floor(Math.log10(Math.abs(num)));
  if (e >= -2 && e <= 3) return num.toFixed(e < 0 ? 3 : 1);
  return `${(num / Math.pow(10, e)).toFixed(2)}×10<sup>${e}</sup>`;
}

function buildFlatPlateSchematicSVG(res) {
  const { L, uInf, Ts, Tinf, tripped } = res.params;
  const W = 660, H = 225;
  const x0 = 86, x1 = 620, y0 = 176, maxH = 124;

  const sx = (x) => x0 + (x / L) * (x1 - x0);
  const sy = (mm) => y0 - Math.min(maxH, (mm / res.yScaleMaxMm) * maxH);

  const pxC1 = Math.max(x0, Math.min(x1, sx(res.x_c1)));
  const pxC2 = Math.max(x0, Math.min(x1, sx(res.x_c2)));

  let dVel = `M ${x0} ${y0} `;
  let dTherm = `M ${x0} ${y0} `;
  res.stations.forEach((s) => {
    dVel += `L ${sx(s.x).toFixed(1)} ${sy(s.deltaMm).toFixed(1)} `;
    dTherm += `L ${sx(s.x).toFixed(1)} ${sy(s.deltaTMm).toFixed(1)} `;
  });

  const pX = sx(res.probe.x);
  const pY = sy(res.probe.deltaMm);

  return `
  <svg viewBox="0 0 ${W} ${H}" width="100%" style="max-width:660px;display:block;margin:0 auto;background:#f8fafc;border:1px solid #cbd5e1;border-radius:10px;">
    <defs>
      <linearGradient id="thArea" x1="0" y1="1" x2="0" y2="0">
        <stop offset="0%" stop-color="#ea580c" stop-opacity="0.30"/>
        <stop offset="100%" stop-color="#fed7aa" stop-opacity="0.04"/>
      </linearGradient>
      <marker id="arrB" markerWidth="6" markerHeight="6" refX="5" refY="3" orient="auto">
        <path d="M0,0 L6,3 L0,6 Z" fill="#0284c7"/>
      </marker>
    </defs>

    <!-- Lorekan 3 Zon -->
    ${!tripped ? `
      <rect x="${x0}" y="34" width="${Math.max(0, pxC1 - x0)}" height="${y0 - 34}" fill="#eff6ff" opacity="0.7"/>
      <rect x="${pxC1}" y="34" width="${Math.max(0, pxC2 - pxC1)}" height="${y0 - 34}" fill="#fffbeb" opacity="0.85"/>
      <rect x="${pxC2}" y="34" width="${Math.max(0, x1 - pxC2)}" height="${y0 - 34}" fill="#f5f3ff" opacity="0.7"/>
    ` : `<rect x="${x0}" y="34" width="${x1 - x0}" height="${y0 - 34}" fill="#f5f3ff" opacity="0.75"/>`}

    <!-- Kawasan Terma & Lengkung δ, δ_t -->
    <path d="${dTherm} L ${x1} ${y0} Z" fill="url(#thArea)"/>
    <path d="${dTherm}" fill="none" stroke="#ea580c" stroke-width="2.2" stroke-dasharray="5,3"/>
    <path d="${dVel}" fill="none" stroke="#0284c7" stroke-width="2.6"/>

    <!-- Aliran masuk -->
    <line x1="20" y1="74" x2="72" y2="74" stroke="#0284c7" stroke-width="2" marker-end="url(#arrB)"/>
    <line x1="20" y1="114" x2="72" y2="114" stroke="#0284c7" stroke-width="2" marker-end="url(#arrB)"/>
    <line x1="20" y1="152" x2="72" y2="152" stroke="#0284c7" stroke-width="2" marker-end="url(#arrB)"/>
    <text x="46" y="54" text-anchor="middle" font-size="10" font-weight="700" fill="#0369a1">U∞=${uInf} m/s</text>
    <text x="46" y="65" text-anchor="middle" font-size="9" fill="#64748b">T∞=${Tinf}°C</text>

    <!-- Penanda x_c1 & Prob -->
    ${!tripped && res.x_c1 < L ? `<line x1="${pxC1}" y1="34" x2="${pxC1}" y2="${y0}" stroke="#d97706" stroke-width="1.2" stroke-dasharray="4,3"/><text x="${pxC1}" y="28" text-anchor="middle" font-size="9" font-weight="700" fill="#b45309">x_c1=${res.x_c1.toFixed(2)}m</text>` : ''}
    <line x1="${pX.toFixed(1)}" y1="36" x2="${pX.toFixed(1)}" y2="${y0}" stroke="#0f172a" stroke-width="1.6" stroke-dasharray="5,3"/>
    <circle cx="${pX.toFixed(1)}" cy="${pY.toFixed(1)}" r="4" fill="#fff" stroke="#0f172a" stroke-width="2"/>
    <text x="${pX.toFixed(1)}" y="46" text-anchor="middle" font-size="9.5" font-weight="700" fill="#0f172a">Prob x=${res.probe.x.toFixed(2)}m</text>

    <!-- Plat Pepejal -->
    <rect x="${x0}" y="${y0}" width="${x1 - x0}" height="18" fill="${Ts > Tinf ? '#9a3412' : '#0f172a'}" rx="2"/>
    <line x1="${x0}" y1="${y0}" x2="${x1}" y2="${y0}" stroke="${Ts > Tinf ? '#dc2626' : '#0f172a'}" stroke-width="2.5"/>
    <text x="${(x0 + x1) / 2}" y="${y0 + 12}" text-anchor="middle" font-size="9.5" font-weight="700" fill="#ffedd5">
      PLAT RATA (L = ${L.toFixed(2)} m, T_s = ${Ts}°C, u = 0) — ${tripped ? 'Mod Tripped (x=0)' : 'Pinggir Hadapan Licin'}
    </text>

    <!-- Legend -->
    <text x="${x0}" y="213" font-size="9.5" font-weight="700" fill="#0284c7">━ δ(x) Lapisan Halaju</text>
    <text x="${x0 + 145}" y="213" font-size="9.5" font-weight="700" fill="#ea580c">╍ δₜ(x) Lapisan Terma</text>
    <text x="${x1}" y="213" text-anchor="end" font-size="9.5" fill="#475569">Skala Y maks: ${res.yScaleMaxMm} mm (δ ≪ x)</text>
  </svg>`;
}

function buildDualCurveSVG(res) {
  const W = 470, H = 215;
  const pad = { l: 50, r: 52, t: 28, b: 34 };
  const plotW = W - pad.l - pad.r;
  const plotH = H - pad.t - pad.b;
  const L = res.params.L;

  const cfVals = res.stations.map((s) => s.cf * 1000);
  const hVals = res.stations.map((s) => s.h_x);
  const cfMax = Math.max(...cfVals, 0.1) * 1.15;
  const hMax = Math.max(...hVals, 1) * 1.15;

  const sx = (x) => pad.l + (x / L) * plotW;
  const syCf = (v) => pad.t + plotH - (v / cfMax) * plotH;
  const syH = (v) => pad.t + plotH - (v / hMax) * plotH;

  let grid = '';
  for (let i = 0; i <= 4; i++) {
    const gy = pad.t + (plotH * i) / 4;
    grid += `<line x1="${pad.l}" y1="${gy}" x2="${W - pad.r}" y2="${gy}" stroke="#e2e8f0" stroke-width="1"/>`;
    grid += `<text x="${pad.l - 5}" y="${gy + 3}" text-anchor="end" font-size="8.5" fill="#7c3aed">${(cfMax * (1 - i / 4)).toFixed(2)}</text>`;
    grid += `<text x="${W - pad.r + 5}" y="${gy + 3}" text-anchor="start" font-size="8.5" fill="#059669">${(hMax * (1 - i / 4)).toFixed(0)}</text>`;
  }

  const dCf = res.stations.map((s, i) => `${i === 0 ? 'M' : 'L'} ${sx(s.x).toFixed(1)} ${syCf(s.cf * 1000).toFixed(1)}`).join(' ');
  const dH = res.stations.map((s, i) => `${i === 0 ? 'M' : 'L'} ${sx(s.x).toFixed(1)} ${syH(s.h_x).toFixed(1)}`).join(' ');
  const pxProbe = sx(res.probe.x);

  return `
  <div>
    <div style="font-size:11.5px;font-weight:700;color:#1e293b;margin-bottom:4px;">Graf 1: Analogi Geseran C<sub>f,x</sub> (×10⁻³) &amp; Pekali Perolakan h<sub>x</sub></div>
    <svg viewBox="0 0 ${W} ${H}" width="100%" style="display:block;background:#fff;border:1px solid #e2e8f0;border-radius:8px;">
      ${grid}
      <line x1="${pad.l}" y1="${pad.t}" x2="${pad.l}" y2="${H - pad.b}" stroke="#94a3b8"/>
      <line x1="${pad.l}" y1="${H - pad.b}" x2="${W - pad.r}" y2="${H - pad.b}" stroke="#94a3b8"/>
      <line x1="${pxProbe.toFixed(1)}" y1="${pad.t}" x2="${pxProbe.toFixed(1)}" y2="${H - pad.b}" stroke="#0f172a" stroke-dasharray="4,3"/>
      <path d="${dCf}" fill="none" stroke="#7c3aed" stroke-width="2.1"/>
      <path d="${dH}" fill="none" stroke="#059669" stroke-width="2.1" stroke-dasharray="5,3"/>
      <text x="${pad.l}" y="14" font-size="9" font-weight="700" fill="#7c3aed">━ C_f,x (×10⁻³)</text>
      <text x="${pad.l + 110}" y="14" font-size="9" font-weight="700" fill="#059669">╍ h_x (W/m²·K)</text>
      <text x="${pad.l + plotW / 2}" y="${H - 6}" text-anchor="middle" font-size="9" font-weight="600" fill="#475569">Kedudukan x (m) [0 → ${L.toFixed(2)} m]</text>
    </svg>
  </div>`;
}

function buildProfileOverlaySVG(res) {
  const W = 470, H = 215;
  const pad = { l: 48, r: 22, t: 28, b: 34 };
  const plotW = W - pad.l - pad.r;
  const plotH = H - pad.t - pad.b;
  const p = res.probe;
  const yMax = Math.max(1.25, Math.min(2.6, p.dtRatio * 1.12));

  const sx = (u) => pad.l + (u / 1.06) * plotW;
  const sy = (e) => pad.t + plotH - (e / yMax) * plotH;

  let dU = `M ${sx(0)} ${sy(0)} `;
  let dT = `M ${sx(0)} ${sy(0)} `;
  for (let i = 1; i <= 50; i++) {
    const eta = (i / 50) * yMax;
    dU += `L ${sx(uStarBlended(eta, p.alpha)).toFixed(1)} ${sy(eta).toFixed(1)} `;
    dT += `L ${sx(thetaStarAt(eta / Math.max(p.dtRatio, 1e-4), p.alpha)).toFixed(1)} ${sy(eta).toFixed(1)} `;
  }

  return `
  <div>
    <div style="font-size:11.5px;font-weight:700;color:#1e293b;margin-bottom:4px;">Graf 2: Profil Bertindih u/U<sub>&infin;</sub> &amp; Suhu &theta;(y) pada x = ${p.x.toFixed(2)} m</div>
    <svg viewBox="0 0 ${W} ${H}" width="100%" style="display:block;background:#fff;border:1px solid #e2e8f0;border-radius:8px;">
      <line x1="${pad.l}" y1="${sy(1.0).toFixed(1)}" x2="${W - pad.r}" y2="${sy(1.0).toFixed(1)}" stroke="#94a3b8" stroke-dasharray="4,3"/>
      <text x="${W - pad.r - 3}" y="${(sy(1.0) - 3).toFixed(1)}" text-anchor="end" font-size="8.5" fill="#64748b">y = δ (${p.deltaMm.toFixed(1)} mm)</text>
      <line x1="${pad.l}" y1="${pad.t}" x2="${pad.l}" y2="${H - pad.b}" stroke="#334155"/>
      <line x1="${pad.l}" y1="${H - pad.b}" x2="${W - pad.r}" y2="${H - pad.b}" stroke="#334155"/>
      <path d="${dT}" fill="none" stroke="#ea580c" stroke-width="2.2" stroke-dasharray="5,3"/>
      <path d="${dU}" fill="none" stroke="#0284c7" stroke-width="2.4"/>
      <text x="${pad.l}" y="14" font-size="9" font-weight="700" fill="#0284c7">━ Halaju u/U∞</text>
      <text x="${pad.l + 100}" y="14" font-size="9" font-weight="700" fill="#ea580c">╍ Suhu θ(y) [δₜ/δ=${p.dtRatio.toFixed(2)}]</text>
      <text x="${pad.l + plotW / 2}" y="${H - 6}" text-anchor="middle" font-size="9" font-weight="600" fill="#475569">Nilai Tak Berdimensi (0 → 1.0)</text>
      <text x="14" y="${pad.t + plotH / 2}" text-anchor="middle" font-size="9" font-weight="600" fill="#475569" transform="rotate(-90 14 ${pad.t + plotH / 2})">y / δ</text>
    </svg>
  </div>`;
}

export function generateOfflineReportHTML(res, comp) {
  const { fluid, params, probe } = res;
  const nowStr = new Date().toLocaleString('ms-MY', { dateStyle: 'medium', timeStyle: 'short' });

  // 5 stesen profil dengan micro-bar
  const pickIdx = [8, 20, 40, 60, 80];
  const maxH = Math.max(...res.stations.map((s) => s.h_x), 1e-6);
  const stationRows = pickIdx.map((idx) => {
    const s = res.stations[idx];
    const barPct = Math.round((s.h_x / maxH) * 100);
    return `
      <tr>
        <td><b>${s.x.toFixed(2)} m</b></td>
        <td>${fmtSci(s.Re_x)}</td>
        <td>${esc(s.regimeLabel)}</td>
        <td>${s.deltaMm.toFixed(1)}</td>
        <td>${s.deltaTMm.toFixed(1)}</td>
        <td>${formatShear(s.tauW).text}</td>
        <td>${s.cf.toFixed(5)}</td>
        <td>
          <div style="display:flex;align-items:center;gap:6px;">
            <span style="min-width:44px;">${s.h_x.toFixed(1)}</span>
            <div style="flex:1;height:6px;background:#e2e8f0;border-radius:3px;overflow:hidden;">
              <div style="width:${barPct}%;height:100%;background:#059669;"></div>
            </div>
          </div>
        </td>
      </tr>`;
  }).join('');

  const sanityCards = res.sanityChecks.map((sc) => {
    const cls = sc.status === 'pass' ? 'sc-pass' : (sc.status === 'fail' ? 'sc-fail' : 'sc-warn');
    const icon = sc.status === 'pass' ? '✓' : (sc.status === 'fail' ? '✕' : '!');
    return `
      <div class="sc-card ${cls}">
        <div class="sc-head"><span>${icon} ${esc(sc.label)}</span><b>${esc(sc.value)}</b></div>
        <div class="sc-detail">${esc(sc.detail)}</div>
      </div>`;
  }).join('');

  const whatIfRows = comp.whatIfU.map((w) => `
    <tr ${w.mult === 1 ? 'style="background:#eff6ff;font-weight:600;"' : ''}>
      <td>${w.mult}× (${w.uInf.toFixed(2)} m/s)</td>
      <td>${fmtSci(w.Re_L)}</td>
      <td>${w.x_c1 > 10 ? '>10 m' : `${w.x_c1.toFixed(2)} m`}</td>
      <td>${w.deltaEndMm.toFixed(1)} mm</td>
      <td>${formatDrag(w.dragPerWidth).text}</td>
      <td>${w.h_avg.toFixed(1)} W/m²·K</td>
      <td>${formatHeatRate(w.Q_kW_perWidth * 1000).text}</td>
    </tr>`).join('');

  return `<!DOCTYPE html>
<html lang="ms">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>Laporan Lapisan Sempadan Plat Rata — ${esc(fluid.short)}</title>
<style>
  * { box-sizing: border-box; }
  body { font-family: 'Segoe UI', system-ui, -apple-system, sans-serif; color: #0f172a; background: #f1f5f9; margin: 0; padding: 20px; line-height: 1.5; font-size: 13px; }
  .sheet { max-width: 980px; margin: 0 auto; background: #ffffff; border: 1px solid #cbd5e1; border-radius: 14px; padding: 26px 30px; box-shadow: 0 8px 24px rgba(15,23,42,0.06); }
  .header { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #0369a1; padding-bottom: 14px; margin-bottom: 16px; gap: 12px; }
  .badge { display: inline-block; background: #e0f2fe; color: #0369a1; font-size: 10px; font-weight: 700; padding: 3px 8px; border-radius: 999px; text-transform: uppercase; letter-spacing: 0.05em; }
  h1 { margin: 5px 0 3px; font-size: 19px; color: #0f172a; }
  h2 { font-size: 13.5px; color: #0369a1; border-left: 4px solid #0284c7; padding-left: 10px; margin: 20px 0 10px; text-transform: uppercase; letter-spacing: 0.03em; }
  .btn-print { background: #0369a1; color: #fff; border: none; padding: 9px 15px; border-radius: 8px; font-weight: 700; cursor: pointer; font-size: 12px; }
  .kpi-grid { display: grid; grid-template-columns: repeat(6, 1fr); gap: 9px; margin: 12px 0 18px; }
  .kpi { background: #0f172a; color: #f8fafc; padding: 10px 8px; border-radius: 10px; text-align: center; }
  .kpi .lbl { font-size: 9.5px; color: #94a3b8; text-transform: uppercase; font-weight: 600; }
  .kpi .val { font-size: 15.5px; font-weight: 800; margin-top: 3px; color: #38bdf8; }
  .kpi .sub { font-size: 9px; color: #cbd5e1; margin-top: 2px; }
  .two-col { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; }
  .box { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 10px; padding: 12px 14px; }
  .muted { color: #64748b; font-size: 11px; }
  table { width: 100%; border-collapse: collapse; margin-top: 8px; font-size: 11.5px; }
  th, td { border: 1px solid #e2e8f0; padding: 6px 8px; text-align: left; }
  th { background: #f1f5f9; font-weight: 700; color: #334155; font-size: 10.5px; }
  .eq { background: #fff; border: 1px solid #cbd5e1; border-radius: 6px; padding: 7px 10px; font-family: 'Cambria Math', 'Times New Roman', serif; font-size: 12.5px; margin: 6px 0; }
  .sc-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin-top: 10px; }
  .sc-card { border-radius: 8px; padding: 9px 11px; border: 1px solid; }
  .sc-pass { background: #f0fdf4; border-color: #86efac; color: #14532d; }
  .sc-warn { background: #fffbeb; border-color: #fcd34d; color: #78350f; }
  .sc-fail { background: #fef2f2; border-color: #fca5a5; color: #7f1d1d; }
  .sc-head { display: flex; justify-content: space-between; font-size: 11px; font-weight: 700; }
  .sc-detail { font-size: 10.5px; margin-top: 3px; opacity: 0.9; }
  details { border: 1px solid #cbd5e1; border-radius: 8px; padding: 10px 14px; margin-bottom: 10px; background: #f8fafc; }
  summary { font-weight: 700; color: #0369a1; cursor: pointer; }
  @media print {
    body { background: #fff; padding: 0; font-size: 11px; }
    .sheet { border: none; box-shadow: none; padding: 0; max-width: 100%; }
    .no-print { display: none !important; }
    .two-col, .sc-grid, details { break-inside: avoid; }
    @page { size: A4 portrait; margin: 12mm; }
  }
</style>
</head>
<body>
<div class="sheet">
  <div class="header">
    <div>
      <span class="badge">Laporan Analisis Lapisan Sempadan • Luar Talian (Offline A4)</span>
      <h1>Aliran Luaran Merentasi Plat Rata &amp; Analogi Pemindahan Haba</h1>
      <div class="muted">Bendalir: <b>${esc(fluid.name)}</b> @ T<sub>f</sub> = ${fluid.T_film.toFixed(1)}°C (Pr = ${fluid.Pr < 0.1 ? fluid.Pr.toFixed(4) : fluid.Pr.toFixed(2)}) &nbsp;|&nbsp; U<sub>&infin;</sub> = ${params.uInf.toFixed(1)} m/s &nbsp;|&nbsp; L = ${params.L.toFixed(2)} m &nbsp;|&nbsp; Dijana: ${esc(nowStr)}</div>
    </div>
    <button class="btn-print no-print" onclick="window.print()">🖨️ Cetak / Simpan PDF (A4)</button>
  </div>

  <!-- 6 KAD KPI -->
  <div class="kpi-grid">
    <div class="kpi"><div class="lbl">Re<sub>x</sub> @ Prob</div><div class="val">${fmtSci(probe.Re_x)}</div><div class="sub">${esc(probe.regimeLabel)}</div></div>
    <div class="kpi"><div class="lbl">&delta; / &delta;<sub>t</sub> @ Prob</div><div class="val" style="color:#fb923c;">${probe.deltaMm.toFixed(1)} / ${probe.deltaTMm.toFixed(1)}</div><div class="sub">mm (&delta;<sub>t</sub>/&delta;=${probe.dtRatio.toFixed(2)})</div></div>
    <div class="kpi"><div class="lbl">Tegasan &tau;<sub>w</sub>(x)</div><div class="val" style="color:#a78bfa;">${formatShear(probe.tauW).text}</div><div class="sub">C<sub>f,x</sub> = ${probe.cf.toFixed(5)}</div></div>
    <div class="kpi"><div class="lbl">Pekali h<sub>x</sub></div><div class="val" style="color:#34d399;">${probe.h_x.toFixed(1)}</div><div class="sub">W/(m²·K)</div></div>
    <div class="kpi"><div class="lbl">Seretan F<sub>D</sub>/W</div><div class="val" style="color:#a78bfa;">${formatDrag(res.dragPerWidth).text}</div><div class="sub">C&#772;<sub>f</sub> = ${res.Cf_avg.toFixed(5)}</div></div>
    <div class="kpi"><div class="lbl">Haba Q&#775;/W</div><div class="val" style="color:#facc15;">${formatHeatRate(res.Q_perWidth).text}</div><div class="sub">h&#772;<sub>L</sub> = ${res.h_avg.toFixed(1)} W/m²K</div></div>
  </div>

  <h2>1. Diagnosis Sebab–Akibat &amp; Skematik Plat Rata</h2>
  <div class="box" style="margin-bottom:10px;">
    <b>Diagnosis Fizikal:</b> ${esc(res.diagnosis.summary)}<br>
    <span class="muted"><b>Panduan P&amp;P:</b> ${esc(res.diagnosis.tip)}</span>
  </div>
  ${buildFlatPlateSchematicSVG(res)}

  <h2>2. Kamus Istilah &amp; Perkaitan Fizikal Utama</h2>
  <table>
    <thead><tr><th>Simbol</th><th>Nama Parameter</th><th>Nilai @ x = ${probe.x.toFixed(2)} m</th><th>Peranan dalam Lapisan Sempadan</th></tr></thead>
    <tbody>
      <tr><td><b>Re<sub>x</sub></b></td><td>Nombor Reynolds Tempatan (U<sub>&infin;</sub>x/&nu;)</td><td>${fmtSci(probe.Re_x)}</td><td>Meningkat secara linear dengan x; menentukan titik peralihan x<sub>c1</sub> dan x<sub>c2</sub>.</td></tr>
      <tr><td><b>&delta;(x), &delta;<sub>t</sub>(x)</b></td><td>Ketebalan Lapisan Halaju &amp; Terma</td><td>${probe.deltaMm.toFixed(2)} mm / ${probe.deltaTMm.toFixed(2)} mm</td><td>Nisbah &delta;<sub>t</sub>/&delta; dikawal oleh Nombor Prandtl (Pr = &nu;/&alpha;).</td></tr>
      <tr><td><b>&part;u/&part;y|<sub>y=0</sub></b></td><td>Kecerunan Halaju Fizikal di Dinding</td><td>${fmtSci(probe.dudyWall)} s<sup>&minus;1</sup></td><td>Menentukan tegasan ricih sebenar &tau;<sub>w</sub> = &mu;(&part;u/&part;y)|<sub>0</sub> (menurun dalam laminar, melonjak di bergelora).</td></tr>
      <tr><td><b>C<sub>f,x</sub> / 2 vs j<sub>H</sub></b></td><td>Analogi Chilton–Colburn</td><td>${probe.cfHalf.toFixed(5)} vs ${probe.j_H.toFixed(5)}</td><td>Menghubungkan geseran permukaan secara langsung dengan pemindahan haba (St<sub>x</sub>Pr<sup>2/3</sup>).</td></tr>
    </tbody>
  </table>

  <h2>3. Graf Analogi Geseran–Haba &amp; Profil Bertindih (Vektor SVG)</h2>
  <div class="two-col">
    ${buildDualCurveSVG(res)}
    ${buildProfileOverlaySVG(res)}
  </div>

  <h2>4. Jadual Profil Stesen Sepanjang Plat Rata</h2>
  <table>
    <thead>
      <tr><th>x (m)</th><th>Re<sub>x</sub></th><th>Rejim</th><th>&delta; (mm)</th><th>&delta;<sub>t</sub> (mm)</th><th>&tau;<sub>w</sub></th><th>C<sub>f,x</sub></th><th>h<sub>x</sub> (W/m²·K)</th></tr>
    </thead>
    <tbody>${stationRows}</tbody>
  </table>

  <h2>5. Pengiraan Langkah demi Langkah &amp; 4 Sanity Check Gauges</h2>
  <div class="box">
    <b>Langkah 1 — Sifat Bendalir pada Suhu Filem T<sub>f</sub> = (T<sub>s</sub>+T<sub>&infin;</sub>)/2 = ${fluid.T_film.toFixed(1)}°C (${esc(fluid.tableRef)}):</b>
    ${fluid.outOfRange ? `<div style="background:#fef2f2;border:1px solid #fca5a5;color:#7f1d1d;padding:5px 9px;border-radius:6px;margin:5px 0;font-size:11px;"><b>Amaran Pengapitan Jadual:</b> T<sub>f</sub> melangkaui julat ${fluid.validRange[0]}–${fluid.validRange[1]}°C; sifat dikapit pada <b>${fluid.clampedT}°C</b>.</div>` : ''}
    <div class="eq">&rho; = ${fluid.rho.toFixed(fluid.rho < 10 ? 3 : 1)} kg/m³, &nu; = ${fluid.nu.toExponential(3)} m²/s, &mu; = ${fluid.mu.toExponential(3)} Pa·s, k = ${fluid.k.toFixed(fluid.k < 1 ? 4 : 2)} W/(m·K), C<sub>p</sub> = ${Math.round(fluid.cp)} J/(kg·K), Pr = ${fluid.Pr < 0.1 ? fluid.Pr.toFixed(4) : fluid.Pr.toFixed(2)}</div>

    <b>Langkah 2 — Nombor Reynolds Tempatan &amp; Titik Peralihan pada x = ${probe.x.toFixed(2)} m:</b>
    <div class="eq">Re<sub>x</sub> = U<sub>&infin;</sub>·x / &nu; = (${params.uInf})(${probe.x.toFixed(2)}) / (${fluid.nu.toExponential(3)}) = <b>${fmtSci(probe.Re_x)}</b> &rArr; <b>${esc(probe.regimeLabel)}</b><br>
    x<sub>c1</sub> = 5×10<sup>5</sup>&nu;/U<sub>&infin;</sub> = <b>${params.tripped ? '0 (Tripped)' : `${res.x_c1.toFixed(3)} m`}</b> &nbsp;|&nbsp; x<sub>c2</sub> = 1×10<sup>6</sup>&nu;/U<sub>&infin;</sub> = <b>${params.tripped ? '0 (Tripped)' : `${res.x_c2.toFixed(3)} m`}</b></div>

    <b>Langkah 3 — Ketebalan &delta;, &delta;<sub>t</sub>, Geseran C<sub>f,x</sub> &amp; Tegasan Ricih &tau;<sub>w</sub>:</b>
    <div class="eq">&delta;(x) = <b>${probe.deltaMm.toFixed(2)} mm</b> &nbsp;|&nbsp; &delta;<sub>t</sub>(x) = <b>${probe.deltaTMm.toFixed(2)} mm</b> (&delta;<sub>t</sub>/&delta; = ${probe.dtRatio.toFixed(2)})<br>
    C<sub>f,x</sub> = <b>${probe.cf.toFixed(5)}</b> &nbsp;|&nbsp; &tau;<sub>w</sub> = C<sub>f,x</sub>(½&rho;U<sub>&infin;</sub>²) = <b>${formatShear(probe.tauW).text}</b> (${probe.tauW.toExponential(3)} Pa) &nbsp;|&nbsp; (&part;u/&part;y)|<sub>0</sub> = &tau;<sub>w</sub>/&mu; = <b>${fmtSci(probe.dudyWall)} s<sup>&minus;1</sup></b></div>

    <b>Langkah 4 — Pemindahan Haba Tempatan (${esc(probe.corrFull)}) &amp; Semakan Colburn:</b>
    <div class="eq">Rujukan: ${esc(probe.textbookRef)}<br>
    Nu<sub>x</sub> = <b>${probe.Nu_x.toFixed(1)}</b> &nbsp;&rArr;&nbsp; h<sub>x</sub> = Nu<sub>x</sub>·k / x = <b>${probe.h_x.toFixed(2)} W/(m²·K)</b> &nbsp;|&nbsp; q&Prime;(x) = h<sub>x</sub>(T<sub>s</sub> &minus; T<sub>&infin;</sub>) = <b>${formatFlux(probe.qFlux).text}</b><br>
    Analogi Colburn: C<sub>f,x</sub>/2 = <b>${probe.cfHalf.toFixed(5)}</b> vs St<sub>x</sub>Pr<sup>2/3</sup> = <b>${probe.j_H.toFixed(5)}</b> (beza ${probe.colburnDiffPct.toFixed(1)}%)</div>

    <b>Langkah 5 — Prestasi Keseluruhan Plat (L = ${params.L.toFixed(2)} m, per unit lebar W = 1 m):</b>
    <div class="eq">F<sub>D</sub>/W = &int;<sub>0</sub><sup>L</sup> &tau;<sub>w</sub>(x) dx = <b>${formatDrag(res.dragPerWidth).text}</b> (C&#772;<sub>f</sub> = ${res.Cf_avg.toFixed(5)}) &nbsp;|&nbsp; h&#772;<sub>L</sub> = <b>${res.h_avg.toFixed(2)} W/(m²·K)</b> &nbsp;|&nbsp; Q&#775;/W = <b>${formatHeatRate(res.Q_perWidth).text}</b></div>
  </div>
  <div class="sc-grid">${sanityCards}</div>

  <h2>6. Senarai Lengkap Andaian &amp; Limitasi Model</h2>
  <div class="two-col">
    <div class="box">
      <b>Andaian Lapisan Sempadan Prandtl:</b>
      <ul style="margin:5px 0 0;padding-left:18px;">
        <li>Aliran <b>mantap (steady)</b>, 2D, fasa tunggal, dan tak boleh mampat.</li>
        <li>Gradien tekanan aliran bebas sifar (<b>&nabla;p = 0</b>, plat rata selari aliran).</li>
        <li>Lapisan sempadan nipis (<b>&delta; &ll; x</b>) supaya konduksi &amp; resapan paksi diabaikan.</li>
        <li>Suhu permukaan plat seragam (<b>T<sub>s</sub> = malar</b>) dengan sifat bendalir malar.</li>
      </ul>
    </div>
    <div class="box">
      <b>Limitasi Kejuruteraan:</b>
      <ul style="margin:5px 0 0;padding-left:18px;">
        <li>Tidak memodelkan pemisahan aliran (*flow separation*) bagi permukaan melengkung atau &part;p/&part;x &gt; 0.</li>
        <li>Analogi Colburn tidak sah bagi logam cecair (Pr &ll; 1) atau aliran dengan rintangan tekanan (*form drag*).</li>
        <li>Peralihan sebenar bergantung kepada kekasaran permukaan dan keamatan gelora aliran bebas.</li>
      </ul>
    </div>
  </div>

  <h2>7. Rujukan Buku Teks Piawai (Çengel &amp; Incropera Bab 7)</h2>
  <table>
    <thead><tr><th>Korelasi / Konsep</th><th>Persamaan Piawai</th><th>Rujukan Buku Teks</th></tr></thead>
    <tbody>
      <tr><td>Laminar Blasius (&delta;, C<sub>f,x</sub>, Nu<sub>x</sub>)</td><td>&delta;=5x/Re<sub>x</sub><sup>1/2</sup> | C<sub>f,x</sub>=0.664/Re<sub>x</sub><sup>1/2</sup> | Nu<sub>x</sub>=0.332 Re<sub>x</sub><sup>1/2</sup> Pr<sup>1/3</sup></td><td>Çengel Pers. (7-19, 7-21); Incropera (7.19–7.23)</td></tr>
      <tr><td>Bergelora Plat Rata (0.6&le;Pr&le;60)</td><td>&delta;=0.37x/Re<sub>x</sub><sup>0.2</sup> | C<sub>f,x</sub>=0.0592/Re<sub>x</sub><sup>0.2</sup> | Nu<sub>x</sub>=0.0296 Re<sub>x</sub><sup>0.8</sup> Pr<sup>1/3</sup></td><td>Çengel Pers. (7-20, 7-22); Incropera (7.34–7.36)</td></tr>
      <tr><td>Logam Cecair (Pr &ll; 1, Pe<sub>x</sub>&ge;100)</td><td>Nu<sub>x</sub> = 0.565 Pe<sub>x</sub><sup>1/2</sup> = 0.565 (Re<sub>x</sub>Pr)<sup>1/2</sup></td><td>Çengel Pers. (7-28); Incropera Pers. (7.32)</td></tr>
      <tr><td>Analogi Chilton–Colburn</td><td>C<sub>f,x</sub> / 2 = St<sub>x</sub> Pr<sup>2/3</sup> (0.6 &le; Pr &le; 60)</td><td>Çengel Pers. (6-63); Incropera Pers. (6.70)</td></tr>
    </tbody>
  </table>

  <h2>8. Lampiran P&amp;P &amp; Analisis Lanjutan</h2>

  <details open>
    <summary>A. Analisis What-If Halaju (0.5×, 1×, 2×) &amp; Perbandingan Licin vs. Tripped</summary>
    <p style="margin:6px 0;">Kesan memasang <b>Wayar Pengganggu (Tripped di x=0)</b> berbanding Plat Licin: Daya seretan F<sub>D</sub> berubah <b>+${comp.dragIncreasePct.toFixed(1)}%</b> manakala kadar haba Q&#775; berubah <b>+${comp.heatIncreasePct.toFixed(1)}%</b>.</p>
    <table>
      <thead><tr><th>Halaju U<sub>&infin;</sub></th><th>Re<sub>L</sub></th><th>x<sub>c1</sub></th><th>&delta;(L)</th><th>F<sub>D</sub>/W</th><th>h&#772;<sub>L</sub></th><th>Q&#775;/W</th></tr></thead>
      <tbody>${whatIfRows}</tbody>
    </table>
  </details>

  <details>
    <summary>B. Jadual Pengesahan Makmal &amp; Soalan Refleksi Pelajar</summary>
    <table>
      <thead><tr><th>Parameter @ x = ${probe.x.toFixed(2)} m</th><th>Nilai Simulasi</th><th>Kiraan Manual Pelajar</th><th>% Beza</th></tr></thead>
      <tbody>
        <tr><td>Nombor Reynolds (Re<sub>x</sub>)</td><td>${fmtSci(probe.Re_x)}</td><td></td><td></td></tr>
        <tr><td>Ketebalan &delta;(x) &amp; &delta;<sub>t</sub>(x) (mm)</td><td>${probe.deltaMm.toFixed(2)} / ${probe.deltaTMm.toFixed(2)}</td><td></td><td></td></tr>
        <tr><td>Tegasan Ricih &tau;<sub>w</sub></td><td>${formatShear(probe.tauW).text}</td><td></td><td></td></tr>
        <tr><td>Pekali Perolakan h<sub>x</sub> (W/m²·K)</td><td>${probe.h_x.toFixed(2)}</td><td></td><td></td></tr>
      </tbody>
    </table>
    <ol style="margin:8px 0 0;padding-left:18px;">
      <li>Mengapakah kecerunan tak berdimensi (&part;u*/&part;&eta;)<sub>0</sub> kekal 1.50 dalam zon laminar tetapi kecerunan fizikal (&part;u/&part;y)<sub>0</sub> dan &tau;<sub>w</sub> semakin menurun apabila x meningkat?</li>
      <li>Bagaimanakah graf C<sub>f,x</sub>(x) dan h<sub>x</sub>(x) membuktikan Analogi Reynolds–Chilton–Colburn secara visual?</li>
      <li>Apakah perbezaan fizikal utama apabila plat rata ini digulung menjadi paip (aliran dalaman)?</li>
    </ol>
  </details>

  <details>
    <summary>C. Panduan Do &amp; Don't Analisis Lapisan Sempadan</summary>
    <div class="two-col" style="margin-top:8px;">
      <div>
        <b style="color:#166534;">✓ DO:</b>
        <ul style="margin:4px 0 0;padding-left:18px;">
          <li>Sentiasa semak Re<sub>L</sub> berbanding Re<sub>cr</sub> = 5×10<sup>5</sup> sebelum memilih formula laminar atau campuran.</li>
          <li>Bezakan antara nilai tempatan (h<sub>x</sub>, C<sub>f,x</sub>) dengan nilai purata sepanjang plat (h&#772;<sub>L</sub> = 2h<sub>L</sub> bagi laminar!).</li>
          <li>Gunakan korelasi khas Pe<sub>x</sub> apabila Pr &lt; 0.6 (logam cecair).</li>
        </ul>
      </div>
      <div>
        <b style="color:#991b1b;">✕ DON'T:</b>
        <ul style="margin:4px 0 0;padding-left:18px;">
          <li>Jangan keliru antara Re<sub>x</sub> plat rata (berubah dengan x) dengan Re<sub>D</sub> paip (mengikut diameter D).</li>
          <li>Jangan pakai formula &delta;<sub>t</sub>/&delta; = Pr<sup>&minus;1/3</sup> untuk logam cecair atau aliran bergelora.</li>
          <li>Jangan guna C<sub>f,x</sub> untuk mencari jumlah seretan tanpa mengintegralkan dari x = 0 hingga L.</li>
        </ul>
      </div>
    </div>
  </details>
</div>
</body>
</html>`;
}

export function downloadOfflineReport(res, comp) {
  const html = generateOfflineReportHTML(res, comp);
  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const stamp = new Date().toISOString().slice(0, 10);
  a.href = url;
  a.download = `Laporan-Lapisan-Sempadan-${res.fluid.id}-${stamp}.html`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
