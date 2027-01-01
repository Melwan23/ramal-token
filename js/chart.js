let chartState = {
  canvasId: null,
  prediction: null,
  points: [], // Menyimpan semua titik (riwayat + titik proyeksi 0 kWh)
  activeIndex: null,
  pad: { top: 22, right: 16, bottom: 26, left: 38 },
  toX: null,
  toY: null
};

const CHART_COLORS = {
  surface: '#131B2E',
  border: '#1E293B',
  cyan: '#00E5FF',
  cyanSoft: 'rgba(0, 229, 255, 0.16)',
  cyanFade: 'rgba(0, 229, 255, 0)',
  safe: '#00E676',
  warning: '#FFB300',
  danger: '#FF3D57',
  textMain: '#F8FAFC',
  textMuted: '#94A3B8',
  tooltipBg: 'rgba(19, 27, 46, 0.95)',
  crosshair: 'rgba(148, 163, 184, 0.55)'
};

function drawKwhChart(canvasId, prediction, activeIndex = null) {
  const canvas = document.getElementById(canvasId);
  if (!canvas) return;
  const ctx = canvas.getContext('2d');

  // Biar tajam di layar HP (DPR)
  const dpr = window.devicePixelRatio || 1;
  const rect = canvas.getBoundingClientRect();
  if (rect.width === 0 || rect.height === 0) return;

  canvas.width = rect.width * dpr;
  canvas.height = rect.height * dpr;
  ctx.scale(dpr, dpr);

  const W = rect.width;
  const H = rect.height;
  ctx.clearRect(0, 0, W, H);

  const { cycleLogs, runOutDate, latestKwh } = prediction;

  if (!cycleLogs || cycleLogs.length === 0) {
    ctx.fillStyle = CHART_COLORS.textMuted;
    ctx.font = '12px Plus Jakarta Sans, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('Grafik muncul setelah kamu mencatat sisa kWh', W / 2, H / 2);
    chartState.points = [];
    return;
  }

  const pad = { top: 22, right: 16, bottom: 26, left: 38 };
  const plotW = W - pad.left - pad.right;
  const plotH = H - pad.top - pad.bottom;

  const minT = cycleLogs[0].timestamp;
  const maxT = runOutDate
    ? runOutDate.getTime()
    : cycleLogs[cycleLogs.length - 1].timestamp + MS_PER_DAY;
  const spanT = Math.max(maxT - minT, MS_PER_DAY * 0.5);
  const maxKwh = Math.max(...cycleLogs.map((l) => l.kwh), latestKwh || 10) * 1.15;

  const toX = (t) => pad.left + ((t - minT) / spanT) * plotW;
  const toY = (kwh) => pad.top + plotH - (Math.max(0, kwh) / maxKwh) * plotH;

  const projectionColor = prediction.status === 'danger'
    ? CHART_COLORS.danger
    : CHART_COLORS.warning;

  // Simpan daftar titik untuk deteksi sentuhan / klik
  const points = cycleLogs.map((p) => ({
    x: toX(p.timestamp),
    y: toY(p.kwh),
    timestamp: p.timestamp,
    kwh: p.kwh,
    type: p.isTopUp ? 'Isi Token' : 'Catat'
  }));

  if (runOutDate) {
    points.push({
      x: toX(runOutDate.getTime()),
      y: toY(0),
      timestamp: runOutDate.getTime(),
      kwh: 0,
      type: 'Prediksi Habis'
    });
  }

  // Simpan state untuk event listener
  chartState = { canvasId, prediction, points, activeIndex, pad, toX, toY };
  bindChartEvents(canvas);

  // Grid horizontal tipis
  ctx.strokeStyle = CHART_COLORS.border;
  ctx.lineWidth = 1;
  ctx.fillStyle = CHART_COLORS.textMuted;
  ctx.font = '10px Plus Jakarta Sans, sans-serif';
  ctx.textAlign = 'right';

  [0, 0.5, 1].forEach((ratio) => {
    const val = maxKwh * ratio;
    const y = toY(val);
    ctx.beginPath();
    ctx.moveTo(pad.left, y);
    ctx.lineTo(W - pad.right, y);
    ctx.stroke();
    ctx.fillText(`${Math.round(val)}`, pad.left - 6, y + 3);
  });

  // Area gradient lembut di bawah garis riwayat
  if (cycleLogs.length > 1) {
    const firstX = toX(cycleLogs[0].timestamp);
    const lastX = toX(cycleLogs[cycleLogs.length - 1].timestamp);
    const grad = ctx.createLinearGradient(0, pad.top, 0, pad.top + plotH);
    grad.addColorStop(0, CHART_COLORS.cyanSoft);
    grad.addColorStop(1, CHART_COLORS.cyanFade);

    ctx.beginPath();
    cycleLogs.forEach((p, idx) => {
      const x = toX(p.timestamp);
      const y = toY(p.kwh);
      if (idx === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.lineTo(lastX, pad.top + plotH);
    ctx.lineTo(firstX, pad.top + plotH);
    ctx.closePath();
    ctx.fillStyle = grad;
    ctx.fill();
  }

  // Garis riwayat utama (cyan solid)
  ctx.beginPath();
  ctx.strokeStyle = CHART_COLORS.cyan;
  ctx.lineWidth = 2.5;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  cycleLogs.forEach((p, idx) => {
    const x = toX(p.timestamp);
    const y = toY(p.kwh);
    if (idx === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });
  ctx.stroke();

  // Garis proyeksi menuju 0 kWh (putus-putus)
  if (runOutDate) {
    const last = cycleLogs[cycleLogs.length - 1];
    ctx.save();
    ctx.setLineDash([5, 4]);
    ctx.strokeStyle = projectionColor;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(toX(last.timestamp), toY(last.kwh));
    ctx.lineTo(toX(runOutDate.getTime()), toY(0));
    ctx.stroke();
    ctx.restore();

    // Label tanggal habis di sumbu X
    const endX = toX(runOutDate.getTime());
    const endLabel = runOutDate.toLocaleDateString('id-ID', { day: 'numeric', month: 'short' });
    ctx.fillStyle = CHART_COLORS.textMuted;
    ctx.font = '10px Plus Jakarta Sans, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(endLabel, endX, H - 8);
  }

  // Label tanggal awal
  const startLabel = new Date(minT).toLocaleDateString('id-ID', { day: 'numeric', month: 'short' });
  ctx.fillStyle = CHART_COLORS.textMuted;
  ctx.font = '10px Plus Jakarta Sans, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(startLabel, pad.left, H - 8);

  // Gambar semua titik data
  points.forEach((pt, idx) => {
    const isActive = idx === activeIndex;
    let color = CHART_COLORS.cyan;
    if (pt.type === 'Isi Token') color = CHART_COLORS.safe;
    if (pt.type === 'Prediksi Habis') color = projectionColor;

    if (isActive) {
      // Crosshair vertikal
      ctx.save();
      ctx.setLineDash([3, 3]);
      ctx.strokeStyle = CHART_COLORS.crosshair;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(pt.x, pad.top);
      ctx.lineTo(pt.x, H - pad.bottom);
      ctx.stroke();
      ctx.restore();

      // Lingkaran halo
      ctx.fillStyle = color + '33';
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, 10, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, isActive ? 5 : 3.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = CHART_COLORS.surface;
    ctx.lineWidth = 1.6;
    ctx.stroke();
  });

  // Gambar kotak tooltip kalau ada titik yang aktif
  if (activeIndex !== null && points[activeIndex]) {
    drawTooltip(ctx, points[activeIndex], W);
  }
}

function drawTooltip(ctx, pt, W) {
  const d = new Date(pt.timestamp);
  const tgl = d.toLocaleDateString('id-ID', { day: 'numeric', month: 'short' });
  const jam = d.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });

  const line1 = `${pt.kwh} kWh • ${pt.type}`;
  const line2 = pt.type === 'Prediksi Habis' ? `${tgl} (Perkiraan)` : `${tgl}, ${jam}`;

  ctx.font = 'bold 11px Plus Jakarta Sans, sans-serif';
  const w1 = ctx.measureText(line1).width;
  ctx.font = '10px Plus Jakarta Sans, sans-serif';
  const w2 = ctx.measureText(line2).width;

  const boxW = Math.max(w1, w2) + 18;
  const boxH = 40;
  const boxR = 10;

  // Atur posisi agar tidak keluar dari pinggir layar grafik
  let bx = pt.x - boxW / 2;
  if (bx < 6) bx = 6;
  if (bx + boxW > W - 6) bx = W - boxW - 6;

  let by = pt.y - boxH - 12;
  if (by < 4) by = pt.y + 12; // Kalau terlalu atas, taruh di bawah titik

  // Background gelap dengan border tipis
  ctx.fillStyle = CHART_COLORS.tooltipBg;
  ctx.strokeStyle = CHART_COLORS.border;
  ctx.lineWidth = 1;
  ctx.beginPath();
  if (typeof ctx.roundRect === 'function') {
    ctx.roundRect(bx, by, boxW, boxH, boxR);
  } else {
    ctx.rect(bx, by, boxW, boxH);
  }
  ctx.fill();
  ctx.stroke();

  // Teks dalam tooltip
  ctx.textAlign = 'left';
  ctx.fillStyle = CHART_COLORS.textMain;
  ctx.font = 'bold 11px Plus Jakarta Sans, sans-serif';
  ctx.fillText(line1, bx + 9, by + 16);

  ctx.fillStyle = CHART_COLORS.textMuted;
  ctx.font = '10px Plus Jakarta Sans, sans-serif';
  ctx.fillText(line2, bx + 9, by + 30);
}

function findNearestPointIndex(clientX, canvas) {
  const rect = canvas.getBoundingClientRect();
  const x = clientX - rect.left;
  let nearestIdx = null;
  let minDist = Infinity;

  chartState.points.forEach((pt, idx) => {
    const dist = Math.abs(pt.x - x);
    if (dist < minDist) {
      minDist = dist;
      nearestIdx = idx;
    }
  });
  return minDist < 48 ? nearestIdx : null;
}

function bindChartEvents(canvas) {
  if (canvas.dataset.interactiveBound) return;
  canvas.dataset.interactiveBound = 'true';

  const handleMove = (clientX) => {
    if (!chartState.points.length) return;
    const idx = findNearestPointIndex(clientX, canvas);
    if (idx !== chartState.activeIndex) {
      drawKwhChart(chartState.canvasId, chartState.prediction, idx);
    }
  };

  // Mouse (laptop)
  canvas.addEventListener('mousemove', (e) => handleMove(e.clientX));
  canvas.addEventListener('click', (e) => handleMove(e.clientX));
  canvas.addEventListener('mouseleave', () => {
    if (chartState.activeIndex !== null) {
      drawKwhChart(chartState.canvasId, chartState.prediction, null);
    }
  });

  // Sentuh (HP)
  canvas.addEventListener('touchstart', (e) => {
    if (e.touches.length) handleMove(e.touches[0].clientX);
  }, { passive: true });
  canvas.addEventListener('touchmove', (e) => {
    if (e.touches.length) handleMove(e.touches[0].clientX);
  }, { passive: true });
}
