// src/physics.js
// Enjin Fizik Lapisan Sempadan Plat Rata v2.0 (Aliran Luaran: Mekanik Bendalir + Pemindahan Haba)
// Rujukan Piawai: Çengel & Ghajar (Heat & Mass Transfer Bab 7) & Incropera et al. (Bab 7)

export const RE_C1 = 5.0e5;  // Mula Zon Peralihan
export const RE_C2 = 1.0e6;  // Mula Zon Bergelora Penuh
export const ETA_VISCOUS = 0.05;
export const U_AT_VISCOUS = Math.pow(ETA_VISCOUS, 1 / 7); // ~0.6518

// 4 Bendalir Piawai Buku Teks (Çengel Tables A-9, A-13, A-15 & Incropera Table A.4–A.7)
export const FLUIDS = {
  air: {
    id: 'air',
    name: 'Udara 20°C',
    short: 'Udara',
    icon: '💨',
    rho: 1.204,
    cp: 1007,
    k: 0.02514,
    mu: 1.825e-5,
    nu: 1.516e-5,
    alpha: 2.074e-5,
    Pr: 0.731,
    tableRef: 'Çengel Jadual A-15 (20°C, 1 atm)',
    boilingPoint: 300,
    freezingPoint: -100,
    color: '#0284c7',
  },
  water: {
    id: 'water',
    name: 'Air 20°C',
    short: 'Air',
    icon: '💧',
    rho: 998.0,
    cp: 4182,
    k: 0.598,
    mu: 1.002e-3,
    nu: 1.004e-6,
    alpha: 1.433e-7,
    Pr: 7.01,
    tableRef: 'Çengel Jadual A-9 (20°C)',
    boilingPoint: 100,
    freezingPoint: 0,
    color: '#2563eb',
  },
  oil: {
    id: 'oil',
    name: 'Minyak Enjin 60°C',
    short: 'Minyak Enjin',
    icon: '🛢️',
    rho: 863.9,
    cp: 2048,
    k: 0.140,
    mu: 0.07399,
    nu: 8.565e-5,
    alpha: 7.913e-8,
    Pr: 1082,
    tableRef: 'Çengel Jadual A-13 (60°C)',
    boilingPoint: 160,
    freezingPoint: 0,
    color: '#d97706',
  },
  liquid_metal: {
    id: 'liquid_metal',
    name: 'Natrium Cecair 200°C',
    short: 'Logam Cecair',
    icon: '🔥',
    rho: 903.0,
    cp: 1340,
    k: 81.5,
    mu: 4.52e-4,
    nu: 5.006e-7,
    alpha: 6.735e-5,
    Pr: 0.00743,
    tableRef: 'Incropera Table A.7 (Sodium, 200°C)',
    boilingPoint: 880,
    freezingPoint: 98,
    color: '#dc2626',
  },
};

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
    shortDesc: 'Pr tinggi (1082) menyebabkan lapisan terma sangat nipis di dalam lapisan halaju laminar.',
    fluid: 'oil',
    uInf: 6.0,
    L: 2.0,
    Ts: 110,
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
    shortDesc: 'Pr = 0.0074 — resapan haba jauh lebih pantas daripada momentum; korelasi khas logam cecair aktif.',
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

// Profil suhu tak berdimensi θ(η_t) = (T - T_s) / (T_inf - T_s): 0 di dinding, 1 di y = δ_t
export function thetaStarAt(etaT, alpha) {
  if (etaT <= 0) return 0;
  if (etaT >= 1) return 1;
  // Dalam laminar: bentuk kubik Blasius; dalam bergelora: profil terma juga lebih penuh (kuasa 1/7)
  return uStarBlended(etaT, alpha);
}

// Kecerunan dinding tak berdimensi tepat: d(u/U_inf)/d(y/δ) pada η = 0
export function wallSlopeDimensionless(alpha) {
  const slopeLam = 1.5;
  const slopeTurb = U_AT_VISCOUS / ETA_VISCOUS; // ~13.037
  return (1 - alpha) * slopeLam + alpha * slopeTurb;
}

/**
 * Nisbah ketebalan lapisan terma kepada lapisan halaju (δ_t / δ) mengikut rejim & Pr
 * - Laminar Pr >= 0.6: Pr^(-1/3) (Çengel Pers. 6-52 / Incropera Pers. 7.26)
 * - Laminar Pr < 0.6 (Logam cecair): peralihan licin ke Pr^(-1/2) (skala konduksi dominan)
 * - Bergelora (Pr >= 0.6): pusaran turbulen mendominasi (Pr_t ≈ 0.9) => δ_t ≈ δ!
 */
export function thermalToVelRatio(Pr, alpha = 0) {
  let lamRatio;
  if (Pr >= 0.6) {
    lamRatio = Math.pow(Pr, -1 / 3);
  } else if (Pr <= 0.05) {
    // Logam cecair: δ_t / δ ≈ 0.95 * Pr^(-1/2) (dari skala Pe_x^(-1/2) lwn Re_x^(-1/2))
    lamRatio = 0.95 * Math.pow(Pr, -0.5);
  } else {
    // Adunan licin antara Pr=0.05 hingga Pr=0.6
    const f = smoothBlend((Math.log10(Pr) - Math.log10(0.05)) / (Math.log10(0.6) - Math.log10(0.05)));
    lamRatio = (1 - f) * (0.95 * Math.pow(Pr, -0.5)) + f * Math.pow(Pr, -1 / 3);
  }

  // Dalam bergelora, percampuran pusaran menjadikan δ_t ≈ δ bagi bendalir biasa (Pr >= 0.6),
  // manakala bagi logam cecair konduksi molekul tetap menjadikan δ_t > δ
  const turbRatio = Pr >= 0.6 ? 1.0 : Math.max(1.0, 0.55 * Math.pow(Pr, -0.45));
  return (1 - alpha) * lamRatio + alpha * turbRatio;
}

/**
 * Pengiraan sifat tempatan tepat pada kedudukan x (m)
 */
export function calcLocalStation(x, params) {
  const fluid = FLUIDS[params.fluid] || FLUIDS.air;
  const U = Math.max(0.05, Number(params.uInf) || 10);
  const Ts = Number(params.Ts);
  const Tinf = Number(params.Tinf);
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

  // 1. Ketebalan lapisan halaju δ(x) [m]
  const deltaLam = (5.0 * xSafe) / Math.sqrt(Re_x);
  const deltaTurb = (0.37 * xSafe) / Math.pow(Re_x, 0.2);
  const deltaM = (1 - alpha) * deltaLam + alpha * deltaTurb;

  // 2. Ketebalan lapisan terma δ_t(x) [m]
  const dtRatio = thermalToVelRatio(fluid.Pr, alpha);
  const deltaTM = deltaM * dtRatio;

  // 3. Pekali geseran kulit tempatan C_f,x & Tegasan ricih dinding τ_w(x)
  const cfLam = 0.664 / Math.sqrt(Re_x);
  const cfTurb = 0.0592 / Math.pow(Re_x, 0.2);
  const cf = (1 - alpha) * cfLam + alpha * cfTurb;

  const qDyn = 0.5 * fluid.rho * U * U;
  const tauW = cf * qDyn; // Pa (N/m²)
  const dudyWall = tauW / fluid.mu; // Kecerunan fizikal sebenar (s⁻¹)
  const slopeDimless = wallSlopeDimensionless(alpha);

  // 4. Nombor Nusselt tempatan Nu_x & Pekali Perolakan h_x
  let nuLam, nuLamName, nuLamRef;
  if (fluid.Pr < 0.05) {
    // Logam cecair (Çengel Pers. 7-28 / Incropera Pers. 7.32)
    nuLam = 0.565 * Math.sqrt(Pe_x);
    nuLamName = 'Korelasi Logam Cecair (Nu_x = 0.565 Pe_x^1/2)';
    nuLamRef = 'Çengel Bab 7, Pers. (7-28); Incropera Pers. (7.32)';
  } else if (fluid.Pr < 0.6) {
    // Churchill-Ozoe bagi julat rendah-sederhana
    nuLam = (0.3387 * Math.sqrt(Re_x) * Math.pow(fluid.Pr, 1 / 3)) /
      Math.pow(1 + Math.pow(0.0468 / fluid.Pr, 2 / 3), 0.25);
    nuLamName = 'Korelasi Churchill–Ozoe (Pr < 0.6)';
    nuLamRef = 'Çengel Bab 7, Pers. (7-29); Incropera Pers. (7.33)';
  } else {
    // Blasius / Pohlhausen piawai (0.6 <= Pr <= 50+, sah luas)
    nuLam = 0.332 * Math.sqrt(Re_x) * Math.pow(fluid.Pr, 1 / 3);
    nuLamName = 'Blasius–Pohlhausen Laminar (Nu_x = 0.332 Re_x^1/2 Pr^1/3)';
    nuLamRef = 'Çengel Bab 7, Pers. (7-21); Incropera Pers. (7.23)';
  }

  let nuTurb, nuTurbName, nuTurbRef;
  if (fluid.Pr < 0.05) {
    // Anggaran logam cecair bergelora (Skupinski/Seban anggaran plat rata)
    nuTurb = 0.565 * Math.sqrt(Pe_x) + 0.025 * Math.pow(Pe_x, 0.8);
    nuTurbName = 'Korelasi Logam Cecair Bergelora (Berasaskan Pe_x)';
    nuTurbRef = 'Incropera Bab 7 (Logam Cecair Pr ≪ 1)';
  } else {
    nuTurb = 0.0296 * Math.pow(Re_x, 0.8) * Math.pow(fluid.Pr, 1 / 3);
    nuTurbName = 'Prandtl–Colburn Bergelora (Nu_x = 0.0296 Re_x^0.8 Pr^1/3)';
    nuTurbRef = 'Çengel Bab 7, Pers. (7-22); Incropera Pers. (7.36)';
  }

  const Nu_x = (1 - alpha) * nuLam + alpha * nuTurb;
  const h_x = (Nu_x * fluid.k) / xSafe; // W/(m²·K)
  const qFlux = h_x * (Ts - Tinf); // W/m²

  // 5. Semakan Analogi Reynolds–Chilton–Colburn: C_f,x / 2  vs  St_x * Pr^(2/3)
  const St_x = Nu_x / Math.max(Pe_x, 1e-9); // = h_x / (rho * cp * U)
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
 * Penyelesai penuh sepanjang plat L (80 stesen + integrasi F_D/W, h_bar, Q/W + diagnosis)
 */
export function solveFlatPlate(params) {
  const fluid = FLUIDS[params.fluid] || FLUIDS.air;
  const U = Math.max(0.05, Number(params.uInf) || 10);
  const L = Math.max(0.2, Number(params.L) || 2.0);
  const Ts = Number(params.Ts);
  const Tinf = Number(params.Tinf);
  const tripped = Boolean(params.tripped);
  const probeX = Math.max(0.02 * L, Math.min(L, Number(params.probeX) || 0.5 * L));

  const x_c1 = tripped ? 0 : (RE_C1 * fluid.nu) / U;
  const x_c2 = tripped ? 0 : (RE_C2 * fluid.nu) / U;
  const Re_L = (U * L) / fluid.nu;

  // Bina 80 stesen sepanjang plat (bermula pada x = 0.015*L untuk mengelak ketakterhinggaan x=0)
  const N = 80;
  const xMin = Math.max(0.005, L * 0.015);
  const stations = [];
  for (let i = 0; i <= N; i++) {
    const x = xMin + ((L - xMin) * i) / N;
    stations.push(calcLocalStation(x, { ...params, uInf: U, L, Ts, Tinf, tripped }));
  }

  // Integrasi tepat Daya Seretan per unit lebar (F_D/W) dan Kadar Haba per unit lebar (Q/W)
  // Termasuk bahagian analitik kecil dari [0, xMin] supaya bebas ralat singulariti x=0
  const s0 = stations[0];
  const headDrag = tripped
    ? (s0.tauW * xMin) / 0.8 // integral x^(-0.2) = x^0.8 / 0.8
    : 2.0 * s0.tauW * xMin;  // integral x^(-0.5) = 2 * x^0.5
  const headHeat = tripped
    ? (s0.h_x * xMin) / 0.8
    : 2.0 * s0.h_x * xMin;

  let bodyDrag = 0;
  let bodyHeatH = 0;
  for (let i = 0; i < N; i++) {
    const dx = stations[i + 1].x - stations[i].x;
    bodyDrag += 0.5 * (stations[i].tauW + stations[i + 1].tauW) * dx;
    bodyHeatH += 0.5 * (stations[i].h_x + stations[i + 1].h_x) * dx;
  }

  const dragPerWidth = headDrag + bodyDrag; // N/m (satu sisi plat)
  const qDyn = 0.5 * fluid.rho * U * U;
  const Cf_avg = dragPerWidth / Math.max(qDyn * L, 1e-9);
  const h_avg = (headHeat + bodyHeatH) / L; // W/(m²·K)
  const Nu_avg = (h_avg * L) / fluid.k;
  const Q_perWidth = h_avg * L * (Ts - Tinf); // W/m (satu sisi plat)

  const probe = calcLocalStation(probeX, { ...params, uInf: U, L, Ts, Tinf, tripped });
  const endStation = stations[stations.length - 1];

  // Skala paksi-Y automatik untuk kanvas (mencakupi δ dan δ_t dalam julat munasabah)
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

  // Semakan Had Sah & Diagnosis Sebab–Akibat
  const { warnings, diagnosis, sanityChecks } = buildDiagnostics({
    fluid, U, L, Ts, Tinf, tripped, x_c1, x_c2, Re_L, probe, endStation, dragPerWidth, Q_perWidth, h_avg, Cf_avg,
  });

  return {
    params: { fluid: fluid.id, uInf: U, L, Ts, Tinf, tripped, probeX },
    fluid,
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
  const { fluid, U, L, Ts, Tinf, tripped, x_c1, x_c2, probe, endStation } = ctx;
  const warnings = [];

  // 1. Semakan Andaian Lapisan Sempadan Nipis Prandtl (δ/x << 1)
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

  // 2. Semakan Had Fasa / Suhu
  const tMax = Math.max(Ts, Tinf);
  const tMin = Math.min(Ts, Tinf);
  let phaseStatus = 'pass';
  if (fluid.id === 'water' && (tMax >= 100 || tMin <= 0)) {
    phaseStatus = 'fail';
    warnings.push({
      level: 'danger',
      title: 'Amaran Had Fasa Air (0°C – 100°C)',
      message: `Suhu plat/bendalir (${tMin.toFixed(0)}°C hingga ${tMax.toFixed(0)}°C) melangkaui takat beku/didih air! Pendidihan atau pembekuan tidak dimodelkan oleh korelasi fasa tunggal ini.`,
    });
  } else if (fluid.id === 'oil' && tMax > 160) {
    phaseStatus = 'warn';
    warnings.push({
      level: 'warn',
      title: 'Suhu Minyak Tinggi (> 160°C)',
      message: `Suhu melebihi 160°C berisiko menyebabkan pengoksidaan haba minyak dan perubahan ketara sifat kelikatan.`,
    });
  } else if (fluid.id === 'liquid_metal' && tMin < 98) {
    phaseStatus = 'fail';
    warnings.push({
      level: 'danger',
      title: 'Natrium Membeku (< 98°C)',
      message: `Takat lebur natrium ialah 98°C. Naikkan suhu T_s dan T_∞ melebihi 100°C.`,
    });
  }

  // 3. Semakan Julat Pr & Analogi Colburn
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
        message: `Korelasi Nu_x = 0.565 Pe_x^(1/2) memerlukan Pe_x ≥ 100 (konduksi paksi boleh menjadi ketara pada Pe_x < 100).`,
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

  // 4. Semakan Tiada Perbezaan Suhu
  if (Math.abs(Ts - Tinf) < 0.1) {
    warnings.push({
      level: 'info',
      title: 'Tiada Daya Pemacu Terma (T_s = T_∞)',
      message: `Fluks haba q"(x) = 0 W/m², tetapi pekali perolakan h_x tetap wujud bergantung kepada dinamik aliran.`,
    });
  }

  // 5. Diagnosis Sebab-Akibat Pintar
  const posSummary = tripped
    ? `Mod Tripped memaksa aliran bergelora sejak x = 0, menghapuskan zon laminar dan menaikkan kedua-dua geseran C_f dan pemindahan haba h_x.`
    : (x_c1 > L
      ? `Keseluruhan plat (L = ${L.toFixed(2)} m) kekal dalam zon Laminar kerana x_c1 = ${x_c1.toFixed(2)} m > L. Kecerunan dinding fizikal ∂u/∂y dan h_x menurun secara lancar sebagai x^(-1/2).`
      : `Peralihan berlaku pada x_c1 = ${x_c1.toFixed(2)} m hingga x_c2 = ${x_c2.toFixed(2)} m. Pada zon ini, kedua-dua C_f,x dan h_x melonjak serentak akibat pencampuran pusaran.`);

  const thermalRel = fluid.Pr < 0.2
    ? `Kerana Pr ≪ 1 (${fluid.Pr.toFixed(4)}), lapisan terma δ_t jauh lebih tebal daripada δ (${probe.dtRatio.toFixed(1)}×).`
    : fluid.Pr > 20
      ? `Kerana Pr ≫ 1 (${fluid.Pr.toFixed(0)}), lapisan terma δ_t terperangkap amat nipis di dalam lapisan halaju (${(probe.dtRatio * 100).toFixed(1)}% daripada δ).`
      : `Pada Pr = ${fluid.Pr.toFixed(2)}, ketebalan δ_t ialah ${(probe.dtRatio * 100).toFixed(0)}% daripada δ.`;

  const tip = probe.regime === 'laminar' && !tripped
    ? 'Uji P&P: Naikkan halaju U_∞ perlahan-lahan atau seret prob melepasi x_c1 untuk melihat lonjakan serentak C_f,x dan h_x di Graf 1!'
    : (fluid.Pr < 0.6
      ? 'Uji P&P: Perhatikan kotak semakan Analogi Colburn — mengapa C_f/2 ≠ St·Pr^(2/3) bagi logam cecair?'
      : 'Uji P&P: Bandingkan mod Licin vs. Tripped di Tab 4 untuk melihat harga daya seretan (F_D) bagi mendapatkan h yang lebih tinggi.');

  const diagnosis = {
    headline: `${probe.regimeLabel} @ x=${probe.x.toFixed(2)}m • Pr=${fluid.Pr < 1 ? fluid.Pr.toFixed(3) : fluid.Pr.toFixed(1)}`,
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
      detail: probe.corrShort,
    },
    {
      label: 'Had Fasa & Suhu Selamat',
      status: phaseStatus,
      value: phaseStatus === 'pass' ? 'Fasa Tunggal Sah' : (phaseStatus === 'fail' ? 'Melebihi Had Fasa!' : 'Sempadan Suhu'),
      detail: `T_s = ${Ts.toFixed(0)}°C | T_∞ = ${Tinf.toFixed(0)}°C (${fluid.short})`,
    },
  ];

  return { warnings, diagnosis, sanityChecks };
}

/**
 * Perbandingan serentak:
 * 1) Pinggir Hadapan Licin vs. Tripped (Bergelora dari x = 0)
 * 2) Analisis What-If Halaju (0.5×, 1×, 2×)
 */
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
