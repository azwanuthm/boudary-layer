// src/main.js
// Pengurusan State, Gelung Animasi 60 FPS Berpusat, Mod Uji Pemahaman & Integrasi 4 Tab P&P

import {
  getFluidAtFilmTemp,
  PRESETS,
  solveFlatPlate,
  compareConfigurations,
  thermalToVelRatio,
  formatDrag,
  formatShear,
  formatHeatRate,
  formatFlux,
} from './physics.js';
import {
  FlatPlateSimulation,
  LectureDemoSimulation,
  PrandtlLabSimulation,
  LECTURE_SCENES,
} from './simulation.js';
import {
  BoundaryLayerCharts,
  drawPrandtlOverlayProfile,
} from './charts.js';
import { downloadOfflineReport } from './reportExporter.js';

// --- PEMETAAN SLIDER LOGARITMIK U_inf (0.2 - 40 m/s) ---
const LOG_U_MIN = 0.2;
const LOG_U_MAX = 40.0;

function logToSlider(val, minV, maxV) {
  const c = Math.max(minV, Math.min(maxV, val));
  return Math.round(((Math.log10(c) - Math.log10(minV)) / (Math.log10(maxV) - Math.log10(minV))) * 1000);
}

function sliderToLog(sVal, minV, maxV) {
  const f = Math.max(0, Math.min(1, Number(sVal) / 1000));
  return Math.pow(10, Math.log10(minV) + f * (Math.log10(maxV) - Math.log10(minV)));
}

function roundNice(v) {
  if (v >= 10) return Number(v.toFixed(1));
  if (v >= 1) return Number(v.toFixed(2));
  return Number(v.toFixed(3));
}

function fmtSciHtml(num) {
  if (num <= 0) return '0';
  const e = Math.floor(Math.log10(Math.abs(num)));
  if (e >= -2 && e <= 3) return num.toFixed(e < 0 ? 3 : 1);
  return `${(num / Math.pow(10, e)).toFixed(2)}×10<sup>${e}</sup>`;
}

// --- STATE UTAMA ---
const state = {
  activeTab: 'simulasi',
  activePreset: 'wind_tunnel_air',
  isCustomModified: false,

  fluid: 'air',
  uInf: 14.0,
  L: 2.0,
  Ts: 80,
  Tinf: 20,
  probeX: 0.90,
  tripped: false,

  // Visual toggles
  paused: false,
  showTrails: true,
  showThermalLayer: true,
  showSublayer: true,
  showTangent: true,
  quizMode: false,
  lockAnalogyY: false,

  // Tab 2: Demonstrasi Kuliah & Makmal Pr
  demoScene: 1,
  labPr: 0.71,
};

let currentRes = null;
let currentComp = null;

let mainSim = null;
let lectureSim = null;
let prandtlSim = null;
let charts = null;

const $ = (id) => document.getElementById(id);

function init() {
  mainSim = new FlatPlateSimulation($('flatPlateCanvas'), (newX) => {
    state.probeX = newX;
    recomputeAndRender();
  });
  lectureSim = new LectureDemoSimulation($('lectureCanvas'));
  prandtlSim = new PrandtlLabSimulation($('prandtlCanvas'));
  charts = new BoundaryLayerCharts($('analogyChart'), $('profileCanvas'));

  renderPresetPills();
  renderSceneButtons();
  bindEvents();

  applyPreset('wind_tunnel_air');
  updateLectureUI();
  updatePrandtlLabUI();

  // Gelung animasi 60 FPS berpusat (hanya mengemas kini tab yang sedang aktif!)
  let lastT = performance.now();
  const loop = (now) => {
    const dt = Math.min(0.05, (now - lastT) / 1000);
    lastT = now;

    if (!state.paused) {
      if (state.activeTab === 'simulasi') {
        mainSim.step(dt);
        mainSim.draw();
      } else if (state.activeTab === 'kuliah') {
        lectureSim.step(dt);
        lectureSim.draw();
        prandtlSim.step(dt);
        prandtlSim.draw();
      }
    }
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}

function renderPresetPills() {
  const wrap = $('presetButtons');
  wrap.innerHTML = Object.values(PRESETS)
    .map(
      (p) => `
      <button type="button" data-preset="${p.id}" title="${p.name} — ${p.shortDesc}"
        class="preset-btn px-2.5 py-1 rounded-full text-[11px] font-bold border transition flex items-center gap-1 whitespace-nowrap">
        <span>${p.icon}</span><span>${p.shortName}</span>
      </button>`
    )
    .join('');

  wrap.querySelectorAll('.preset-btn').forEach((btn) => {
    btn.addEventListener('click', () => applyPreset(btn.dataset.preset));
  });
}

function renderSceneButtons() {
  const labels = {
    1: 'Aliran Seragam',
    2: 'Tanpa Gelincir (Dye)',
    3: 'Pertumbuhan δ & τ_w',
    4: '3 Rejim & Sublapisan',
  };
  document.querySelectorAll('.scene-btn').forEach((btn) => {
    const sc = Number(btn.dataset.scene);
    btn.innerHTML = `
      <span class="w-5 h-5 rounded-full text-[11px] font-bold flex items-center justify-center shrink-0">${sc}</span>
      <span class="text-xs font-semibold leading-tight">${labels[sc]}</span>`;
    btn.addEventListener('click', () => {
      state.demoScene = sc;
      lectureSim.setScene(sc);
      updateLectureUI();
    });
  });
}

function applyPreset(presetId) {
  const p = PRESETS[presetId];
  if (!p) return;

  state.activePreset = presetId;
  state.isCustomModified = false;
  state.fluid = p.fluid;
  state.uInf = p.uInf;
  state.L = p.L;
  state.Ts = p.Ts;
  state.Tinf = p.Tinf;
  state.probeX = p.probeX;
  state.tripped = p.tripped;

  if (state.lockAnalogyY) toggleAnalogyLock(false);

  syncControlsFromState();
  recomputeAndRender();
}

function markCustom() {
  state.isCustomModified = true;
  updatePresetHighlight();
}

function updatePresetHighlight() {
  document.querySelectorAll('.preset-btn').forEach((btn) => {
    const active = !state.isCustomModified && btn.dataset.preset === state.activePreset;
    btn.className = active
      ? 'preset-btn px-2.5 py-1 rounded-full text-[11px] font-bold border transition flex items-center gap-1 whitespace-nowrap bg-sky-600 text-white border-sky-700 shadow-sm'
      : 'preset-btn px-2.5 py-1 rounded-full text-[11px] font-semibold border transition flex items-center gap-1 whitespace-nowrap bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-200';
  });
  $('presetCustomBadge').classList.toggle('hidden', !state.isCustomModified);
}

function syncControlsFromState() {
  const fl = getFluidAtFilmTemp(state.fluid, state.Ts, state.Tinf);
  $('badgeFluidPr').textContent = `Pr = ${fl.Pr < 0.1 ? fl.Pr.toFixed(4) : fl.Pr.toFixed(2)}`;
  $('badgeFluidTfilm').textContent = `${fl.T_film.toFixed(1)}°C${fl.outOfRange ? ' (kapit)' : ''}`;

  document.querySelectorAll('.fluid-btn').forEach((btn) => {
    const active = btn.dataset.fluid === state.fluid;
    btn.className = active
      ? 'fluid-btn py-1.5 px-2 rounded-lg text-[11px] font-bold border transition bg-slate-900 text-white border-slate-900 shadow-sm'
      : 'fluid-btn py-1.5 px-2 rounded-lg text-[11px] font-semibold border transition bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-200';
  });

  $('btnEdgeSmooth').className = !state.tripped
    ? 'py-1.5 px-2 rounded-lg text-[11px] font-bold border transition bg-sky-600 text-white border-sky-700 shadow-sm'
    : 'py-1.5 px-2 rounded-lg text-[11px] font-semibold border transition bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-200';

  $('btnEdgeTripped').className = state.tripped
    ? 'py-1.5 px-2 rounded-lg text-[11px] font-bold border transition bg-violet-600 text-white border-violet-700 shadow-sm'
    : 'py-1.5 px-2 rounded-lg text-[11px] font-semibold border transition bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-200';

  $('inpUinf').value = roundNice(state.uInf);
  $('rngUinf').value = logToSlider(state.uInf, LOG_U_MIN, LOG_U_MAX);
  $('lblUinfVal').textContent = `${state.uInf.toFixed(state.uInf >= 10 ? 1 : 2)} m/s`;

  $('inpL').value = state.L.toFixed(1);
  $('rngL').value = Math.max(0.5, Math.min(5.0, state.L));
  $('lblLVal').textContent = `${state.L.toFixed(2)} m`;

  $('inpTs').value = state.Ts;
  $('rngTs').value = Math.max(0, Math.min(320, state.Ts));
  $('lblTsVal').textContent = `${state.Ts}°C`;

  $('inpTinf').value = state.Tinf;
  $('rngTinf').value = Math.max(0, Math.min(260, state.Tinf));
  $('lblTinfVal').textContent = `${state.Tinf}°C`;

  $('fluidPropsMini').innerHTML = `
    <div>&rho;: <b>${fl.rho.toFixed(fl.rho < 10 ? 3 : 1)}</b> kg/m³</div>
    <div>&nu;: <b>${fl.nu.toExponential(2)}</b> m²/s</div>
    <div>&mu;: <b>${fl.mu.toExponential(2)}</b> Pa·s</div>
    <div>k: <b>${fl.k.toFixed(fl.k < 1 ? 4 : 2)}</b> W/m·K</div>
    <div>C<sub>p</sub>: <b>${Math.round(fl.cp)}</b> J/kg·K</div>
    <div>&alpha;: <b>${fl.alpha.toExponential(2)}</b> m²/s</div>
  `;

  updatePresetHighlight();
}

function toggleAnalogyLock(force = null) {
  state.lockAnalogyY = force !== null ? force : !state.lockAnalogyY;
  charts.setYAxisLock(state.lockAnalogyY);
  const btn = $('btnLockAnalogyY');
  btn.textContent = state.lockAnalogyY ? '🔒 Paksi Dikunci' : '🔓 Kunci Paksi';
  btn.className = state.lockAnalogyY
    ? 'text-[10px] font-bold px-2 py-0.5 rounded border border-sky-400 bg-sky-50 text-sky-800 transition'
    : 'text-[10px] font-bold px-2 py-0.5 rounded border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-600 transition';
}

function bindEvents() {
  // Navigasi 4 Tab
  document.querySelectorAll('.tab-btn').forEach((btn) => {
    btn.addEventListener('click', () => switchTab(btn.dataset.tab));
  });
  document.querySelectorAll('[data-goto-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      switchTab(btn.dataset.gotoTab);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
  });

  // Bar Atas
  $('btnExportReport').addEventListener('click', () => {
    if (currentRes && currentComp) downloadOfflineReport(currentRes, currentComp);
  });

  $('btnQuizMode').addEventListener('click', () => {
    state.quizMode = !state.quizMode;
    updateQuizUI();
  });
  $('btnRevealQuiz').addEventListener('click', () => {
    state.quizMode = false;
    updateQuizUI();
  });
  $('btnCheckQuiz').addEventListener('click', checkQuizAnswers);

  $('btnPause').addEventListener('click', () => {
    state.paused = !state.paused;
    $('btnPause').textContent = state.paused ? '▶ Sambung' : '⏸ Jeda';
    mainSim.setOptions({ paused: state.paused });
    lectureSim.setOptions({ playing: !state.paused });
    prandtlSim.setOptions({ playing: !state.paused });
  });

  $('chkTrails').addEventListener('change', (e) => {
    state.showTrails = e.target.checked;
    mainSim.setOptions({ showTrails: state.showTrails });
    lectureSim.setOptions({ showTrails: state.showTrails });
    prandtlSim.setOptions({ showTrails: state.showTrails });
  });

  $('chkThermalLayer').addEventListener('change', (e) => {
    state.showThermalLayer = e.target.checked;
    mainSim.setOptions({ showThermalLayer: state.showThermalLayer });
    if (currentRes) charts.update(currentRes, { showThermalProfile: state.showThermalLayer });
  });

  $('chkTangent').addEventListener('change', (e) => {
    state.showTangent = e.target.checked;
    if (currentRes) charts.update(currentRes, { showTangent: state.showTangent });
  });

  $('chkSublayer').addEventListener('change', (e) => {
    state.showSublayer = e.target.checked;
    mainSim.setOptions({ showSublayer: state.showSublayer });
  });

  $('btnFullscreen').addEventListener('click', () => {
    if (!document.fullscreenElement) document.documentElement.requestFullscreen?.().catch(() => {});
    else document.exitFullscreen?.().catch(() => {});
  });

  // Reset & Kunci Paksi
  $('btnResetPreset').addEventListener('click', () => applyPreset(state.activePreset));
  $('btnLockAnalogyY').addEventListener('click', () => toggleAnalogyLock());

  // Kawalan Zon Kiri
  document.querySelectorAll('.fluid-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.fluid = btn.dataset.fluid;
      // Laras suhu selamat secara automatik jika bertukar ke Logam Cecair (takat lebur 98°C)
      if (state.fluid === 'liquid_metal' && (state.Tinf < 120 || state.Ts < 120)) {
        state.Tinf = 200;
        state.Ts = 280;
      } else if (state.fluid === 'water' && (state.Ts >= 100 || state.Tinf >= 100)) {
        state.Tinf = 20;
        state.Ts = 70;
      }
      markCustom();
      syncControlsFromState();
      recomputeAndRender();
    });
  });

  $('btnEdgeSmooth').addEventListener('click', () => {
    state.tripped = false;
    markCustom();
    syncControlsFromState();
    recomputeAndRender();
  });
  $('btnEdgeTripped').addEventListener('click', () => {
    state.tripped = true;
    markCustom();
    syncControlsFromState();
    recomputeAndRender();
  });

  $('rngUinf').addEventListener('input', (e) => {
    const v = roundNice(sliderToLog(e.target.value, LOG_U_MIN, LOG_U_MAX));
    state.uInf = v;
    $('inpUinf').value = v;
    $('lblUinfVal').textContent = `${v.toFixed(v >= 10 ? 1 : 2)} m/s`;
    markCustom();
    recomputeAndRender();
  });
  $('inpUinf').addEventListener('input', (e) => {
    const v = parseFloat(e.target.value);
    if (v > 0) {
      state.uInf = v;
      $('rngUinf').value = logToSlider(v, LOG_U_MIN, LOG_U_MAX);
      $('lblUinfVal').textContent = `${v.toFixed(v >= 10 ? 1 : 2)} m/s`;
      markCustom();
      recomputeAndRender();
    }
  });

  const onL = (val) => {
    const v = parseFloat(val);
    if (v >= 0.2) {
      const frac = state.probeX / state.L;
      state.L = v;
      state.probeX = Number(Math.max(0.02 * v, Math.min(v, frac * v)).toFixed(2));
      $('inpL').value = v;
      $('rngL').value = Math.max(0.5, Math.min(5.0, v));
      $('lblLVal').textContent = `${v.toFixed(2)} m`;
      markCustom();
      recomputeAndRender();
    }
  };
  $('rngL').addEventListener('input', (e) => onL(e.target.value));
  $('inpL').addEventListener('input', (e) => onL(e.target.value));

  const onTs = (val) => {
    const v = parseFloat(val);
    if (!isNaN(v)) {
      state.Ts = v;
      $('inpTs').value = v;
      $('rngTs').value = Math.max(0, Math.min(320, v));
      $('lblTsVal').textContent = `${v}°C`;
      markCustom();
      recomputeAndRender();
    }
  };
  $('rngTs').addEventListener('input', (e) => onTs(e.target.value));
  $('inpTs').addEventListener('input', (e) => onTs(e.target.value));

  const onTinf = (val) => {
    const v = parseFloat(val);
    if (!isNaN(v)) {
      state.Tinf = v;
      $('inpTinf').value = v;
      $('rngTinf').value = Math.max(0, Math.min(260, v));
      $('lblTinfVal').textContent = `${v}°C`;
      markCustom();
      recomputeAndRender();
    }
  };
  $('rngTinf').addEventListener('input', (e) => onTinf(e.target.value));
  $('inpTinf').addEventListener('input', (e) => onTinf(e.target.value));

  // Slider Prob x
  $('rngProbe').addEventListener('input', (e) => {
    const frac = Number(e.target.value) / 100;
    state.probeX = Number(Math.max(0.02 * state.L, frac * state.L).toFixed(2));
    recomputeAndRender();
  });

  // Tab 2A: Demonstrasi Kuliah
  $('demoPrev').addEventListener('click', () => {
    if (state.demoScene > 1) {
      state.demoScene--;
      lectureSim.setScene(state.demoScene);
      updateLectureUI();
    }
  });
  $('demoNext').addEventListener('click', () => {
    if (state.demoScene < 4) {
      state.demoScene++;
      lectureSim.setScene(state.demoScene);
      updateLectureUI();
    }
  });
  $('demoReset').addEventListener('click', () => lectureSim.reset());

  // Tab 2B: Makmal Prandtl
  document.querySelectorAll('.pr-quick-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.labPr = parseFloat(btn.dataset.pr);
      $('rngPrLab').value = Math.log10(state.labPr).toFixed(4);
      updatePrandtlLabUI();
    });
  });
  $('rngPrLab').addEventListener('input', (e) => {
    state.labPr = Math.pow(10, parseFloat(e.target.value));
    updatePrandtlLabUI();
  });
}

function switchTab(tabId) {
  state.activeTab = tabId;
  document.querySelectorAll('.tab-panel').forEach((panel) => {
    panel.classList.toggle('hidden', panel.id !== `tab-${tabId}`);
  });
  document.querySelectorAll('.tab-btn').forEach((btn) => {
    const active = btn.dataset.tab === tabId;
    btn.className = active
      ? 'tab-btn flex-1 min-w-[155px] py-2 px-3 rounded-lg text-xs sm:text-sm font-bold transition flex items-center justify-center gap-1.5 bg-sky-600 text-white shadow-sm'
      : 'tab-btn flex-1 min-w-[155px] py-2 px-3 rounded-lg text-xs sm:text-sm font-semibold transition flex items-center justify-center gap-1.5 text-slate-600 hover:bg-slate-100';
  });

  if (tabId === 'simulasi') {
    setTimeout(() => {
      mainSim.resize();
      charts.resize();
    }, 30);
  } else if (tabId === 'kuliah') {
    setTimeout(() => {
      lectureSim.resize();
      prandtlSim.resize();
      drawPrandtlOverlayProfile($('prandtlProfileCanvas'), state.labPr);
    }, 30);
  }
}

function recomputeAndRender() {
  currentRes = solveFlatPlate(state);
  currentComp = compareConfigurations(state);

  const fl = currentRes.fluid;
  const p = currentRes.probe;
  const L = currentRes.params.L;

  // Kemas kini lencana T_f, Pr & ringkasan sifat dinamik apabila T_s atau T_inf berubah
  $('badgeFluidPr').textContent = `Pr = ${fl.Pr < 0.1 ? fl.Pr.toFixed(4) : fl.Pr.toFixed(2)}`;
  $('badgeFluidTfilm').textContent = `${fl.T_film.toFixed(1)}°C${fl.outOfRange ? ' (kapit)' : ''}`;
  $('fluidPropsMini').innerHTML = `
    <div>&rho;: <b>${fl.rho.toFixed(fl.rho < 10 ? 3 : 1)}</b> kg/m³</div>
    <div>&nu;: <b>${fl.nu.toExponential(2)}</b> m²/s</div>
    <div>&mu;: <b>${fl.mu.toExponential(2)}</b> Pa·s</div>
    <div>k: <b>${fl.k.toFixed(fl.k < 1 ? 4 : 2)}</b> W/m·K</div>
    <div>C<sub>p</sub>: <b>${Math.round(fl.cp)}</b> J/kg·K</div>
    <div>&alpha;: <b>${fl.alpha.toExponential(2)}</b> m²/s</div>
  `;

  // Prob slider & header
  $('rngProbe').value = Math.round((p.x / L) * 100);
  $('probeXVal').textContent = `${p.x.toFixed(2)} m (${Math.round((p.x / L) * 100)}%)`;
  $('qzXTarget').textContent = p.x.toFixed(2);
  $('corrPill').textContent = p.corrShort;

  // Lencana rejim prob
  const rBadge = $('probeRegimeBadge');
  rBadge.textContent = p.regimeLabel.toUpperCase();
  if (p.regime === 'laminar') {
    rBadge.className = 'text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-sky-100 text-sky-800 border border-sky-200';
    $('profileSubLbl').textContent = 'Laminar (Blasius)';
    $('profileSubLbl').className = 'text-[10px] font-bold text-sky-700';
  } else if (p.regime === 'transition') {
    rBadge.className = 'text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-900 border border-amber-300';
    $('profileSubLbl').textContent = `Peralihan (α=${p.alpha.toFixed(2)})`;
    $('profileSubLbl').className = 'text-[10px] font-bold text-amber-700';
  } else {
    rBadge.className = 'text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-violet-100 text-violet-900 border border-violet-300';
    $('profileSubLbl').textContent = 'Bergelora (1/7 + Sublapisan)';
    $('profileSubLbl').className = 'text-[10px] font-bold text-violet-700';
  }

  // Bacaan Prob Maya & Bar Tajuk Graf 1 (disembunyikan dalam Quiz Mode)
  $('g1ProbX').textContent = `${p.x.toFixed(2)}m`;
  if (state.quizMode) {
    $('prRe').textContent = '???';
    $('prDelta').textContent = '???';
    $('prDeltaT').textContent = '???';
    $('prTau').textContent = '???';
    $('prCf').textContent = '???';
    $('prH').textContent = '???';
    $('g1CfVal').textContent = '???';
    $('g1HVal').textContent = '???';
    $('colburnReadout').textContent = 'Disembunyikan (Mod Uji)';
    $('valSlopeDimless').textContent = '???';
    $('valSlopePhys').textContent = '???';
  } else {
    $('prRe').innerHTML = fmtSciHtml(p.Re_x);
    $('prDelta').textContent = `${p.deltaMm.toFixed(1)}mm`;
    $('prDeltaT').textContent = `${p.deltaTMm.toFixed(1)}mm`;
    $('prTau').textContent = formatShear(p.tauW).text;
    $('prCf').textContent = p.cf.toFixed(4);
    $('prH').textContent = p.h_x >= 1000 ? `${p.h_x.toFixed(0)}` : `${p.h_x.toFixed(1)}`;
    $('g1CfVal').textContent = p.cf.toFixed(5);
    $('g1HVal').textContent = `${p.h_x >= 1000 ? p.h_x.toFixed(0) : p.h_x.toFixed(1)} W/m²·K`;

    if (currentRes.fluid.Pr < 0.6) {
      $('colburnReadout').innerHTML = `<span class="text-amber-700">Tak Sah (Pr≪1)</span> • C<sub>f</sub>/2=${p.cfHalf.toFixed(4)} vs j<sub>H</sub>=${p.j_H.toFixed(4)}`;
    } else {
      $('colburnReadout').innerHTML = `C<sub>f</sub>/2 = ${p.cfHalf.toFixed(5)} &approx; j<sub>H</sub> = ${p.j_H.toFixed(5)} <span class="text-emerald-700">(Beza ${p.colburnDiffPct.toFixed(1)}%)</span>`;
    }

    $('valSlopeDimless').textContent = p.slopeDimless.toFixed(2);
    $('valSlopePhys').innerHTML = `${fmtSciHtml(p.dudyWall)} s<sup>-1</sup>`;
  }

  // Kad Metrik Gelap (Unit Auto-Skala)
  const dragFmt = formatDrag(currentRes.dragPerWidth);
  const heatFmt = formatHeatRate(currentRes.Q_perWidth);
  $('kpiDrag').textContent = dragFmt.value;
  $('kpiDragUnit').textContent = dragFmt.unit;
  $('kpiHeat').textContent = heatFmt.value;
  $('kpiHeatUnit').textContent = heatFmt.unit;
  $('kpiCfAvg').textContent = currentRes.Cf_avg.toFixed(4);
  $('kpiHAvg').textContent = currentRes.h_avg >= 1000 ? currentRes.h_avg.toFixed(0) : currentRes.h_avg.toFixed(1);
  $('kpiXc1').textContent = currentRes.params.tripped ? '0 (Trip)' : (currentRes.x_c1 > 10 ? '>10m' : `${currentRes.x_c1.toFixed(2)}m`);
  $('kpiXc2').textContent = currentRes.params.tripped ? '0 (Trip)' : (currentRes.x_c2 > 10 ? '>10m' : `${currentRes.x_c2.toFixed(2)}m`);

  // Diagnosis & Amaran
  $('diagBadge').textContent = currentRes.diagnosis.headline;
  $('diagSummary').textContent = currentRes.diagnosis.summary;
  $('diagTip').textContent = currentRes.diagnosis.tip;

  const wWrap = $('warningsList');
  if (currentRes.warnings.length === 0) {
    wWrap.innerHTML = `<div class="text-[11px] bg-emerald-50 text-emerald-800 border border-emerald-200 rounded-lg px-2.5 py-1.5 font-semibold">✓ Semua andaian lapisan sempadan &amp; had korelasi sah.</div>`;
  } else {
    wWrap.innerHTML = currentRes.warnings
      .map((w) => {
        const cls =
          w.level === 'danger'
            ? 'bg-red-50 text-red-900 border-red-300'
            : w.level === 'warn'
              ? 'bg-amber-50 text-amber-900 border-amber-300'
              : 'bg-sky-50 text-sky-900 border-sky-200';
        const icon = w.level === 'danger' ? '🚨' : w.level === 'warn' ? '⚠️' : 'ℹ️';
        return `<div class="text-[11px] border rounded-lg px-2.5 py-1.5 leading-snug ${cls}"><b>${icon} ${w.title}:</b> ${w.message}</div>`;
      })
      .join('');
  }

  // Kanvas, Graf, Tab 3 & Tab 4
  mainSim.setData(currentRes);
  mainSim.draw();
  charts.update(currentRes, {
    quizMode: state.quizMode,
    showTangent: state.showTangent,
    showThermalProfile: state.showThermalLayer,
  });
  renderStepByStepTab();
  renderComparisonTab();
}

function updateQuizUI() {
  const on = state.quizMode;
  $('btnQuizMode').className = on
    ? 'text-xs font-bold bg-amber-500 hover:bg-amber-600 text-white px-3 py-1.5 rounded-lg shadow-sm transition flex items-center gap-1.5'
    : 'text-xs font-semibold bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-300 px-3 py-1.5 rounded-lg transition flex items-center gap-1.5';
  $('btnQuizMode').innerHTML = on ? '<span>🔒</span> Keluar Mod Uji' : '<span>👁</span> Mod Uji Pemahaman';

  $('quizPanel').classList.toggle('hidden', !on);
  $('darkMetricsBody').classList.toggle('quiz-blur', on);
  $('darkQuizLockBadge').classList.toggle('hidden', !on);
  $('quizFeedback').textContent = '';

  mainSim.setOptions({ quizMode: on });
  recomputeAndRender();
}

function checkQuizAnswers() {
  if (!currentRes) return;
  const p = currentRes.probe;
  const checks = [
    { id: 'qzRe', actual: p.Re_x, label: 'Re_x' },
    { id: 'qzDelta', actual: p.deltaMm, label: 'δ(x)' },
    { id: 'qzTau', actual: p.tauW, label: 'τ_w' },
    { id: 'qzH', actual: p.h_x, label: 'h_x' },
  ];

  let filled = 0, passed = 0;
  const out = [];
  checks.forEach((c) => {
    const raw = $(c.id).value.trim();
    if (raw === '') return;
    filled++;
    const uVal = parseFloat(raw);
    const tol = Math.max(Math.abs(c.actual) * 0.05, 0.02);
    if (Math.abs(uVal - c.actual) <= tol) {
      passed++;
      out.push(`✓ ${c.label}`);
    } else {
      out.push(`✕ ${c.label}`);
    }
  });

  const fb = $('quizFeedback');
  if (filled === 0) {
    fb.className = 'text-xs font-semibold text-amber-800';
    fb.textContent = 'Masukkan sekurang-kurangnya satu jawapan untuk disemak.';
  } else if (passed === filled) {
    fb.className = 'text-xs font-bold text-emerald-700';
    fb.textContent = `Cemerlang! Semua tepat (${out.join(', ')}) dalam ±5%.`;
  } else {
    fb.className = 'text-xs font-bold text-red-700';
    fb.textContent = `Semakan: ${out.join(' | ')} — Semak semula rejim & unit SI (m/mm).`;
  }
}

// =========================================================================
// TAB 2: DEMONSTRASI KULIAH 4 BABAK & MAKMAL PRANDTL
// =========================================================================
function updateLectureUI() {
  const sc = state.demoScene;
  const info = LECTURE_SCENES[sc];
  $('demoTag').textContent = info.tag;
  $('demoTitle').textContent = info.title;
  $('demoDesc').textContent = info.desc;
  $('demoFormula').textContent = info.formula;
  $('demoPrompt').textContent = info.prompt;

  $('demoPrev').disabled = sc === 1;
  $('demoNext').disabled = sc === 4;

  document.querySelectorAll('.scene-btn').forEach((btn) => {
    const bSc = Number(btn.dataset.scene);
    const badge = btn.querySelector('span');
    if (bSc === sc) {
      btn.className = 'scene-btn flex items-center gap-2 px-3 py-2 rounded-xl border text-left transition bg-sky-50 border-sky-400 text-sky-900 shadow-sm';
      badge.className = 'w-5 h-5 rounded-full bg-sky-600 text-white text-[11px] font-bold flex items-center justify-center shrink-0';
    } else {
      btn.className = 'scene-btn flex items-center gap-2 px-3 py-2 rounded-xl border text-left transition bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100';
      badge.className = 'w-5 h-5 rounded-full bg-slate-300 text-slate-700 text-[11px] font-bold flex items-center justify-center shrink-0';
    }
  });
}

function updatePrandtlLabUI() {
  const pr = state.labPr;
  prandtlSim.setPr(pr);
  drawPrandtlOverlayProfile($('prandtlProfileCanvas'), pr);

  const ratio = thermalToVelRatio(pr, 0);
  const prStr = pr < 0.1 ? pr.toFixed(3) : (pr < 10 ? pr.toFixed(2) : pr.toFixed(1));
  $('lblPrLabVal').textContent = `Pr = ${prStr}`;
  $('prLabRatio').textContent = `${ratio.toFixed(2)}×`;

  document.querySelectorAll('.pr-quick-btn').forEach((b) => {
    const bPr = parseFloat(b.dataset.pr);
    const active = Math.abs(bPr - pr) / bPr < 0.08;
    b.className = active
      ? 'pr-quick-btn px-2.5 py-1.5 rounded-lg text-[11px] font-bold border transition bg-orange-600 text-white border-orange-600 shadow-sm'
      : 'pr-quick-btn px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border transition bg-slate-50 text-slate-700 border-slate-200 hover:bg-orange-50';
  });

  const valNote = $('prLabValidityNote');
  if (pr < 0.6) {
    $('prLabFormula').innerHTML = '&delta;<sub>t</sub>/&delta; &approx; Pr<sup>&minus;1/2</sup> (Skala Logam Cecair)';
    valNote.classList.remove('hidden');
    valNote.innerHTML = '<b>⚠️ Nota Had Sah Buku Teks:</b> Formula piawai Pr<sup>&minus;1/3</sup> hanya sah untuk Pr &ge; 0.6! Bagi logam cecair (Pr &ll; 1), konduksi dominan menjadikan &delta;<sub>t</sub>/&delta; &prop; Pr<sup>&minus;1/2</sup>.';
  } else {
    $('prLabFormula').innerHTML = '&delta;<sub>t</sub>/&delta; &approx; Pr<sup>&minus;1/3</sup> (Pohlhausen)';
    valNote.classList.add('hidden');
  }

  if (pr < 0.2) {
    $('prLabTitle').textContent = 'Logam Cecair (Pr ≪ 1 • α ≫ ν)';
    $('prLabDesc').textContent = 'Haba meresap jauh lebih pantas daripada momentum. Profil suhu θ(y) menjangkau jauh ke atas melepasi lapisan halaju δ.';
  } else if (pr <= 2.0) {
    $('prLabTitle').textContent = 'Udara & Gas (Pr ≈ 1 • ν ≈ α)';
    $('prLabDesc').textContent = 'Resapan momentum dan terma hampir seimbang, menjadikan profil halaju u/U∞ dan profil suhu θ(y) hampir bertindih!';
  } else if (pr <= 15.0) {
    $('prLabTitle').textContent = 'Air & Cecair Sederhana (Pr > 1 • ν > α)';
    $('prLabDesc').textContent = 'Lapisan terma δₜ lebih nipis di dalam lapisan halaju δ, menghasilkan kecerunan suhu yang lebih curam berhampiran dinding.';
  } else {
    $('prLabTitle').textContent = 'Minyak & Bendalir Likat (Pr ≫ 1 • ν ≫ α)';
    $('prLabDesc').textContent = 'Haba terperangkap dalam lapisan δₜ yang sangat nipis rapat ke dinding panas manakala perlambatan kelikatan menjangkau jauh ke atas.';
  }
}

// =========================================================================
// TAB 3: PENGIRAAN LANGKAH DEMI LANGKAH & SEMAKAN ANALOGI COLBURN
// =========================================================================
function renderStepByStepTab() {
  const res = currentRes;
  const wrap = $('stepByStepContainer');
  if (!res || !wrap) return;

  const { fluid, params, probe } = res;
  const sanityHtml = res.sanityChecks
    .map((sc) => {
      const cls =
        sc.status === 'pass'
          ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
          : sc.status === 'fail'
            ? 'bg-red-50 border-red-300 text-red-900'
            : 'bg-amber-50 border-amber-300 text-amber-900';
      const icon = sc.status === 'pass' ? '✓' : sc.status === 'fail' ? '✕' : '⚠️';
      return `
        <div class="p-3 rounded-xl border ${cls}">
          <div class="flex items-center justify-between text-xs font-bold">
            <span>${icon} ${sc.label}</span>
            <span class="font-mono">${sc.value}</span>
          </div>
          <div class="text-[11px] mt-1 opacity-90">${sc.detail}</div>
        </div>`;
    })
    .join('');

  wrap.innerHTML = `
    <div class="p-4 rounded-xl bg-slate-50 border border-slate-200">
      <div class="flex flex-wrap items-center justify-between gap-2 mb-2">
        <h3 class="text-xs font-extrabold text-sky-800 uppercase tracking-wider">Langkah 0 &amp; 1: Andaian Prandtl &amp; Sifat pada Suhu Filem (T<sub>f</sub>)</h3>
        <span class="text-[10.5px] font-bold px-2 py-0.5 rounded bg-slate-200 text-slate-700">${fluid.tableRef}</span>
      </div>
      <p class="text-xs text-slate-600 mb-2">
        Sifat dinilai secara dinamik pada <b>Suhu Filem</b>: T<sub>f</sub> = (T<sub>s</sub> + T<sub>&infin;</sub>)/2 = (${params.Ts} + ${params.Tinf})/2 = <b>${fluid.T_film.toFixed(1)} °C</b>${fluid.outOfRange ? ` <span class="text-red-700 font-bold">(dikapit pada ${fluid.clampedT} °C)</span>` : ''}.
        Andaian: aliran mantap 2D, tak boleh mampat, &nabla;p = 0, lapisan nipis (&delta; &ll; x), U<sub>&infin;</sub> = ${params.uInf} m/s.
      </p>
      <div class="grid grid-cols-2 sm:grid-cols-6 gap-2 text-xs font-mono bg-white p-2.5 rounded-lg border border-slate-200 text-center">
        <div><span class="text-slate-400 block text-[10px]">&rho; (kg/m³)</span><b>${fluid.rho.toFixed(fluid.rho < 10 ? 3 : 1)}</b></div>
        <div><span class="text-slate-400 block text-[10px]">&nu; (m²/s)</span><b>${fluid.nu.toExponential(3)}</b></div>
        <div><span class="text-slate-400 block text-[10px]">&mu; (Pa·s)</span><b>${fluid.mu.toExponential(3)}</b></div>
        <div><span class="text-slate-400 block text-[10px]">k (W/m·K)</span><b>${fluid.k.toFixed(fluid.k < 1 ? 4 : 2)}</b></div>
        <div><span class="text-slate-400 block text-[10px]">C<sub>p</sub> (J/kg·K)</span><b>${Math.round(fluid.cp)}</b></div>
        <div><span class="text-slate-400 block text-[10px]">Pr</span><b>${fluid.Pr < 0.1 ? fluid.Pr.toFixed(4) : fluid.Pr.toFixed(2)}</b></div>
      </div>
      ${fluid.outOfRange ? `<div class="mt-2 p-2.5 rounded-lg bg-red-50 border border-red-300 text-red-900 text-xs"><b>🚨 Nota Ketelusan Jadual:</b> T<sub>f</sub> = ${fluid.T_film.toFixed(1)}°C melangkaui julat jadual piawai (${fluid.validRange[0]}–${fluid.validRange[1]}°C); sifat dikapit pada sempadan <b>${fluid.clampedT}°C</b>.</div>` : ''}
    </div>

    <div class="p-4 rounded-xl bg-slate-50 border border-slate-200">
      <h3 class="text-xs font-extrabold text-sky-800 uppercase tracking-wider mb-2">Langkah 2: Nombor Reynolds Tempatan &amp; Titik Peralihan pada x = ${probe.x.toFixed(2)} m</h3>
      <div class="bg-white p-3 rounded-lg border border-slate-200 math-box text-xs space-y-1.5">
        <div>Re<sub>x</sub> = (U<sub>&infin;</sub> · x) / &nu; = (${params.uInf})(${probe.x.toFixed(2)}) / (${fluid.nu.toExponential(3)}) = <b>${fmtSciHtml(probe.Re_x)}</b> &nbsp;&rArr;&nbsp; Rejim: <b>${probe.regimeLabel}</b></div>
        <div>Titik Peralihan: x<sub>c1</sub> = 5×10<sup>5</sup>&nu;/U<sub>&infin;</sub> = <b>${params.tripped ? '0 m (Mod Tripped)' : `${res.x_c1.toFixed(3)} m`}</b> &nbsp;|&nbsp; x<sub>c2</sub> = 1×10<sup>6</sup>&nu;/U<sub>&infin;</sub> = <b>${params.tripped ? '0 m (Mod Tripped)' : `${res.x_c2.toFixed(3)} m`}</b></div>
      </div>
    </div>

    <div class="p-4 rounded-xl bg-slate-50 border border-slate-200">
      <h3 class="text-xs font-extrabold text-sky-800 uppercase tracking-wider mb-2">Langkah 3: Ketebalan &delta;(x), &delta;<sub>t</sub>(x), Geseran C<sub>f,x</sub> &amp; Kecerunan Dinding Fizikal</h3>
      <div class="bg-white p-3 rounded-lg border border-slate-200 math-box text-xs space-y-1.5">
        <div>Lapisan Halaju: &delta;(x) = <b>${probe.deltaMm.toFixed(2)} mm</b> &nbsp;|&nbsp; Lapisan Terma: &delta;<sub>t</sub>(x) = &delta; × ${probe.dtRatio.toFixed(2)} = <b>${probe.deltaTMm.toFixed(2)} mm</b></div>
        <div>Pekali Geseran: C<sub>f,x</sub> = <b>${probe.cf.toFixed(5)}</b> &nbsp;|&nbsp; Tegasan Ricih Dinding: &tau;<sub>w</sub> = C<sub>f,x</sub>(½&rho;U<sub>&infin;</sub>²) = <b class="text-violet-700">${formatShear(probe.tauW).text}</b> <span class="text-slate-500 font-sans text-[11px]">(${probe.tauW.toExponential(3)} Pa)</span></div>
        <div>Kecerunan Halaju Fizikal Sebenar: (&part;u/&part;y)|<sub>y=0</sub> = &tau;<sub>w</sub> / &mu; = <b class="text-violet-700">${fmtSciHtml(probe.dudyWall)} s<sup>&minus;1</sup></b> <span class="text-slate-500 font-sans text-[11px]">(Bentuk tak berdimensi: &part;u*/&part;&eta;|<sub>0</sub> = ${probe.slopeDimless.toFixed(2)})</span></div>
      </div>
    </div>

    <div class="p-4 rounded-xl bg-indigo-50/60 border border-indigo-200">
      <h3 class="text-xs font-extrabold text-indigo-900 uppercase tracking-wider mb-2">Langkah 4: Pemindahan Haba Tempatan (Nu<sub>x</sub>, h<sub>x</sub>) &amp; Analogi Chilton–Colburn</h3>
      <div class="mb-2 p-2.5 rounded-lg bg-white border border-indigo-200 text-xs">
        <div><b>Korelasi Digunakan:</b> ${probe.corrFull}</div>
        <div class="text-[11px] text-indigo-900 mt-0.5"><b>Rujukan Buku Teks:</b> ${probe.textbookRef}</div>
      </div>
      <div class="bg-white p-3 rounded-lg border border-indigo-100 math-box text-xs space-y-1.5">
        <div>Nu<sub>x</sub> = <b>${probe.Nu_x.toFixed(1)}</b> &nbsp;&rArr;&nbsp; h<sub>x</sub> = (Nu<sub>x</sub> · k) / x = (${probe.Nu_x.toFixed(1)})(${fluid.k}) / ${probe.x.toFixed(2)} = <b class="text-emerald-700">${probe.h_x.toFixed(2)} W/(m²·K)</b></div>
        <div>Fluks Haba Tempatan: q&Prime;(x) = h<sub>x</sub>(T<sub>s</sub> &minus; T<sub>&infin;</sub>) = <b>${formatFlux(probe.qFlux).text}</b></div>
        <div>Semakan Analogi Colburn: C<sub>f,x</sub>/2 = <b>${probe.cfHalf.toFixed(5)}</b> &nbsp;vs.&nbsp; j<sub>H</sub> = St<sub>x</sub>Pr<sup>2/3</sup> = <b>${probe.j_H.toFixed(5)}</b> &nbsp;(Beza: <b>${probe.colburnDiffPct.toFixed(1)}%</b>${fluid.Pr < 0.6 ? ' — tidak sah bagi logam cecair!' : ' — sepadan!'})</div>
      </div>
    </div>

    <div class="p-4 rounded-xl bg-emerald-50/60 border border-emerald-200">
      <h3 class="text-xs font-extrabold text-emerald-900 uppercase tracking-wider mb-2">Langkah 5: Prestasi Purata Keseluruhan Plat (L = ${params.L.toFixed(2)} m, Per Lebar W = 1 m)</h3>
      <div class="bg-white p-3 rounded-lg border border-emerald-100 math-box text-xs space-y-1.5">
        <div>Daya Seretan Geseran: F<sub>D</sub>/W = &int;<sub>0</sub><sup>L</sup> &tau;<sub>w</sub>(x) dx = <b class="text-violet-700">${formatDrag(res.dragPerWidth).text}</b> <span class="text-slate-500 font-sans text-[11px]">(${res.dragPerWidth.toExponential(3)} N/m)</span> &nbsp;(C&#772;<sub>f</sub> = ${res.Cf_avg.toFixed(5)})</div>
        <div>Pekali Perolakan Purata: h&#772;<sub>L</sub> = (1/L)&int;<sub>0</sub><sup>L</sup> h<sub>x</sub>(x) dx = <b class="text-emerald-700">${res.h_avg.toFixed(2)} W/(m²·K)</b> &nbsp;(Nu&#772;<sub>L</sub> = ${res.Nu_avg.toFixed(1)})</div>
        <div>Jumlah Kadar Haba: Q&#775;/W = h&#772;<sub>L</sub>·L·(T<sub>s</sub> &minus; T<sub>&infin;</sub>) = <b class="text-emerald-700">${formatHeatRate(res.Q_perWidth).text}</b></div>
      </div>
    </div>

    <div>
      <h3 class="text-xs font-extrabold text-slate-700 uppercase tracking-wider mb-2">Semakan Had Sah Fizikal (4 Sanity Check Gauges)</h3>
      <div class="grid grid-cols-1 md:grid-cols-2 gap-3">${sanityHtml}</div>
    </div>
  `;
}

// =========================================================================
// TAB 4: PERBANDINGAN LICIN VS TRIPPED & WHAT-IF HALAJU
// =========================================================================
function renderComparisonTab() {
  const wrap = $('comparisonContainer');
  if (!currentRes || !currentComp || !wrap) return;

  const { smoothRes, trippedRes, dragIncreasePct, heatIncreasePct, whatIfU } = currentComp;

  wrap.innerHTML = `
    <div class="grid grid-cols-1 lg:grid-cols-2 gap-4">
      <!-- Perbandingan Licin vs Tripped -->
      <div class="bg-white border border-slate-200 rounded-xl p-5 shadow-sm space-y-3">
        <div class="border-b border-slate-200 pb-2.5">
          <h2 class="text-sm font-extrabold text-slate-900">1. Kesan Wayar Pengganggu: Licin vs. Tripped (Bergelora dari x=0)</h2>
          <p class="text-xs text-slate-600 mt-0.5">Menjawab persoalan klasik kejuruteraan: <i>"Berapa harga daya seretan yang perlu dibayar untuk menaikkan pemindahan haba?"</i></p>
        </div>
        <div class="overflow-x-auto rounded-lg border border-slate-200">
          <table class="w-full text-left text-xs border-collapse">
            <thead class="bg-slate-100 text-[10px] uppercase text-slate-600">
              <tr><th class="p-2 border-b">Metrik Plat (L=${currentRes.params.L}m)</th><th class="p-2 border-b text-sky-800">Licin</th><th class="p-2 border-b text-violet-800">Tripped (x=0)</th><th class="p-2 border-b">Perubahan</th></tr>
            </thead>
            <tbody class="divide-y divide-slate-200 bg-white font-mono">
              <tr><td class="p-2 font-sans font-semibold">&delta;(L) Hujung Plat</td><td class="p-2">${smoothRes.endStation.deltaMm.toFixed(1)} mm</td><td class="p-2">${trippedRes.endStation.deltaMm.toFixed(1)} mm</td><td class="p-2 text-slate-600">${(trippedRes.endStation.deltaMm - smoothRes.endStation.deltaMm).toFixed(1)} mm</td></tr>
              <tr><td class="p-2 font-sans font-semibold">Daya Seretan F<sub>D</sub>/W</td><td class="p-2">${formatDrag(smoothRes.dragPerWidth).text}</td><td class="p-2">${formatDrag(trippedRes.dragPerWidth).text}</td><td class="p-2 font-bold text-violet-700">${dragIncreasePct >= 0 ? '+' : ''}${dragIncreasePct.toFixed(1)}%</td></tr>
              <tr><td class="p-2 font-sans font-semibold">Pekali Purata h&#772;<sub>L</sub></td><td class="p-2">${smoothRes.h_avg.toFixed(1)}</td><td class="p-2">${trippedRes.h_avg.toFixed(1)}</td><td class="p-2 font-bold text-emerald-700">${heatIncreasePct >= 0 ? '+' : ''}${heatIncreasePct.toFixed(1)}%</td></tr>
              <tr><td class="p-2 font-sans font-semibold">Kadar Haba Q&#775;/W</td><td class="p-2">${formatHeatRate(smoothRes.Q_perWidth).text}</td><td class="p-2">${formatHeatRate(trippedRes.Q_perWidth).text}</td><td class="p-2 font-bold text-emerald-700">${heatIncreasePct >= 0 ? '+' : ''}${heatIncreasePct.toFixed(1)}%</td></tr>
            </tbody>
          </table>
        </div>
        <p class="text-[11px] text-slate-600 bg-slate-50 p-2.5 rounded-lg border border-slate-200">
          💡 <b>Trade-Off Reka Bentuk:</b> Dalam aerodinamik (sayap pesawat), jurutera memanjangkan zon <b>Laminar</b> untuk meminimumkan F<sub>D</sub>. Dalam penyejuk sirip haba (heat sink), pengganggu aliran (<i>turbulators</i>) dipasang sengaja untuk melonjakkan h&#772;<sub>L</sub>!
        </p>
      </div>

      <!-- What-If Halaju -->
      <div class="bg-white border border-slate-200 rounded-xl p-5 shadow-sm space-y-3">
        <div class="border-b border-slate-200 pb-2.5">
          <h2 class="text-sm font-extrabold text-slate-900">2. Analisis What-If Halaju Aliran Bebas U<sub>&infin;</sub> (0.5×, 1×, 2×)</h2>
          <p class="text-xs text-slate-600 mt-0.5">Lihat bagaimana menggandakan U<sub>&infin;</sub> menarik titik peralihan x<sub>c1</sub> ke hadapan sambil menipiskan &delta;(L).</p>
        </div>
        <div class="overflow-x-auto rounded-lg border border-slate-200">
          <table class="w-full text-left text-xs border-collapse">
            <thead class="bg-slate-100 text-[10px] uppercase text-slate-600">
              <tr><th class="p-2 border-b">Halaju U<sub>&infin;</sub></th><th class="p-2 border-b">x<sub>c1</sub></th><th class="p-2 border-b">&delta;(L)</th><th class="p-2 border-b">F<sub>D</sub>/W</th><th class="p-2 border-b">Q&#775;/W</th></tr>
            </thead>
            <tbody class="divide-y divide-slate-200 bg-white font-mono">
              ${whatIfU
                .map(
                  (w) => `
                  <tr class="${w.mult === 1 ? 'bg-sky-50 font-bold' : ''}">
                    <td class="p-2">${w.mult}× (${w.uInf.toFixed(2)})</td>
                    <td class="p-2">${currentRes.params.tripped ? '0 (Trip)' : (w.x_c1 > 10 ? '>10m' : `${w.x_c1.toFixed(2)}m`)}</td>
                    <td class="p-2">${w.deltaEndMm.toFixed(1)}mm</td>
                    <td class="p-2 text-violet-700">${formatDrag(w.dragPerWidth).text}</td>
                    <td class="p-2 text-emerald-700">${formatHeatRate(w.Q_kW_perWidth * 1000).text}</td>
                  </tr>`
                )
                .join('')}
            </tbody>
          </table>
        </div>
        <p class="text-[11px] text-slate-600 bg-slate-50 p-2.5 rounded-lg border border-slate-200">
          💡 <b>Kesan Kuasa Kipas/Enjin:</b> Daya seretan meningkat pantas dengan halaju (F<sub>D</sub> &prop; U<sub>&infin;</sub><sup>1.5–1.8</sup>), manakala kuasa yang diperlukan untuk mengatasi seretan berkadar dengan F<sub>D</sub>·U<sub>&infin;</sub> &prop; U<sub>&infin;</sub><sup>2.5–2.8</sup>.
        </p>
      </div>
    </div>
  `;
}

document.addEventListener('DOMContentLoaded', init);
