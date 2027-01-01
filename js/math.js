const MS_PER_DAY = 1000 * 60 * 60 * 24;

/**
 * Mengubah input string (menerima koma maupun titik, misal "45,7") menjadi float
 */
function parseDecimalInput(raw) {
  if (typeof raw !== 'string') return parseFloat(raw);
  return parseFloat(raw.trim().replace(',', '.'));
}

/**
 * Rumus PPJ PLN: (nominal - admin) / (1 + PPJ/100) / tarif
 */
function estimateKwhFromRupiah(nominal, settings = getSettings()) {
  const tariff = PLN_TARIFFS[settings.daya] || PLN_TARIFFS['900_nonsub'];
  const afterAdmin = Math.max(0, nominal - (settings.adminFee || 0));
  const ppjDivisor = 1 + (settings.ppjPercent || 0) / 100;
  const kwh = afterAdmin / ppjDivisor / tariff.pricePerKwh;
  return Number(kwh.toFixed(2));
}

function getActiveCycleLogs(logs) {
  if (!logs.length) return [];
  let lastTopUpIndex = 0;
  for (let i = logs.length - 1; i >= 0; i--) {
    if (logs[i].isTopUp) {
      lastTopUpIndex = i;
      break;
    }
  }
  return logs.slice(lastTopUpIndex);
}

function calculateLinearRate(points) {
  if (points.length < 2) return null;

  const t0 = points[0].timestamp;
  const totalSpanDays = (points[points.length - 1].timestamp - t0) / MS_PER_DAY;
  // Abaikan jika rentang waktu terlalu singkat (< 3 jam)
  if (totalSpanDays < 0.125) return null;

  const xs = points.map((p) => (p.timestamp - t0) / MS_PER_DAY);
  const ys = points.map((p) => p.kwh);

  const n = xs.length;
  const sumX = xs.reduce((a, b) => a + b, 0);
  const sumY = ys.reduce((a, b) => a + b, 0);
  const sumXY = xs.reduce((acc, x, i) => acc + x * ys[i], 0);
  const sumX2 = xs.reduce((acc, x) => acc + x * x, 0);

  const denom = n * sumX2 - sumX * sumX;
  if (Math.abs(denom) < 1e-9) return null;

  const slope = (n * sumXY - sumX * sumY) / denom;
  const rate = -slope;

  return rate > 0.05 ? rate : null;
}

function computePrediction(logs, settings = getSettings()) {
  if (!logs.length) {
    return {
      status: 'empty',
      confidence: 'none',
      latestKwh: null,
      ratePerDay: null,
      costPerDay: null,
      daysLeft: null,
      runOutDate: null,
      cycleLogs: []
    };
  }

  const tariff = PLN_TARIFFS[settings.daya] || PLN_TARIFFS['900_nonsub'];
  const latest = logs[logs.length - 1];
  const cycleLogs = getActiveCycleLogs(logs);

  let ratePerDay = calculateLinearRate(cycleLogs);
  let confidence = cycleLogs.length >= 4 ? 'high' : cycleLogs.length >= 2 ? 'low' : 'none';

  // Fallback ke siklus sebelumnya jika baru saja isi token
  if (!ratePerDay && logs.length >= 2) {
    const prevSegments = [];
    for (let i = 1; i < logs.length; i++) {
      if (!logs[i].isTopUp) {
        const dt = (logs[i].timestamp - logs[i - 1].timestamp) / MS_PER_DAY;
        const dk = logs[i - 1].kwh - logs[i].kwh;
        if (dt >= 0.125 && dk > 0) prevSegments.push(dk / dt);
      }
    }
    if (prevSegments.length > 0) {
      ratePerDay = prevSegments.reduce((a, b) => a + b, 0) / prevSegments.length;
      confidence = prevSegments.length >= 3 ? 'high' : 'low';
    }
  }

  if (!ratePerDay) {
    return {
      status: 'need_more',
      confidence: 'none',
      latestKwh: latest.kwh,
      ratePerDay: null,
      costPerDay: null,
      daysLeft: null,
      runOutDate: null,
      cycleLogs
    };
  }

  const daysLeft = latest.kwh / ratePerDay;
  const runOutDate = new Date(latest.timestamp + daysLeft * MS_PER_DAY);
  const costPerDay = Math.round(ratePerDay * tariff.pricePerKwh * (1 + (settings.ppjPercent || 0) / 100));

  let status = 'safe';
  if (daysLeft < 3) status = 'danger';
  else if (daysLeft <= 7) status = 'warning';

  return {
    status,
    confidence,
    latestKwh: latest.kwh,
    ratePerDay: Number(ratePerDay.toFixed(2)),
    costPerDay,
    daysLeft: Number(daysLeft.toFixed(1)),
    runOutDate,
    cycleLogs
  };
}