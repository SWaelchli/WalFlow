// Pump curves for the pump chart. They repeat the backend pump models (centrifugal_pump.py, volumetric_pump.py)
// so the chart can draw the whole curve without a solver call; `pumpCurves.fixtures.json` (written and checked
// by the backend test `test_f2_24_pump_curve_fixtures.py`) fails the build of either side if they drift apart.

export const GRAVITY = 9.81; // m/s2, same value as the backend

/**
 * Running centrifugal pump: dP (bar) at flow `qM3s`: rho*g*(H0 + C*Q^2), H0 = H_rated*(1 + rise/100).
 * @param {{flowRatedLmin: number, headRatedM: number, risePct: number}} pump
 */
export function centrifugalDpBar(pump, qM3s, rho) {
  const qRated = (parseFloat(pump.flowRatedLmin) || 100) / 60000;
  const hRated = parseFloat(pump.headRatedM) || 0;
  const rise = parseFloat(pump.risePct) || 20.0;
  const hShutoff = hRated * (1.0 + rise / 100.0);
  const c = qRated > 0 ? (hRated - hShutoff) / (qRated ** 2) : 0;
  return Math.max(0, rho * GRAVITY * (hShutoff + c * (qM3s ** 2))) / 100000;
}

/**
 * Positive-displacement pump: dP (bar) at flow `qM3s`; the lower of the displacement spring, the power
 * limit (VFD drive only) and the discharge limit (with 1% accumulation).
 * @param {{flowRatedLmin: number, motorPowerKw: number, efficiencyPct: number, fixedSpeed: boolean,
 *          maxDischargeBara: number, suctionPa: number}} pump
 */
export function volumetricDpBar(pump, qM3s) {
  const qRated = (parseFloat(pump.flowRatedLmin) || 100) / 60000;
  const powerW = (parseFloat(pump.motorPowerKw) || 5) * 1000;
  const eff = (parseFloat(pump.efficiencyPct) || 85) / 100;
  const stiffness = 10_000_000.0 / (0.01 * qRated);
  const dpDisplacement = Math.max(0, stiffness * (qRated - qM3s));
  const dpPower = pump.fixedSpeed ? Infinity : (powerW * eff) / Math.sqrt(qM3s ** 2 + 1e-10);
  const dpUnlimited = Math.min(dpDisplacement, dpPower);
  const maxDischargePa = (parseFloat(pump.maxDischargeBara) || 50) * 100000;
  const riseLimit = maxDischargePa - (pump.suctionPa || 101325);
  let dp = dpUnlimited;
  if (dpUnlimited > riseLimit) {
    const slope = (0.01 * maxDischargePa) / Math.max(qRated, 1e-9);
    const limitRatio = slope / stiffness;
    dp = riseLimit + limitRatio * (dpUnlimited - riseLimit);
  }
  return Math.max(0, dp) / 100000;
}

// =====================================================================
// Datasheet pump curve (Fritsch-Carlson PCHIP matching SciPy + 4-region tails)
// =====================================================================

function pchipEdgeSlope(h0, h1, m0, m1) {
  // Exact match to scipy.interpolate._cubic.PchipInterpolator._edge_case
  let d = ((2 * h0 + h1) * m0 - h0 * m1) / (h0 + h1);
  if (Math.sign(d) !== Math.sign(m0)) {
    d = 0;
  } else if (Math.sign(m0) !== Math.sign(m1) && Math.abs(d) > Math.abs(3 * m0)) {
    d = 3 * m0;
  }
  return d;
}

/**
 * Compute SciPy-compatible Fritsch-Carlson PCHIP nodal derivatives for strictly ascending `xs`.
 * @param {number[]} xs
 * @param {number[]} ys
 * @returns {number[]}
 */
export function fitPchipSlopes(xs, ys) {
  const n = xs.length;
  if (n < 2) return [0];
  if (n === 2) {
    const m0 = (ys[1] - ys[0]) / (xs[1] - xs[0]);
    return [m0, m0];
  }

  const hk = new Array(n - 1);
  const mk = new Array(n - 1);
  for (let k = 0; k < n - 1; k += 1) {
    hk[k] = xs[k + 1] - xs[k];
    mk[k] = (ys[k + 1] - ys[k]) / hk[k];
  }

  const d = new Array(n).fill(0);
  d[0] = pchipEdgeSlope(hk[0], hk[1], mk[0], mk[1]);
  d[n - 1] = pchipEdgeSlope(hk[n - 2], hk[n - 3], mk[n - 2], mk[n - 3]);

  for (let k = 1; k < n - 1; k += 1) {
    const mPrev = mk[k - 1];
    const mCurr = mk[k];
    if (mPrev === 0 || mCurr === 0 || Math.sign(mPrev) !== Math.sign(mCurr)) {
      d[k] = 0;
    } else {
      const w1 = 2 * hk[k] + hk[k - 1];
      const w2 = hk[k] + 2 * hk[k - 1];
      d[k] = (w1 + w2) / (w1 / mPrev + w2 / mCurr);
    }
  }
  return d;
}

function evalHermite(x0, x1, y0, y1, d0, d1, x) {
  const h = x1 - x0;
  const t = (x - x0) / h;
  const t2 = t * t;
  const t3 = t2 * t;
  const h00 = 2 * t3 - 3 * t2 + 1;
  const h10 = t3 - 2 * t2 + t;
  const h01 = -2 * t3 + 3 * t2;
  const h11 = t3 - t2;
  return h00 * y0 + h10 * h * d0 + h01 * y1 + h11 * h * d1;
}

function prepareCurve(pointsLminM) {
  if (!Array.isArray(pointsLminM) || pointsLminM.length < 3) return null;
  const pts = pointsLminM
    .map((p) => ({ q: Number(p?.flow_lmin) / 60000, h: Number(p?.head_m) }))
    .filter((p) => Number.isFinite(p.q) && Number.isFinite(p.h) && p.q >= 0 && p.h >= 0)
    .sort((a, b) => a.q - b.q);
  if (pts.length < 3) return null;
  for (let i = 0; i < pts.length - 1; i += 1) {
    if (pts[i + 1].q - pts[i].q <= 0) return null;
  }

  const q = pts.map((p) => p.q);
  const h = pts.map((p) => p.h);
  const n = q.length;
  const slopes = fitPchipSlopes(q, h);

  const qMin = q[0];
  const hMin = h[0];
  const sMin = slopes[0];
  const qMax = q[n - 1];
  const hMax = h[n - 1];
  const sMax = slopes[n - 1];
  const hPeak = Math.max(...h);

  let hShutoff;
  let sZero;
  if (qMin === 0) {
    hShutoff = hMin;
    sZero = sMin;
  } else if (sMin <= 0) {
    hShutoff = hMin - 0.5 * sMin * qMin;
    sZero = 0;
  } else {
    hShutoff = hMin - sMin * qMin;
    sZero = sMin;
  }

  const kTail = sMax === 0 ? Math.max((hPeak - hMax) / (qMax * qMax), 1e-6) : 0;

  const evalForwardOrInside = (qVal) => {
    if (qVal < qMin) {
      if (sMin <= 0) return hMin + (sMin / (2 * qMin)) * (qVal * qVal - qMin * qMin);
      return hMin + sMin * (qVal - qMin);
    }
    if (qVal <= qMax) {
      let lo = 0;
      let hi = n - 2;
      while (lo <= hi) {
        const mid = (lo + hi) >> 1;
        if (qVal < q[mid]) hi = mid - 1;
        else if (qVal > q[mid + 1]) lo = mid + 1;
        else {
          lo = mid;
          break;
        }
      }
      const idx = Math.max(0, Math.min(n - 2, lo));
      return evalHermite(q[idx], q[idx + 1], h[idx], h[idx + 1], slopes[idx], slopes[idx + 1], qVal);
    }
    const dq = qVal - qMax;
    return hMax + sMax * dq - kTail * dq * dq;
  };

  const flowRated = 0.75 * qMax;
  const headRated = Math.max(1e-3, evalForwardOrInside(flowRated));
  const kRev = Math.max((hPeak - hMax) / (qMax * qMax), (0.2 * headRated) / (flowRated * flowRated));

  return {
    q, h, slopes, n, qMin, hMin, sMin, qMax, hMax, sMax, hShutoff, sZero, kTail, kRev, evalForwardOrInside,
  };
}

/**
 * Evaluate the datasheet centrifugal pump head (m) at flow `qM3s`.
 * Mirrors `backend/simulation/equipment/centrifugal_pump.py` across all 4 regions.
 * @param {Array<{flow_lmin: number, head_m: number}>} pointsLminM
 * @param {number} qM3s
 * @returns {number}
 */
export function centrifugalCurveHeadM(pointsLminM, qM3s) {
  const c = prepareCurve(pointsLminM);
  if (!c) return 0;
  if (qM3s < 0) {
    return c.hShutoff + c.sZero * qM3s + c.kRev * qM3s * qM3s;
  }
  return c.evalForwardOrInside(qM3s);
}

/**
 * Evaluate the datasheet centrifugal pump ΔP (bar) at flow `qM3s` and density `rho` (kg/m³).
 * Clamped to >= 0 bar to match `centrifugalDpBar`.
 * @param {Array<{flow_lmin: number, head_m: number}>} pointsLminM
 * @param {number} qM3s
 * @param {number} rho
 * @returns {number}
 */
export function centrifugalCurveDpBar(pointsLminM, qM3s, rho) {
  const h = centrifugalCurveHeadM(pointsLminM, qM3s);
  return Math.max(0, rho * GRAVITY * h) / 100000;
}

/**
 * Validate datasheet pump curve points (canonical `[{ flow_lmin, head_m }, ...]`).
 * Returns `{ errors: string[], warnings: string[] }`.
 */
export function validatePumpCurvePoints(pointsLminM) {
  const errors = [];
  const warnings = [];

  if (!Array.isArray(pointsLminM) || pointsLminM.length < 3) {
    errors.push('At least 3 datasheet curve points are required.');
    return { errors, warnings };
  }
  if (pointsLminM.length > 50) {
    errors.push('At most 50 datasheet curve points are allowed.');
    return { errors, warnings };
  }

  for (let i = 0; i < pointsLminM.length; i += 1) {
    const p = pointsLminM[i];
    const q = Number(p?.flow_lmin);
    const h = Number(p?.head_m);
    if (p?.flow_lmin === '' || p?.flow_lmin === null || p?.flow_lmin === undefined ||
        p?.head_m === '' || p?.head_m === null || p?.head_m === undefined ||
        !Number.isFinite(q) || !Number.isFinite(h)) {
      errors.push(`Point ${i + 1} must have valid numeric flow and head values.`);
      return { errors, warnings };
    }
    if (q < 0 || h < 0) {
      errors.push(`Point ${i + 1}: flow and head must not be negative.`);
      return { errors, warnings };
    }
  }

  const sorted = pointsLminM
    .map((p) => ({ q: Number(p.flow_lmin), h: Number(p.head_m) }))
    .sort((a, b) => a.q - b.q);

  for (let i = 0; i < sorted.length - 1; i += 1) {
    if (Math.abs(sorted[i + 1].q - sorted[i].q) <= 1e-9) {
      errors.push('Duplicate flow values are not allowed. Each point must have a unique flow.');
      return { errors, warnings };
    }
  }

  const heads = sorted.map((p) => p.h);
  const maxHead = Math.max(...heads);
  if (maxHead <= 0) {
    errors.push('At least one point must have a positive head.');
    return { errors, warnings };
  }

  const lastHead = heads[heads.length - 1];
  const secondLastHead = heads[heads.length - 2];
  const hasRisingTailError = lastHead >= maxHead || secondLastHead < lastHead;
  if (hasRisingTailError) {
    errors.push('Curve must trend downward at the highest flows (last head must be below the peak head and not rise above the previous point).');
  }

  // Check extrapolated shutoff head
  const c = prepareCurve(pointsLminM);
  if (c && c.hShutoff <= 0) {
    errors.push('Extrapolated shutoff head at zero flow must be positive.');
  }

  // Drooping curve warning (head rises between consecutive points) — only when tail check passes
  if (!hasRisingTailError) {
    for (let i = 0; i < sorted.length - 1; i += 1) {
      if (sorted[i + 1].h > sorted[i].h) {
        warnings.push('Head rises with flow near shutoff — drooping curve may have multiple operating points.');
        break;
      }
    }
  }

  return { errors, warnings };
}
