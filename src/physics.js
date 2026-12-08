// src/physics.js
// Enjin Fizik Lapisan Sempadan Plat Rata v2.2 (Aliran Luaran: Mekanik Bendalir + Pemindahan Haba)
// Sifat Termofizikal Dinamik dinilai pada Suhu Filem T_f = (T_s + T_inf)/2
// Rujukan Piawai: Çengel & Ghajar (Bab 7 & Lampiran A) & Incropera et al. (Bab 7 & Table A.4–A.7)

export const RE_C1 = 5.0e5;  // Mula Zon Peralihan
export const RE_C2 = 1.0e6;  // Mula Zon Bergelora Penuh
export const ETA_VISCOUS = 0.05;
export const U_AT_VISCOUS = Math.pow(ETA_VISCOUS, 1 / 7); // ~0.6518

// Format jadual: [T(°C), rho(kg/m3), cp(J/kg.K), k(W/m.K), mu(Pa.s)]
const AIR_TABLE = [
  [0,   1.292,  1006, 0.02364, 1.729e-5],
  [20,  1.204,  1007, 0.02514, 1.825e-5],
  [40,  1.127,  1007, 0.02662, 1.918e-5],
  [60,  1.059,  1007, 0.02808, 2.008e-5],
  [80,  0.9994, 1008, 0.02953, 2.096e-5],
  [100, 0.9458, 1009, 0.03095, 2.181e-5],
  [120, 0.8977, 1011, 0.03235, 2.264e-5],
  [160, 0.8150, 1017, 0.03511, 2.420e-5],
  [200, 0.7459, 1023, 0.03779, 2.577e-5],
  [250, 0.6746, 1033, 0.04104, 2.760e-5],
  [300, 0.6158, 1044, 0.04418, 2.934e-5],
];

const WATER_TABLE = [
  [0,   999.8, 4217, 0.561, 1.792e-3],
  [10,  999.7, 4194, 0.580, 1.307e-3],
  [20,  998.0, 4182, 0.598, 1.002e-3],
  [30,  996.0, 4178, 0.615, 0.798e-3],
  [40,  992.1, 4179, 0.631, 0.653e-3],
  [50,  988.1, 4181, 0.644, 0.547e-3],
  [60,  983.3, 4185, 0.654, 0.467e-3],
  [70,  977.5, 4190, 0.663, 0.404e-3],
  [80,  971.8, 4197, 0.670, 0.355e-3],
  [90,  965.3, 4206, 0.675, 0.315e-3],
  [100, 957.9, 4217, 0.679, 0.282e-3],
];

const OIL_TABLE = [
  [0,   899.0, 1797, 0.147, 3.850],
  [20,  888.1, 1881, 0.145, 0.8374],
  [40,  876.0, 1964, 0.144, 0.2177],
  [60,  863.9, 2048, 0.140, 0.07399],
  [80,  852.0, 2132, 0.138, 0.03232],
  [100, 840.0, 2220, 0.137, 0.01718],
  [120, 828.9, 2307, 0.135, 0.01029],
  [140, 816.8, 2395, 0.133, 0.00656],
  [160, 805.9, 2483, 0.132, 0.00449],
];

// Natrium Cecair (Liquid Sodium, Incropera Table A.7: 100°C – 500°C)
const SODIUM_TABLE = [
  [100, 927.0, 1384, 86.0, 6.86e-4],
  [200, 903.0, 1340, 81.5, 4.52e-4],
  [300, 879.0, 1306, 75.7, 3.45e-4],
  [400, 855.0, 1281, 70.6, 2.78e-4],
  [500, 831.0, 1264, 66.2, 2.35e-4],
];

export const FLUID_META = {
  air: {
    id: 'air',
    name: 'Udara (Air, 1 atm)',
    short: 'Udara',
    icon: '💨',
    table: AIR_TABLE,
    logVisc: false,
    tableRef: 'Çengel Jadual A-15 (Udara, 1 atm)',
    boilingPoint: 300,
    freezingPoint: -100,
    color: '#0284c7',
  },
  water: {
    id: 'water',
    name: 'Air (Water)',
    short: 'Air',
    icon: '💧',
    table: WATER_TABLE,
    logVisc: true,
    tableRef: 'Çengel Jadual A-9 (Air Cecair)',
    boilingPoint: 100,
    freezingPoint: 0,
    color: '#2563eb',
  },
  oil: {
    id: 'oil',
    name: 'Minyak Enjin (Engine Oil)',
    short: 'Minyak Enjin',
    icon: '🛢️',
    table: OIL_TABLE,
    logVisc: true,
    tableRef: 'Çengel Jadual A-13 (Minyak Enjin)',
    boilingPoint: 160,
    freezingPoint: 0,
    color: '#d97706',
  },
  liquid_metal: {
    id: 'liquid_metal',
    name: 'Natrium Cecair (Sodium)',
    short: 'Logam Cecair',
    icon: '🔥',
    table: SODIUM_TABLE,
    logVisc: true,
    tableRef: 'Incropera Table A.7 (Natrium Cecair)',
    boilingPoint: 500,
    freezingPoint: 98,
    color: '#ea580c',
  },
};

function interpolateFluidTable(meta, T) {
  const table = meta.table;
  const minT = table[0][0];
  const maxT = table[table.length - 1][0];
  const clampedT = Math.max(minT, Math.min(maxT, T));

  let i = 0;
  while (i < table.length - 2 && clampedT > table[i + 1][0]) {
    i++;
  }
  const r0 = table[i];
  const r1 = table[i + 1];
  const frac = (clampedT - r0[0]) / (r1[0] - r0[0]);

  const lin = (idx) => r0[idx] + frac * (r1[idx] - r0[idx]);
  const logLin = (idx) => Math.exp(Math.log(r0[idx]) + frac * (Math.log(r1[idx]) - Math.log(r0[idx])));

  const rho = lin(1);
  const cp = lin(2);
  const k = lin(3);
  const mu = meta.logVisc ? logLin(4) : lin(4);
  const nu = mu / rho;
  const alpha = k / (rho * cp);
  const Pr = (mu * cp) / k;

  return {
    id: meta.id,
    name: meta.name,
    short: meta.short,
    icon: meta.icon,
    tableRef: meta.tableRef,
    color: meta.color,
    rho,
    cp,
    k,
    mu,
    nu,
    alpha,
    Pr,
    T_film: T,
    clampedT,
    outOfRange: T < minT || T > maxT,
    validRange: [minT, maxT],
  };
}

export function getFluidAtFilmTemp(fluidId, Ts, Tinf) {
  const meta = FLUID_META[fluidId] || FLUID_META.air;
  const T_film = 0.5 * (Number(Ts) + Number(Tinf));
  return interpolateFluidTable(meta, T_film);
}

export const PRESETS = {
  wind_tunnel_air: {
    id: 'wind_tunnel_air',
    icon: '💨',
    shortName: 'Terowong Angin',
    name: 'Terowong Angin Udara (3 Rejim Penuh)',
    shortDesc: 'Menunjukkan ketiga-tiga zon (Laminar → Peralihan → Bergelora) dengan lonjakan serentak C_f & h_x.',
    fluid: 'air',
    uInf: 14.0,
    L: 2.0,
    Ts: 80,
    Tinf: 20,
    probeX: 0.90,
    tripped: false,
  },
  ship_hull_water: {
    id: 'ship_hull_water',
    icon: '🚢',
    shortName: 'Plat Air / Kapal',
    name: 'Plat Air Kelajuan Sederhana (Bergelora Dominan)',
    shortDesc: 'Kelikatan air rendah menyebabkan x_c1 amat pendek — aliran cepat menjadi bergelora dengan h_x tinggi.',
    fluid: 'water',
    uInf: 1.5,
    L: 2.0,
    Ts: 65,
    Tinf: 20,
    probeX: 1.00,
    tripped: false,
  },
  oil_plate: {
    id: 'oil_plate',
    icon: '🛢️',
    shortName: 'Plat Minyak (Laminar)',
    name: 'Plat Penyejuk Minyak Enjin (Laminar Tulen, δ_t ≪ δ)',
    shortDesc: 'Pr tinggi menyebabkan lapisan terma sangat nipis di dalam lapisan halaju laminar.',
    fluid: 'oil',
    uInf: 6.0,
    L: 2.0,
    Ts: 100,
    Tinf: 40,
    probeX: 1.10,
    tripped: false,
  },
  tripped_wing: {
    id: 'tripped_wing',
    icon: '⚡',
    shortName: 'Sayap Tripped (x=0)',
    name: 'Plat dengan Wayar Pengganggu (Bergelora dari x=0)',
    shortDesc: 'Aliran dipaksa bergelora sejak pinggir hadapan — bandingkan peningkatan seretan vs pemindahan haba.',
    fluid: 'air',
    uInf: 14.0,
    L: 2.0,
    Ts: 80,
    Tinf: 20,
    probeX: 0.90,
    tripped: true,
  },
  liquid_metal_cool: {
    id: 'liquid_metal_cool',
    icon: '🔥',
    shortName: 'Logam Cecair (Pr≪1)',
    name: 'Penyejukan Logam Cecair Natrium (δ_t ≫ δ)',
    shortDesc: 'Pr ≪ 1 — resapan haba jauh lebih pantas daripada momentum; korelasi khas logam cecair aktif.',
    fluid: 'liquid_metal',
    uInf: 0.45,
    L: 1.5,
    Ts: 280,
    Tinf: 200,
    probeX: 0.70,
    tripped: false,
  },
};

// Pengadun licin kosinus bagi α ∈ [0, 1]
export function smoothBlend(s) {
  const c = Math.max(0, Math.min(1, s));
  return 0.5 * (1 - Math.cos(Math.PI * c));
}

// Profil halaju tak berdimensi Laminar (kubik Blasius): u/U_inf = 1.5η - 0.5η³
export function uStarLaminar(eta) {
  if (eta <= 0) return 0;
  if (eta >= 1) return 1;
  return 1.5 * eta - 0.5 * eta * eta * eta;
}

// Profil halaju tak berdimensi Bergelora: Hukum Kuasa 1/7 + Sublapisan Likat linear (η < 0.05)
export function uStarTurbulent(eta) {
  if (eta <= 0) return 0;
  if (eta >= 1) return 1;
  if (eta < ETA_VISCOUS) {
    return (U_AT_VISCOUS / ETA_VISCOUS) * eta;
  }
  return Math.pow(eta, 1 / 7);
}

export function uStarBlended(eta, alpha) {
  if (alpha <= 0) return uStarLaminar(eta);
  if (alpha >= 1) return uStarTurbulent(eta);
  return (1 - alpha) * uStarLaminar(eta) + alpha * uStarTurbulent(eta);
}

export function thetaStarAt(etaT, alpha) {
  if (etaT <= 0) return 0;
  if (etaT >= 1) return 1;
  return uStarBlended(etaT, alpha);
}

export function wallSlopeDimensionless(alpha) {
  const slopeLam = 1.5;
  const slopeTurb = U_AT_VISCOUS / ETA_VISCOUS; // ~13.037
  return (1 - alpha) * slopeLam + alpha * slopeTurb;
}

export function thermalToVelRatio(Pr, alpha = 0) {
  let lamRatio;
  if (Pr >= 0.6) {
    lamRatio = Math.pow(Pr, -1 / 3);
  } else if (Pr <= 0.05) {
    lamRatio = 0.95 * Math.pow(Pr, -0.5);
  } else {
    const f = smoothBlend((Math.log10(Pr) - Math.log10(0.05)) / (Math.log10(0.6) - Math.log10(0.05)));
    lamRatio = (1 - f) * (0.95 * Math.pow(Pr, -0.5)) + f * Math.pow(Pr, -1 / 3);
  }
  const turbRatio = Pr >= 0.6 ? 1.0 : Math.max(1.0, 0.55 * Math.pow(Pr, -0.45));
  return (1 - alpha) * lamRatio + alpha * turbRatio;
}

/**
 * Pengiraan sifat tempatan tepat pada kedudukan x (m) menggunakan sifat bendalir pada Suhu Filem T_f
 */
export function calcLocalStation(x, params, fluidObj = null) {
  const Ts = Number(params.Ts);
  const Tinf = Number(params.Tinf);
  const fluid = fluidObj || getFluidAtFilmTemp(params.fluid, Ts, Tinf);
  const U = Math.max(0.05, Number(params.uInf) || 10);
  const tripped = Boolean(params.tripped);

  const xSafe = Math.max(1e-4, x);
  const Re_x = (U * xSafe) / fluid.nu;
  const Pe_x = Re_x * fluid.Pr;

  let regime = 'laminar';
  let regimeLabel = 'Laminar';
  let alpha = 0;

  if (tripped) {
    regime = 'turbulent';
    regimeLabel = 'Bergelora (Tripped)';
    alpha = 1;
  } else if (Re_x < RE_C1) {
    regime = 'laminar';
    regimeLabel = 'Laminar';
    alpha = 0;
  } else if (Re_x <= RE_C2) {
    regime = 'transition';
    regimeLabel = 'Peralihan';
    alpha = smoothBlend((Re_x - RE_C1) / (RE_C2 - RE_C1));
  } else {
    regime = 'turbulent';
    regimeLabel = 'Bergelora';
    alpha = 1;
  }

  const deltaLam = (5.0 * xSafe) / Math.sqrt(Re_x);
  const deltaTurb = (0.37 * xSafe) / Math.pow(Re_x, 0.2);
  const deltaM = (1 - alpha) * deltaLam + alpha * deltaTurb;

  const dtRatio = thermalToVelRatio(fluid.Pr, alpha);
  const deltaTM = deltaM * dtRatio;

  const cfLam = 0.664 / Math.sqrt(Re_x);
  const cfTurb = 0.0592 / Math.pow(Re_x, 0.2);
  const cf = (1 - alpha) * cfLam + alpha * cfTurb;

  const qDyn = 0.5 * fluid.rho * U * U;
  const tauW = cf * qDyn;
  const dudyWall = tauW / fluid.mu;
  const slopeDimless = wallSlopeDimensionless(alpha);

  let nuLam, nuLamName, nuLamRef;
  if (fluid.Pr < 0.05) {
    nuLam = 0.565 * Math.sqrt(Pe_x);
    nuLamName = 'Korelasi Logam Cecair (Nu_x = 0.565 Pe_x^1/2)';
    nuLamRef = 'Çengel Bab 7, Pers. (7-28); Incropera Pers. (7.32)';
  } else if (fluid.Pr < 0.6) {
    nuLam = (0.3387 * Math.sqrt(Re_x) * Math.pow(fluid.Pr, 1 / 3)) /
      Math.pow(1 + Math.pow(0.0468 / fluid.Pr, 2 / 3), 0.25);
    nuLamName = 'Korelasi Churchill–Ozoe (Pr < 0.6)';
    nuLamRef = 'Çengel Bab 7, Pers. (7-29); Incropera Pers. (7.33)';
  } else {
    nuLam = 0.332 * Math.sqrt(Re_x) * Math.pow(fluid.Pr, 1 / 3);
    nuLamName = 'Blasius–Pohlhausen Laminar (Nu_x = 0.332 Re_x^1/2 Pr^1/3)';
    nuLamRef = 'Çengel Bab 7, Pers. (7-21); Incropera Pers. (7.23)';
  }

  let nuTurb, nuTurbName, nuTurbRef;
  if (fluid.Pr < 0.05) {
    nuTurb = 0.565 * Math.sqrt(Pe_x) + 0.025 * Math.pow(Pe_x, 0.8);
    nuTurbName = 'Korelasi Logam Cecair Bergelora (Berasaskan Pe_x)';
    nuTurbRef = 'Incropera Bab 7 (Logam Cecair Pr ≪ 1)';
  } else {
    nuTurb = 0.0296 * Math.pow(Re_x, 0.8) * Math.pow(fluid.Pr, 1 / 3);
    nuTurbName = 'Prandtl–Colburn Bergelora (Nu_x = 0.0296 Re_x^0.8 Pr^1/3)';
    nuTurbRef = 'Çengel Bab 7, Pers. (7-22); Incropera Pers. (7.36)';
  }

  const Nu_x = (1 - alpha) * nuLam + alpha * nuTurb;
  const h_x = (Nu_x * fluid.k) / xSafe;
  const qFlux = h_x * (Ts - Tinf);

  const St_x = Nu_x / Math.max(Pe_x, 1e-9);
  const j_H = St_x * Math.pow(fluid.Pr, 2 / 3);
  const cfHalf = cf / 2;
  const colburnDiffPct = cfHalf > 1e-12 ? (Math.abs(j_H - cfHalf) / cfHalf) * 100 : 0;

  let corrShort = '';
  let corrFull = '';
  let textbookRef = '';
  if (regime === 'laminar') {
    corrShort = fluid.Pr < 0.05 ? 'Logam Cecair (Pe_x)' : 'Blasius Laminar';
    corrFull = nuLamName;
    textbookRef = nuLamRef;
  } else if (regime === 'transition') {
    corrShort = 'Adunan Peralihan (α)';
    corrFull = `Adunan Licin Kosinus (α = ${alpha.toFixed(2)}): Laminar + Bergelora`;
    textbookRef = 'Çengel Bab 7, Seksyen 7-2 (Zon Peralihan 5×10⁵–10⁶)';
  } else {
    corrShort = fluid.Pr < 0.05 ? 'Logam Cecair Bergelora' : 'Bergelora 1/7 & Colburn';
    corrFull = nuTurbName;
    textbookRef = nuTurbRef;
  }

  return {
    x: xSafe,
    Re_x,
    Pe_x,
    regime,
    regimeLabel,
    alpha,
    deltaM,
    deltaMm: deltaM * 1000,
    deltaTM,
    deltaTMm: deltaTM * 1000,
    dtRatio,
    cf,
    cfHalf,
    tauW,
    dudyWall,
    slopeDimless,
    Nu_x,
    h_x,
    qFlux,
    St_x,
    j_H,
    colburnDiffPct,
    corrShort,
    corrFull,
    textbookRef,
  };
}

/**
 * Penyelesai penuh sepanjang plat L dengan sifat bendalir dinamik pada Suhu Filem T_f = (T_s + T_inf)/2
 */
export function solveFlatPlate(params) {
  const U = Math.max(0.05, Number(params.uInf) || 10);
  const L = Math.max(0.2, Number(params.L) || 2.0);
  const Ts = Number(params.Ts);
  const Tinf = Number(params.Tinf);
  const tripped = Boolean(params.tripped);
  const probeX = Math.max(0.02 * L, Math.min(L, Number(params.probeX) || 0.5 * L));

  const fluid = getFluidAtFilmTemp(params.fluid, Ts, Tinf);
  const x_c1 = tripped ? 0 : (RE_C1 * fluid.nu) / U;
  const x_c2 = tripped ? 0 : (RE_C2 * fluid.nu) / U;
  const Re_L = (U * L) / fluid.nu;

  const N = 80;
  const xMin = Math.max(0.005, L * 0.015);
  const stations = [];
  const solveParams = { ...params, uInf: U, L, Ts, Tinf, tripped };
  for (let i = 0; i <= N; i++) {
    const x = xMin + ((L - xMin) * i) / N;
    stations.push(calcLocalStation(x, solveParams, fluid));
  }

  const s0 = stations[0];
  const headDrag = tripped ? (s0.tauW * xMin) / 0.8 : 2.0 * s0.tauW * xMin;
  const headHeat = tripped ? (s0.h_x * xMin) / 0.8 : 2.0 * s0.h_x * xMin;

  let bodyDrag = 0;
  let bodyHeatH = 0;
  for (let i = 0; i < N; i++) {
    const dx = stations[i + 1].x - stations[i].x;
    bodyDrag += 0.5 * (stations[i].tauW + stations[i + 1].tauW) * dx;
    bodyHeatH += 0.5 * (stations[i].h_x + stations[i + 1].h_x) * dx;
  }

  const dragPerWidth = headDrag + bodyDrag;
  const qDyn = 0.5 * fluid.rho * U * U;
  const Cf_avg = dragPerWidth / Math.max(qDyn * L, 1e-9);
  const h_avg = (headHeat + bodyHeatH) / L;
  const Nu_avg = (h_avg * L) / fluid.k;
  const Q_perWidth = h_avg * L * (Ts - Tinf);

  const probe = calcLocalStation(probeX, solveParams, fluid);
  const endStation = stations[stations.length - 1];

  const maxDeltaMm = endStation.deltaMm;
  const maxPlotMm = Math.max(maxDeltaMm, Math.min(endStation.deltaTMm, maxDeltaMm * 3.8));
  const scaleSteps = [15, 25, 40, 60, 90, 140, 220, 350, 550];
  let yScaleMaxMm = Math.ceil((maxPlotMm * 1.2) / 100) * 100;
  for (const st of scaleSteps) {
    if (maxPlotMm * 1.18 <= st) {
      yScaleMaxMm = st;
      break;
    }
  }

  const { warnings, diagnosis, sanityChecks } = buildDiagnostics({
    fluid, U, L, Ts, Tinf, tripped, x_c1, x_c2, Re_L, probe, endStation, dragPerWidth, Q_perWidth, h_avg, Cf_avg,
  });

  return {
    params: { fluid: fluid.id, uInf: U, L, Ts, Tinf, tripped, probeX },
    fluid,
    T_film: fluid.T_film,
    x_c1,
    x_c2,
    Re_L,
    stations,
    probe,
    endStation,
    dragPerWidth,
    Cf_avg,
    h_avg,
    Nu_avg,
    Q_perWidth,
    Q_kW_perWidth: Q_perWidth / 1000,
    yScaleMaxMm,
    warnings,
    diagnosis,
    sanityChecks,
  };
}

function buildDiagnostics(ctx) {
  const { fluid, L, Ts, Tinf, tripped, x_c1, x_c2, probe } = ctx;
  const warnings = [];

  // 1. Andaian lapisan nipis Prandtl
  const thinRatio = probe.deltaM / probe.x;
  let thinStatus = 'pass';
  if (thinRatio > 0.15) {
    thinStatus = 'warn';
    warnings.push({
      level: 'warn',
      title: `Andaian Lapisan Nipis Tercabar (δ/x = ${(thinRatio * 100).toFixed(1)}%)`,
      message: `Pada Re_x rendah (${Math.round(probe.Re_x)}), lapisan sempadan agak tebal berbanding x. Andaian Prandtl (δ ≪ x) paling tepat apabila Re_x > 10³.`,
    });
  }

  // 2. Had Fasa & Pengapitan Jadual Suhu Filem T_f
  const tMax = Math.max(Ts, Tinf);
  const tMin = Math.min(Ts, Tinf);
  let phaseStatus = 'pass';
  if (fluid.id === 'water' && (tMax >= 100 || tMin <= 0)) {
    phaseStatus = 'fail';
    warnings.push({
      level: 'danger',
      title: 'Amaran Had Fasa Air (0°C – 100°C)',
      message: `Suhu plat/bendalir (${tMin.toFixed(0)}°C–${tMax.toFixed(0)}°C) melangkaui takat beku/didih air! ${fluid.outOfRange ? `Sifat T_f dikapit pada ${fluid.clampedT}°C.` : 'Pendidihan tempatan boleh berlaku.'}`,
    });
  } else if (fluid.id === 'oil' && (tMax > 160 || fluid.outOfRange)) {
    phaseStatus = 'warn';
    warnings.push({
      level: 'warn',
      title: 'Had Suhu Minyak Enjin (0°C – 160°C)',
      message: `Suhu melebihi 160°C berisiko pengoksidaan minyak. ${fluid.outOfRange ? `Sifat T_f = ${fluid.T_film.toFixed(1)}°C dikapit pada ${fluid.clampedT}°C.` : ''}`,
    });
  } else if (fluid.id === 'liquid_metal' && tMin < 98) {
    phaseStatus = 'fail';
    warnings.push({
      level: 'danger',
      title: 'Natrium Membeku (< 98°C)',
      message: `Takat lebur natrium ialah 98°C. Naikkan suhu T_s dan T_∞ melebihi 100°C.`,
    });
  } else if (fluid.outOfRange) {
    phaseStatus = 'warn';
    warnings.push({
      level: 'warn',
      title: `Pengapitan Jadual Suhu Filem (T_f = ${fluid.T_film.toFixed(1)}°C)`,
      message: `T_f berada di luar julat jadual ${fluid.validRange[0]}–${fluid.validRange[1]}°C; sifat dikapit pada ${fluid.clampedT}°C.`,
    });
  }

  // 3. Julat Pr & Korelasi
  let prStatus = 'pass';
  if (fluid.Pr < 0.6) {
    prStatus = 'warn';
    warnings.push({
      level: 'info',
      title: `Mod Logam Cecair (Pr = ${fluid.Pr.toFixed(4)} < 0.6)`,
      message: `Formula piawai Pr^(1/3) dan Analogi Colburn TIDAK SAH bagi logam cecair! Enjin bertukar automatik kepada korelasi Pe_x (Nu_x = 0.565 Pe_x^1/2) dan skala δ_t/δ ∝ Pr^(-1/2).`,
    });
    if (probe.Pe_x < 100) {
      warnings.push({
        level: 'warn',
        title: `Nombor Peclet Rendah (Pe_x = ${probe.Pe_x.toFixed(1)} < 100)`,
        message: `Korelasi Nu_x = 0.565 Pe_x^(1/2) memerlukan Pe_x ≥ 100.`,
      });
    }
  } else if (fluid.Pr > 60 && probe.regime === 'turbulent') {
    prStatus = 'warn';
    warnings.push({
      level: 'warn',
      title: `Pr Tinggi dalam Zon Bergelora (Pr = ${fluid.Pr.toFixed(0)} > 60)`,
      message: `Korelasi Colburn bergelora (0.0296 Re^0.8 Pr^1/3) paling tepat bagi 0.6 ≤ Pr ≤ 60.`,
    });
  }

  if (Math.abs(Ts - Tinf) < 0.1) {
    warnings.push({
      level: 'info',
      title: 'Tiada Daya Pemacu Terma (T_s = T_∞)',
      message: `Fluks haba q"(x) = 0 W/m², tetapi pekali perolakan h_x tetap wujud bergantung kepada dinamik aliran.`,
    });
  }

  const posSummary = tripped
    ? `Mod Tripped memaksa aliran bergelora sejak x = 0, menghapuskan zon laminar dan menaikkan kedua-dua geseran C_f dan pemindahan haba h_x.`
    : (x_c1 > L
      ? `Keseluruhan plat (L = ${L.toFixed(2)} m) kekal dalam zon Laminar kerana x_c1 = ${x_c1.toFixed(2)} m > L. Kecerunan dinding fizikal ∂u/∂y dan h_x menurun secara lancar sebagai x^(-1/2).`
      : `Peralihan berlaku pada x_c1 = ${x_c1.toFixed(2)} m hingga x_c2 = ${x_c2.toFixed(2)} m. Pada zon ini, kedua-dua C_f,x dan h_x melonjak serentak akibat pencampuran pusaran.`);

  const thermalRel = fluid.Pr < 0.2
    ? `Pada T_f = ${fluid.T_film.toFixed(1)}°C (Pr = ${fluid.Pr.toFixed(4)} ≪ 1), lapisan terma δ_t jauh lebih tebal daripada δ (${probe.dtRatio.toFixed(1)}×).`
    : fluid.Pr > 20
      ? `Pada T_f = ${fluid.T_film.toFixed(1)}°C (Pr = ${fluid.Pr.toFixed(0)} ≫ 1), lapisan terma δ_t terperangkap nipis (${(probe.dtRatio * 100).toFixed(1)}% daripada δ).`
      : `Sifat dinilai dinamik pada T_f = ${fluid.T_film.toFixed(1)}°C (Pr = ${fluid.Pr.toFixed(2)}), menghasilkan δ_t = ${(probe.dtRatio * 100).toFixed(0)}% daripada δ.`;

  const tip = probe.regime === 'laminar' && !tripped
    ? 'Uji P&P: Naikkan halaju U_∞ perlahan-lahan atau ubah suhu T_s untuk melihat bagaimana perubahan kelikatan pada T_f menganjakkan x_c1!'
    : (fluid.Pr < 0.6
      ? 'Uji P&P: Perhatikan kotak semakan Analogi Colburn — mengapa C_f/2 ≠ St·Pr^(2/3) bagi logam cecair?'
      : 'Uji P&P: Bandingkan mod Licin vs. Tripped di Tab 4 untuk melihat harga daya seretan (F_D) bagi mendapatkan h yang lebih tinggi.');

  const diagnosis = {
    headline: `${probe.regimeLabel} @ x=${probe.x.toFixed(2)}m • T_f=${fluid.T_film.toFixed(1)}°C`,
    summary: `${posSummary} ${thermalRel}`,
    tip,
  };

  const colburnOk = fluid.Pr >= 0.6 && fluid.Pr <= 60 && probe.colburnDiffPct < 8;
  const sanityChecks = [
    {
      label: 'Andaian Lapisan Nipis Prandtl (δ/x)',
      status: thinStatus,
      value: `δ/x = ${(thinRatio * 100).toFixed(2)}%`,
      detail: thinRatio <= 0.15
        ? `Sah (δ = ${probe.deltaMm.toFixed(1)} mm ≪ x = ${(probe.x * 1000).toFixed(0)} mm)`
        : 'Re_x rendah; lapisan agak tebal',
    },
    {
      label: 'Analogi Chilton–Colburn (C_f/2 vs j_H)',
      status: fluid.Pr < 0.6 ? 'warn' : (colburnOk ? 'pass' : 'warn'),
      value: `Beza ${probe.colburnDiffPct.toFixed(1)}%`,
      detail: fluid.Pr < 0.6
        ? 'Tidak sah bagi logam cecair (Pr ≪ 1)'
        : `C_f/2 = ${probe.cfHalf.toFixed(5)} vs St·Pr^(2/3) = ${probe.j_H.toFixed(5)}`,
    },
    {
      label: 'Kesahihan Korelasi & Julat Pr',
      status: prStatus,
      value: `Pr = ${fluid.Pr < 0.1 ? fluid.Pr.toFixed(4) : fluid.Pr.toFixed(2)}`,
      detail: `${probe.corrShort} @ T_f = ${fluid.T_film.toFixed(1)}°C`,
    },
    {
      label: 'Had Fasa & Suhu Filem (T_f)',
      status: phaseStatus,
      value: phaseStatus === 'pass' ? 'Fasa Tunggal Sah' : (phaseStatus === 'fail' ? 'Melebihi Had Fasa!' : 'Sempadan Jadual'),
      detail: fluid.outOfRange
        ? `T_f = ${fluid.T_film.toFixed(1)}°C dikapit pada ${fluid.clampedT}°C`
        : `T_s = ${Ts.toFixed(0)}°C | T_∞ = ${Tinf.toFixed(0)}°C → T_f = ${fluid.T_film.toFixed(1)}°C`,
    },
  ];

  return { warnings, diagnosis, sanityChecks };
}

export function compareConfigurations(params) {
  const smoothRes = solveFlatPlate({ ...params, tripped: false });
  const trippedRes = solveFlatPlate({ ...params, tripped: true });

  const dragIncreasePct = smoothRes.dragPerWidth > 1e-9
    ? ((trippedRes.dragPerWidth - smoothRes.dragPerWidth) / smoothRes.dragPerWidth) * 100
    : 0;
  const heatIncreasePct = Math.abs(smoothRes.Q_perWidth) > 1e-9
    ? ((trippedRes.Q_perWidth - smoothRes.Q_perWidth) / Math.abs(smoothRes.Q_perWidth)) * 100
    : 0;

  const baseU = Number(params.uInf) || 10;
  const whatIfU = [0.5, 1.0, 2.0].map((mult) => {
    const r = solveFlatPlate({ ...params, uInf: baseU * mult });
    return {
      mult,
      uInf: r.params.uInf,
      Re_L: r.Re_L,
      x_c1: r.x_c1,
      deltaEndMm: r.endStation.deltaMm,
      Cf_avg: r.Cf_avg,
      dragPerWidth: r.dragPerWidth,
      h_avg: r.h_avg,
      Q_kW_perWidth: r.Q_kW_perWidth,
    };
  });

  return {
    smoothRes,
    trippedRes,
    dragIncreasePct,
    heatIncreasePct,
    whatIfU,
  };
}

/**
 * Pemformatan unit kejuruteraan auto-skala supaya nilai kecil tidak pernah dibundar menjadi "0.00"
 */
export function formatDrag(valNm) {
  const abs = Math.abs(valNm);
  if (abs === 0) return { value: '0.00', unit: 'N/m', text: '0.00 N/m' };
  if (abs < 1e-3) {
    const v = (valNm * 1e6).toFixed(1);
    return { value: v, unit: 'µN/m', text: `${v} µN/m` };
  }
  if (abs < 0.1) {
    const v = (valNm * 1000).toFixed(2);
    return { value: v, unit: 'mN/m', text: `${v} mN/m` };
  }
  const v = abs >= 100 ? valNm.toFixed(1) : valNm.toFixed(2);
  return { value: v, unit: 'N/m', text: `${v} N/m` };
}

export function formatShear(valPa) {
  const abs = Math.abs(valPa);
  if (abs === 0) return { value: '0.00', unit: 'Pa', text: '0.00 Pa' };
  if (abs < 1e-3) {
    const v = (valPa * 1000).toFixed(2);
    return { value: v, unit: 'mPa', text: `${v} mPa` };
  }
  if (abs < 0.1) {
    const v = (valPa * 1000).toFixed(1);
    return { value: v, unit: 'mPa', text: `${v} mPa` };
  }
  const v = abs >= 10 ? valPa.toFixed(2) : valPa.toFixed(3);
  return { value: v, unit: 'Pa', text: `${v} Pa` };
}

export function formatHeatRate(valWm) {
  const abs = Math.abs(valWm);
  if (abs < 100) {
    const v = valWm.toFixed(1);
    return { value: v, unit: 'W/m', text: `${v} W/m` };
  }
  const kw = valWm / 1000;
  const v = Math.abs(kw) >= 100 ? kw.toFixed(1) : kw.toFixed(2);
  return { value: v, unit: 'kW/m', text: `${v} kW/m` };
}

export function formatFlux(valWm2) {
  const abs = Math.abs(valWm2);
  if (abs < 1000) {
    const v = valWm2.toFixed(1);
    return { value: v, unit: 'W/m²', text: `${v} W/m²` };
  }
  const kw = valWm2 / 1000;
  const v = Math.abs(kw) >= 100 ? kw.toFixed(1) : kw.toFixed(2);
  return { value: v, unit: 'kW/m²', text: `${v} kW/m²` };
}
