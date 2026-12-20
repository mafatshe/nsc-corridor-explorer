/* NSC-ALFA corridor model, JavaScript port of nscmodel/model.py (same equations, same order of operations).
   Works in the browser (window.NSC) and in Node (module.exports). */
(function (root) {
  'use strict';
  const BASE = 2024;
  const YEARS = []; for (let y = 2024; y <= 2050; y++) YEARS.push(y);
  const ZONES = ['KAT', 'ZCB', 'LSK', 'HRE'];
  const BORDERS = ['BBR', 'CHR', 'KZG', 'KSB', 'NKD', 'GRB', 'OTHB'];
  const BORDER_NAMES = { BBR: 'Beitbridge', CHR: 'Chirundu', KZG: 'Kazungula', KSB: 'Kasumbalesa',
    NKD: 'Nakonde-Tunduma', GRB: "Groblersbrug/Martin's Drift", OTHB: 'Western gateway border' };
  const BASE_DWELL_H = { BBR: 12, CHR: 30, KZG: 25, KSB: 96, NKD: 60, GRB: 8, OTHB: 48 };
  const REFORM_TARGET = { BBR: 0.5, CHR: 0.4, KZG: 0.5, KSB: 0.3, NKD: 0.4, GRB: 0.7, OTHB: 1.0 };

  function pathTable() {
    const R = [];
    const toSouth = { LSK: 1600, ZCB: 1990, KAT: 2340, HRE: 1110 };
    const toKzg = { LSK: 1760, ZCB: 2150, KAT: 2500 };
    const sbB = { LSK: ['BBR', 'CHR'], ZCB: ['BBR', 'CHR'], KAT: ['BBR', 'CHR', 'KSB'], HRE: ['BBR'] };
    const skB = { LSK: ['GRB', 'KZG'], ZCB: ['GRB', 'KZG'], KAT: ['GRB', 'KZG', 'KSB'] };
    for (const [origin, addRoad, addRail] of [['port', 570, 0], ['sa', 0, -700]]) {
      for (const z of ZONES) {
        R.push({ zone: z, origin, path: 'SB_road', mode: 'road', road: toSouth[z] + addRoad, rail: 0, borders: sbB[z], rsys: null, rail_days: 0, transfers: 0 });
        if (z in toKzg) R.push({ zone: z, origin, path: 'SK_road', mode: 'road', road: toKzg[z] + addRoad, rail: 0, borders: skB[z], rsys: null, rail_days: 0, transfers: 0 });
        let rail, feeder, bord;
        if (z === 'HRE') { rail = 1950 + addRail; feeder = 0; bord = []; }
        else if (z === 'ZCB') { rail = 2912 + addRail; feeder = 0; bord = []; }
        else if (z === 'LSK') { rail = 2522 + addRail; feeder = 0; bord = []; }
        else { rail = 2912 + addRail; feeder = 350; bord = ['KSB']; }
        R.push({ zone: z, origin, path: 'S_rail', mode: 'rail', road: feeder, rail, borders: bord, rsys: 'SOUTH', rail_days: rail / 2912 * 17.65, transfers: feeder ? 1 : 0 });
      }
    }
    for (const [z, road, feeder, br, bf] of [['LSK', 1940, 200, ['NKD'], []], ['ZCB', 1930, 190, ['NKD'], []], ['KAT', 2280, 540, ['NKD', 'KSB'], ['KSB']]]) {
      R.push({ zone: z, origin: 'port', path: 'E_road', mode: 'road', road, rail: 0, borders: br, rsys: null, rail_days: 0, transfers: 0 });
      R.push({ zone: z, origin: 'port', path: 'E_rail', mode: 'rail', road: feeder, rail: 1860, borders: bf, rsys: 'TAZARA', rail_days: 12, transfers: 1 });
    }
    for (const [z, road, bord] of [['KAT', 2600, ['KSB', 'OTHB']], ['ZCB', 2300, ['OTHB']], ['LSK', 1900, ['OTHB']]]) {
      R.push({ zone: z, origin: 'port', path: 'O_road', mode: 'road', road, rail: 0, borders: bord, rsys: null, rail_days: 0, transfers: 0 });
    }
    R.push({ zone: 'KAT', origin: 'port', path: 'O_rail', mode: 'rail', road: 0, rail: 1700, borders: [], rsys: 'LOBITO', rail_days: 8, transfers: 0 });
    R.push({ zone: 'ZCB', origin: 'port', path: 'O_rail', mode: 'rail', road: 250, rail: 1950, borders: ['OTHB'], rsys: 'LOBITO', rail_days: 9, transfers: 1, avail_from: 2032 });
    R.forEach(r => { r.avail_from = r.avail_from || 0; });
    return R;
  }
  const PATHS = pathTable();

  // flows after calibration to border counts (out/base_flows_2024.csv)
  const FLOWS = [
    ['CU_KAT', 'KAT', 'out', 'port', 3.3, 9500, -0.1, 'cu_kat'],
    ['CU_ZCB', 'ZCB', 'out', 'port', 0.82, 9500, -0.1, 'cu_zcb'],
    ['IMP_KAT_OS', 'KAT', 'in', 'port', 1.504, 1500, -0.3, 'mining_kat'],
    ['IMP_KAT_SA', 'KAT', 'in', 'sa', 1.182, 1500, -0.3, 'mining_kat'],
    ['IMP_ZCB_OS', 'ZCB', 'in', 'port', 1.085, 1500, -0.3, 'mining_zcb'],
    ['IMP_ZCB_SA', 'ZCB', 'in', 'sa', 1.479, 1500, -0.3, 'mining_zcb'],
    ['IMP_LSK_OS', 'LSK', 'in', 'port', 1.436, 1200, -0.3, 'gdp_zm'],
    ['IMP_LSK_SA', 'LSK', 'in', 'sa', 2.154, 1200, -0.3, 'gdp_zm'],
    ['EXP_LSK_SA', 'LSK', 'out', 'sa', 0.718, 600, -0.3, 'gdp_zm'],
    ['IMP_HRE_SA', 'HRE', 'in', 'sa', 1.842, 1200, -0.3, 'gdp_zw'],
    ['EXP_HRE_SA', 'HRE', 'out', 'sa', 0.614, 800, -0.3, 'gdp_zw'],
  ].map(x => ({ id: x[0], zone: x[1], dir: x[2], origin: x[3], base_mt: x[4], value: x[5], elast: x[6], driver: x[7] }));
  const TARGET_SHARES = {
    cu: { E_road: 0.62, E_rail: 0.08, SB_road: 0.02, SK_road: 0.02, S_rail: 0.02, O_road: 0.18, O_rail: 0.06 },
    imp_os: { E_road: 0.60, E_rail: 0.05, SB_road: 0.06, SK_road: 0.12, S_rail: 0.02, O_road: 0.15, O_rail: 0.0 },
    sa: { SB_road: 0.25, SK_road: 0.70, S_rail: 0.05 },
    sa_hre: { SB_road: 0.95, S_rail: 0.05 },
  };
  function shareKey(f) {
    if (f.id.startsWith('CU')) return 'cu';
    if (f.origin === 'sa') return f.zone === 'HRE' ? 'sa_hre' : 'sa';
    return 'imp_os';
  }
  const P0 = { road_rate_base: 0.075, rail_rate_base: 0.05, transload: 8.0, truck_day_cost: 350.0, payload: 34.0,
    drive_kmday: 550.0, road_other_days: 3.0, interest: 0.12, fuel_loaded: 49.0, fuel_empty: 44.0, co2_diesel: 2.68,
    rail_g: 22.0, empty_base: 0.35, avail_days: 265.0, theta: 1 / 25.0, used_share: 0.6, used_age: 8, max_age: 25,
    diesel_price: 1.35, elec_price: 0.15, bev_decline: 0.06, fcev_decline: 0.05 };

  const ramp = (y, s, e, v0, v1) => y <= s ? v0 : (y >= e ? v1 : v0 + (v1 - v0) * (y - s) / (e - s));

  // ---------------------------------------------------------------- default lever settings
  // Every lever is a number; presets set them. Business as usual is DEFAULTS.
  const DEFAULTS = {
    dwellFinal: Object.fromEntries(BORDERS.map(b => [b, BASE_DWELL_H[b]])),  // hours reached by dwellYear
    dwellYear: 2030, emptyFinal: 0.35, emptyYear: 2035,
    tazCap: 1.0, tazDays: 12, southCap: 1.0, southDaysMult: 1.0, tazQuality: 0, southQuality: 0, railRateCut: 0,
    usedShare: 0.6, usedAge: 8, effGain: 0.005, zeMax: 0.15,
    carbon2040: 0, carbon2050: 0,
    zcb2031: 1.5, katGrowth: 0.04, gdpZm: 0.045, gdpZw: 0.03,
    dieselPrice: 1.35, thetaMult: 1.0, bevDecline: 0.06, interest: 0.12, truckDayCost: 350, railG: 22,
  };

  function makeScenario(L) {
    const bauZe = y => y < 2032 ? 0.0 : Math.min(0.15, 0.015 * (y - 2031));
    const gK = L.katGrowth, gK2 = L.katGrowth * 0.375, zt = L.zcb2031;
    const cuKat = y => Math.pow(1 + gK, Math.min(y - 2024, 6)) * Math.pow(1 + gK2, Math.max(0, y - 2030));
    const cuZcb = y => Math.pow(zt / 0.82, Math.min(y - 2024, 7) / 7) * Math.pow(1.01, Math.max(0, y - 2031));
    const tazOn = L.tazCap > 1 + 1e-9, southOn = L.southCap > 1 + 1e-9;
    return {
      dwell_mult: (y, b) => ramp(y, 2025, L.dwellYear, 1.0, L.dwellFinal[b] / BASE_DWELL_H[b]),
      empty: y => ramp(y, 2025, L.emptyYear, 0.35, L.emptyFinal),
      rail_rate_mult: (y, s) => (s === 'TAZARA' || s === 'SOUTH') ? ramp(y, 2026, 2030, 1.0, 1 - L.railRateCut) : 1.0,
      rail_days_mult: (y, s) => s === 'TAZARA' ? ramp(y, 2026, 2030, 1.0, L.tazDays / 12) : (s === 'SOUTH' ? ramp(y, 2026, 2032, 1.0, L.southDaysMult) : 1.0),
      rail_asc_gain: (y, s) => s === 'TAZARA' ? ramp(y, 2026, 2030, 0, L.tazQuality) : (s === 'SOUTH' ? ramp(y, 2026, 2032, 0, L.southQuality) : 0.0),
      rail_cap: (y, s) => {
        if (s === 'TAZARA') { const mid = 1 + (L.tazCap - 1) / 2; return y <= 2030 ? ramp(y, 2026, 2030, 1.0, mid) : ramp(y, 2030, 2035, mid, L.tazCap); }
        if (s === 'SOUTH') return ramp(y, 2026, 2032, 1.0, L.southCap);
        return Math.min(4.6, 1.0 + 0.6 * Math.max(0, y - 2024));
      },
      carbon_price: y => y < 2027 ? 0.0 : (y <= 2040 ? ramp(y, 2027, 2040, L.carbon2040 * 0.2, L.carbon2040) : ramp(y, 2040, 2050, L.carbon2040, L.carbon2050)),
      used_share: y => y < 2027 ? 0.6 : L.usedShare,
      used_age: y => y < 2027 ? 8 : L.usedAge,
      eff_gain: y => y < 2026 ? 0.005 : L.effGain,
      ze_avail: y => L.zeMax <= 0.15 + 1e-9 ? bauZe(y) : (y < 2028 ? 0.0 : Math.max(bauZe(y), ramp(y, 2028, 2045, 0.05, L.zeMax))),
      lng_avail: y => Math.min(0.3, 0.1 + 0.01 * (y - 2024)),
      grid_ef: y => 0.55 * Math.pow(0.98, y - 2024),
      h2_price: y => Math.max(3.5, 8.0 - 0.25 * (y - 2024)),
      growth: {
        cu_kat: cuKat, cu_zcb: cuZcb,
        mining_kat: y => Math.pow(cuKat(y), 0.8) * Math.pow(1.01, y - 2024),
        mining_zcb: y => Math.pow(cuZcb(y), 0.8) * Math.pow(1.01, y - 2024),
        gdp_zm: y => Math.pow(1 + L.gdpZm, y - 2024),
        gdp_zw: y => Math.pow(1 + L.gdpZw, y - 2024),
      },
    };
  }

  // ---------------------------------------------------------------- model state for one context
  function Model(L) {
    const P = Object.assign({}, P0);
    P.theta = P0.theta * L.thetaMult; P.diesel_price = L.dieselPrice; P.bev_decline = L.bevDecline;
    P.fcev_decline = L.bevDecline - 0.01; P.interest = L.interest; P.truck_day_cost = L.truckDayCost; P.rail_g = L.railG;

    function roadCostParts(row, y, sc) {
      const e = sc.empty(y);
      const rMove = P._r_move0 * (1 - P.empty_base) / (1 - e);
      let dwellH = 0; for (const b of row.borders) dwellH += BASE_DWELL_H[b] * sc.dwell_mult(y, b);
      const dwellCost = dwellH / 24 * P.truck_day_cost / P.payload / (1 - e);
      const km = row.road;
      const days = km / P.drive_kmday + dwellH / 24 + (row.mode === 'road' ? P.road_other_days : 1.0);
      return [rMove * km, dwellCost, days, dwellH];
    }
    function genCost(row, f, y, sc, ef, shadow) {
      const cp = sc.carbon_price(y);
      let [roadCharge, dwellCost, days, dwellH] = roadCostParts(row, y, sc);
      let charge, co2t, haul = 0, border = 0, railc = 0;
      if (row.mode === 'road') { charge = roadCharge + dwellCost; co2t = ef * row.road / 1e6; haul = roadCharge; border = dwellCost; }
      else {
        const s = row.rsys;
        railc = P.rail_rate_base * sc.rail_rate_mult(y, s) * row.rail + P.transload * row.transfers + (shadow[s] || 0.0);
        const feed = row.road > 0 ? roadCharge + dwellCost : 0.0;
        charge = railc + feed; if (row.road > 0) { haul = roadCharge; border = dwellCost; }
        days = row.rail_days * sc.rail_days_mult(y, s) + (row.road > 0 ? days : 0.0);
        co2t = (P.rail_g * row.rail + ef * row.road) / 1e6;
      }
      const inv = f.value * P.interest / 365 * days;
      const carbon = cp * co2t;
      return { gc: charge + inv + carbon, charge, inv, carbon, days, haul, border, railc, shadowc: row.mode === 'rail' ? (shadow[row.rsys] || 0) : 0,
        dwell_h: (row.mode === 'road' || row.road > 0) ? dwellH : 0.0, co2_t: co2t };
    }
    function roadEfStatic(fl, fe, e) { return (fl / 100 + fe / 100 * e / (1 - e)) * P.co2_diesel * 1000 / P.payload; }
    function calibrateBase(sc) {
      const baseDn = (BASE_DWELL_H.BBR + BASE_DWELL_H.CHR) / 24;
      const total = P.road_rate_base * 2604;
      P._r_move0 = (total - baseDn * P.truck_day_cost / P.payload / (1 - P.empty_base)) / 2604;
      const ef0 = roadEfStatic(P.fuel_loaded, P.fuel_empty, P.empty_base);
      const asc = {};
      for (const f of FLOWS) {
        const tgt = TARGET_SHARES[shareKey(f)];
        for (const r of PATHS) {
          if (r.zone !== f.zone || r.origin !== f.origin) continue;
          if (r.avail_from > BASE) continue;
          const s = tgt[r.path] || 0.0; if (s <= 0) continue;
          asc[f.id + '|' + r.path] = Math.log(s) + P.theta * genCost(r, f, BASE, sc, ef0, {}).gc;
        }
      }
      const out = {};
      for (const f of FLOWS) {
        const ks = Object.keys(asc).filter(k => k.split('|')[0] === f.id);
        if (!ks.length) continue;
        let m = 0; for (const k of ks) m += asc[k]; m /= ks.length;
        for (const k of ks) out[k] = asc[k] - m;
      }
      P._asc = out; P._ef0 = ef0;
    }
    function choose(f, y, sc, ef, shadow) {
      const alts = [];
      let minAsc = Infinity; for (const k in P._asc) if (k.split('|')[0] === f.id) minAsc = Math.min(minAsc, P._asc[k]);
      for (const r of PATHS) {
        if (r.zone !== f.zone || r.origin !== f.origin) continue;
        const key = f.id + '|' + r.path;
        if (!(key in P._asc) && !(r.avail_from && y >= r.avail_from)) continue;
        if (r.avail_from && y < r.avail_from) continue;
        let a = key in P._asc ? P._asc[key] : minAsc - 1.0;
        if (r.mode === 'rail') a += P.theta * sc.rail_asc_gain(y, r.rsys);
        const g = genCost(r, f, y, sc, ef, shadow);
        alts.push([r, g, a - P.theta * g.gc]);
      }
      let mx = -Infinity; for (const a of alts) mx = Math.max(mx, a[2]);
      const pr = alts.map(a => Math.exp(a[2] - mx)); const s = pr.reduce((x, v) => x + v, 0);
      for (let i = 0; i < pr.length; i++) pr[i] /= s;
      let comp = 0; for (let i = 0; i < alts.length; i++) comp += pr[i] * alts[i][1].gc;
      return [alts, pr, comp];
    }
    function tcoPerKm(y, sc, kmTruck) {
      const crf = 0.08 / (1 - Math.pow(1.08, -10)); const t = y - BASE;
      const capex = { diesel: 150e3, lng: 185e3, bev: Math.max(180e3, 400e3 * Math.pow(1 - P.bev_decline, t)), fcev: Math.max(220e3, 500e3 * Math.pow(1 - P.fcev_decline, t)) };
      const cp = sc.carbon_price(y);
      const dl = P.fuel_loaded / 100 * Math.pow(1 - sc.eff_gain(y), t);
      const energy = { diesel: dl * P.diesel_price, lng: dl * P.diesel_price * 0.85, bev: 1.4 * P.elec_price, fcev: 0.08 * sc.h2_price(y) };
      const co2 = { diesel: dl * P.co2_diesel, lng: dl * P.co2_diesel * 0.85, bev: 0.0, fcev: 0.0 };
      const maint = { diesel: 0.12, lng: 0.13, bev: 0.09, fcev: 0.14 };
      const o = {}; for (const k of TECHS) o[k] = capex[k] * crf / kmTruck + energy[k] + maint[k] + cp * co2[k] / 1000;
      return [o, capex];
    }
    const TECHS = ['diesel', 'lng', 'bev', 'fcev'];
    function Fleet(n0) {
      const st = []; let wsum = 0; const w = [];
      for (let a = 0; a < P.max_age; a++) { w.push(Math.exp(-a / 12.0)); wsum += w[a]; }
      for (let a = 0; a < P.max_age; a++) st.push({ tech: 'diesel', vintage: BASE - a, n: n0 * w[a] / wsum });
      this.stock = st; this.deg = 0.006;
      let raw = 0; for (const s of st) raw += s.n * Math.pow(1 + this.deg, BASE - s.vintage); raw /= n0;
      this.l100new0 = P.fuel_loaded / raw; this.lastCapex = 0;
    }
    Fleet.prototype.l100 = function (s, y, eff) { return this.l100new0 * Math.pow(1 - eff, Math.max(0, s.vintage - BASE)) * Math.pow(1 + this.deg, y - s.vintage); };
    Fleet.prototype.step = function (y, need, sc, kmTruck) {
      for (const s of this.stock) if (y - s.vintage >= P.max_age) s.n = 0.0;
      this.stock = this.stock.filter(s => s.n > 1e-9);
      let have = 0; for (const s of this.stock) have += s.n;
      const add = Math.max(0.0, need - have);
      if (need < have) {
        let surplus = have - need;
        const sorted = this.stock.slice().sort((a, b) => a.vintage - b.vintage);
        for (const s of sorted) { const cut = Math.min(s.n, surplus); s.n -= cut; surplus -= cut; if (surplus <= 0) break; }
      }
      const used = add * sc.used_share(y); const nw = add - used;
      const [tco, capex] = tcoPerKm(y, sc, kmTruck);
      const avail = { diesel: 1.0, lng: sc.lng_avail(y), bev: sc.ze_avail(y), fcev: sc.ze_avail(y) * 0.5 };
      const th = 1 / 0.08; let sh = {};
      for (const k of TECHS.slice(1)) sh[k] = avail[k] * (1 / (1 + Math.exp(-th * (tco.diesel - tco[k]))));
      const tot = sh.lng + sh.bev + sh.fcev;
      if (tot > 1) for (const k in sh) sh[k] /= tot;
      sh.diesel = 1 - (sh.lng + sh.bev + sh.fcev);
      for (const k of TECHS) if (nw * sh[k] > 0) this.stock.push({ tech: k, vintage: y, n: nw * sh[k] });
      if (used > 0) this.stock.push({ tech: 'diesel', vintage: y - Math.round(sc.used_age(y)), n: used });
      const usedPrice = 150e3 * Math.pow(0.88, sc.used_age(y));
      let c = 0; for (const k of TECHS) c += sh[k] * capex[k];
      this.lastCapex = nw * c + used * usedPrice;
      return sh;
    };
    Fleet.prototype.summary = function (y, sc) {
      let n = 0; const by = { diesel: 0, lng: 0, bev: 0, fcev: 0 }; let age = 0, nd = 0, l = 0;
      for (const s of this.stock) { n += s.n; by[s.tech] += s.n; age += s.n * (y - s.vintage); }
      for (const k in by) by[k] /= n; age /= n;
      for (const s of this.stock) if (s.tech === 'diesel' || s.tech === 'lng') { nd += s.n; l += s.n * this.l100(s, y, sc.eff_gain(y)); }
      return [n, by, age, nd ? l / nd : 0];
    };

    function run(sc, opts) {
      opts = opts || {};
      if (!P._asc) calibrateBase(sc);
      const recs = [], borders = [], paths = [];
      let fleet = null, ef = P._ef0;
      const baseLs = {};
      for (const y of YEARS) {
        let shadow = { TAZARA: 0.0, SOUTH: 0.0, LOBITO: 0.0 };
        const storeBase = (y === BASE && !P._base_ls);
        let used, rowsOut;
        for (let it = 0; it < 120; it++) {
          used = Object.assign({}, shadow); rowsOut = [];
          const load = { TAZARA: 0.0, SOUTH: 0.0, LOBITO: 0.0 };
          for (const f of FLOWS) {
            const [alts, pr, ls] = choose(f, y, sc, ef, shadow);
            if (storeBase && it === 0) baseLs[f.id] = ls;
            const b0 = (P._base_ls && f.id in P._base_ls) ? P._base_ls[f.id] : ls;
            const t = f.base_mt * sc.growth[f.driver](y) * Math.pow(ls / b0, f.elast);
            for (let i = 0; i < alts.length; i++) {
              const [r, g] = alts[i]; const q = t * pr[i];
              if (r.mode === 'rail') load[r.rsys] += q;
              rowsOut.push({ flow: f.id, zone: f.zone, origin: f.origin, path: r.path, mode: r.mode, rsys: r.rsys, mt: q,
                road_km: r.road, rail_km: r.rail, borders: r.borders, g });
            }
          }
          let ok = true; const step = it < 40 ? 1.0 : 0.25;
          for (const s of ['TAZARA', 'SOUTH', 'LOBITO']) {
            const cap = sc.rail_cap(y, s);
            if (load[s] > cap * 1.005) { shadow[s] += Math.max(step, 40 * (load[s] / cap - 1) * step); ok = false; }
            else if (shadow[s] > 0 && load[s] < cap * 0.97) { shadow[s] = Math.max(0.0, shadow[s] - step); ok = false; }
          }
          if (ok) break;
        }
        shadow = used;
        if (storeBase) P._base_ls = baseLs;
        const e = sc.empty(y); const efUsed = ef;
        let loadedVkm = 0, wsum = 0, driveD = 0, dwellD = 0, railTkm = 0, roadTkm = 0;
        let mt = 0, mtRail = 0, bill = 0, timec = 0, crev = 0, taz = 0, sou = 0, lob = 0, cuDar = 0, cuSouth = 0, cuOther = 0;
        for (const r of rowsOut) {
          mt += r.mt; railTkm += r.mt * r.rail_km * 1e6; roadTkm += r.mt * r.road_km * 1e6;
          bill += r.g.charge * r.mt; timec += r.g.inv * r.mt; crev += r.g.carbon * r.mt;
          if (r.mode === 'rail') mtRail += r.mt;
          if (r.rsys === 'TAZARA') taz += r.mt; else if (r.rsys === 'SOUTH') sou += r.mt; else if (r.rsys === 'LOBITO') lob += r.mt;
          if (r.flow.startsWith('CU')) { if (r.path[0] === 'E') cuDar += r.mt; else if (r.path[0] === 'S') cuSouth += r.mt; else if (r.path[0] === 'O') cuOther += r.mt; }
          if (r.road_km > 0) {
            loadedVkm += r.mt * 1e6 * r.road_km / P.payload;
            const w = r.mt * r.road_km; wsum += w;
            driveD += r.road_km / P.drive_kmday * w; dwellD += (r.g.dwell_h / 24) * w;
          }
        }
        const vkm = loadedVkm / (1 - e);
        driveD /= wsum; dwellD /= wsum;
        const shareDrive = driveD / (driveD + dwellD + P.road_other_days);
        const kmTruck = P.avail_days * P.drive_kmday * shareDrive;
        const need = vkm / kmTruck;
        if (!fleet) fleet = new Fleet(need);
        const shNew = y > BASE ? fleet.step(y, need, sc, kmTruck) : { diesel: 1, lng: 0, bev: 0, fcev: 0 };
        const [n, by, age, l100l] = fleet.summary(y, sc);
        const l100e = l100l * P.fuel_empty / P.fuel_loaded;
        const fuelL = loadedVkm * l100l / 100 + (vkm - loadedVkm) * l100e / 100;
        const dieselL = fuelL * by.diesel, lngDle = fuelL * by.lng;
        const co2Road = (dieselL + lngDle * 0.85) * P.co2_diesel / 1e9;
        const elec = vkm * by.bev * 1.4, h2 = vkm * by.fcev * 0.08;
        const co2Grid = elec * sc.grid_ef(y) / 1e9 + h2 * 10.0 * Math.max(0.0, 1 - (y - 2030) / 25) / 1e9;
        const co2Rail = railTkm * P.rail_g / 1e12;
        if (loadedVkm) ef = (co2Road * 1e12) / (loadedVkm * P.payload);
        const bt = {};
        for (const b of BORDERS) {
          let trips = 0; for (const r of rowsOut) if (r.road_km > 0 && r.borders.includes(b)) trips += r.mt * 1e6 / P.payload;
          trips /= (1 - e);
          bt[b] = { trucks: trips / 365, dwell: BASE_DWELL_H[b] * sc.dwell_mult(y, b) };
        }
        borders.push(bt);
        const energyCost = ((dieselL + lngDle * 0.85) * P.diesel_price + elec * P.elec_price + h2 * sc.h2_price(y)) / 1e6;
        recs.push({ year: y, mt, mt_rail: mtRail, tkm_road_bn: roadTkm / 1e9, tkm_rail_bn: railTkm / 1e9,
          rail_share_tkm: railTkm / (railTkm + roadTkm), vkm_m: vkm / 1e6, km_per_truck: kmTruck, trucks: n, avg_age: age,
          share_lng: by.lng, share_bev: by.bev, share_fcev: by.fcev, new_share_ze: shNew.bev + shNew.fcev, l100: l100l,
          fleet_capex_musd: (y > BASE ? fleet.lastCapex : 0.0) / 1e6, fleet_energy_musd: energyCost,
          co2_road: co2Road, co2_rail: co2Rail, co2_upstream: co2Grid, co2: co2Road + co2Rail, co2_wtw: co2Road + co2Rail + co2Grid,
          g_per_tkm: (co2Road + co2Rail) * 1e12 / (roadTkm + railTkm), freight_bill_musd: bill, time_cost_musd: timec,
          carbon_rev_musd: crev, logistics_cost_musd: bill + timec, tazara_mt: taz, south_rail_mt: sou, lobito_mt: lob,
          cu_dar: cuDar, cu_south: cuSouth, cu_other: cuOther, shadow_tazara: shadow.TAZARA, shadow_south: shadow.SOUTH,
          shadow_lobito: shadow.LOBITO, share_diesel: by.diesel, empty: e, carbon_price: sc.carbon_price(y) });
        if (opts.paths) paths.push(rowsOut.map(r => ({ flow: r.flow, zone: r.zone, origin: r.origin, path: r.path, mode: r.mode, mt: r.mt,
          gc: r.g.gc, haul: r.g.haul, border: r.g.border, railc: r.g.railc, shadowc: r.g.shadowc, inv: r.g.inv, carbon: r.g.carbon, days: r.g.days })));
      }
      return { recs, borders, paths };
    }
    return { run, P };
  }

  const CONTEXT_KEYS = ['zcb2031', 'katGrowth', 'gdpZm', 'gdpZw', 'dieselPrice', 'thetaMult', 'bevDecline', 'interest', 'truckDayCost', 'railG'];
  function simulate(L, opts) {
    // a fresh model per run keeps calibration and base-year composite costs tied to the context settings
    const m = Model(L);
    return m.run(makeScenario(L), opts);
  }
  function bauOf(L) {
    const B = JSON.parse(JSON.stringify(DEFAULTS));
    for (const k of CONTEXT_KEYS) B[k] = L[k];
    return B;
  }

  // ---------------------------------------------------------------- LMDI decomposition against a reference run
  function lmdi(scen, ref) {
    const Lm = (a, b) => (Math.abs(a - b) < 1e-12 ? a : (a - b) / (Math.log(a) - Math.log(b)));
    const out = { Activity: 0, 'Modal structure': 0, 'Road load factor': 0, 'Fuel switching': 0, 'Combustion intensity': 0, 'Rail intensity': 0 };
    const fac = x => { const T = x.tkm_road_bn + x.tkm_rail_bn, z = 1 - x.share_bev - x.share_fcev;
      return { T, Sr: x.tkm_road_bn / T, LF: x.vkm_m / x.tkm_road_bn, Z: z, CI: x.co2_road / (x.vkm_m * z), Sl: x.tkm_rail_bn / T, I: x.co2_rail / x.tkm_rail_bn, cr: x.co2_road, cl: x.co2_rail }; };
    for (let i = 1; i < scen.length; i++) {
      const a = fac(scen[i]), b = fac(ref[i]);
      const wr = Lm(a.cr, b.cr), wl = Lm(a.cl, b.cl), lg = (p, q) => Math.log(p / q);
      out.Activity += wr * lg(a.T, b.T) + wl * lg(a.T, b.T);
      out['Modal structure'] += wr * lg(a.Sr, b.Sr) + wl * lg(a.Sl, b.Sl);
      out['Road load factor'] += wr * lg(a.LF, b.LF);
      out['Fuel switching'] += wr * lg(a.Z, b.Z);
      out['Combustion intensity'] += wr * lg(a.CI, b.CI);
      out['Rail intensity'] += wl * lg(a.I, b.I);
    }
    return out;
  }

  // ---------------------------------------------------------------- presets matching the paper's scenarios
  function preset(name) {
    const L = JSON.parse(JSON.stringify(DEFAULTS));
    const border = () => { for (const b of BORDERS) L.dwellFinal[b] = BASE_DWELL_H[b] * REFORM_TARGET[b]; L.emptyFinal = 0.25; };
    const rail = () => { L.tazCap = 5; L.tazDays = 5; L.southCap = 3; L.southDaysMult = 0.6; L.tazQuality = 25; L.southQuality = 20; L.railRateCut = 0.1; };
    const fleet = () => { L.usedShare = 0.35; L.usedAge = 5; L.effGain = 0.015; L.zeMax = 0.6; };
    const carbon = () => { L.carbon2040 = 50; L.carbon2050 = 75; };
    if (name === 'border') border();
    if (name === 'rail') rail();
    if (name === 'fleet') fleet();
    if (name === 'carbon') carbon();
    if (name === 'all') { border(); rail(); fleet(); carbon(); }
    if (name === 'railfleet') { rail(); fleet(); }
    return L;
  }

  const API = { YEARS, BORDERS, BORDER_NAMES, BASE_DWELL_H, REFORM_TARGET, PATHS, FLOWS, DEFAULTS, CONTEXT_KEYS,
    simulate, bauOf, lmdi, preset, makeScenario };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.NSC = API;
})(typeof window !== 'undefined' ? window : globalThis);
