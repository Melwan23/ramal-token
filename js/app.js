if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  });
}

// State UI lokal (tidak memengaruhi logika perhitungan / storage)
let activeTab = 'home';
let activePeriod = '7';

function formatTanggalIndo(date) {
  return date.toLocaleDateString('id-ID', {
    weekday: 'long',
    day: 'numeric',
    month: 'short'
  });
}

function formatRupiah(num) {
  return 'Rp ' + Math.round(num).toLocaleString('id-ID');
}

function formatWaktuPendek(ts) {
  const d = new Date(ts);
  return d.toLocaleDateString('id-ID', { day: 'numeric', month: 'short' }) +
    ' • ' +
    d.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
}

function getFilteredChartLogs(logs, pred, period) {
  if (!logs.length) return [];
  if (period === 'all') return logs;

  const days = parseInt(period, 10);
  if (!days || isNaN(days)) return pred.cycleLogs || logs;

  const latestTs = logs[logs.length - 1].timestamp;
  const cutoff = latestTs - days * MS_PER_DAY;
  const filtered = logs.filter((l) => l.timestamp >= cutoff);

  return filtered.length > 0 ? filtered : (pred.cycleLogs || logs);
}

function getSectionElements() {
  const heroCard = document.getElementById('hero-card');
  const btnCatat = document.getElementById('btn-open-catat');
  const canvas = document.getElementById('kwh-chart');
  const historyList = document.getElementById('history-list');

  return {
    mainEl: document.querySelector('main'),
    heroSection: heroCard ? heroCard.closest('section') : null,
    actionSection: btnCatat ? btnCatat.closest('section') : null,
    chartSection: canvas ? canvas.closest('section') : null,
    historySection: historyList ? historyList.closest('section') : null
  };
}

function updatePeriodButtonsUI() {
  document.querySelectorAll('button[data-period]').forEach((btn) => {
    const isActive = btn.dataset.period === activePeriod;
    btn.className = isActive
      ? 'px-2 py-1 rounded-lg bg-[#00E5FF]/15 text-[#00E5FF] transition'
      : 'px-2 py-1 rounded-lg text-[#94A3B8] hover:text-[#F8FAFC] transition';
  });
}

function updateNavButtonsUI(displayTab = activeTab) {
  document.querySelectorAll('nav button[data-tab]').forEach((btn) => {
    const isActive = btn.dataset.tab === displayTab;
    const label = btn.querySelector('span');
    btn.className = isActive
      ? 'flex flex-col items-center gap-1 text-[#00E5FF] transition'
      : 'flex flex-col items-center gap-1 text-[#94A3B8] hover:text-[#F8FAFC] transition';
    if (label) {
      label.className = isActive ? 'text-[10px] font-bold' : 'text-[10px] font-medium';
    }
  });
}

function renderStatsPanel(logs, pred, settings, mainEl) {
  let panel = document.getElementById('stats-summary-panel');
  if (activeTab !== 'stats') {
    if (panel) panel.classList.add('hidden');
    return;
  }

  if (!panel && mainEl) {
    panel = document.createElement('section');
    panel.id = 'stats-summary-panel';
    panel.className = 'space-y-3';
    mainEl.appendChild(panel);
  }
  if (!panel) return;

  panel.classList.remove('hidden');

  const topUpLogs = logs.filter((l) => l.isTopUp);
  const totalTopUpNominal = topUpLogs.reduce((sum, l) => sum + (Number(l.nominal) || 0), 0);
  const estMonthly = pred.costPerDay ? formatRupiah(pred.costPerDay * 30) : '-';
  const estDaily = pred.costPerDay ? formatRupiah(pred.costPerDay) : '-';

  let confidenceText = 'Kurang Data';
  let confidenceClass = 'text-[#94A3B8]';
  if (pred.confidence === 'high') {
    confidenceText = 'Tinggi';
    confidenceClass = 'text-[#00E676]';
  } else if (pred.confidence === 'low') {
    confidenceText = 'Estimasi Awal';
    confidenceClass = 'text-[#FFB300]';
  }

  const tariff = PLN_TARIFFS[settings.daya] || PLN_TARIFFS['900_nonsub'];

  panel.innerHTML = `
    <div class="grid grid-cols-2 gap-3">
      <div class="energy-card p-4">
        <p class="text-[11px] font-medium text-[#94A3B8]">Biaya Harian</p>
        <p class="text-base font-extrabold text-[#F8FAFC] mt-1 tabular-nums">${estDaily}</p>
        <p class="text-[10px] text-[#94A3B8] mt-0.5">Termasuk PPJ ${settings.ppjPercent}%</p>
      </div>
      <div class="energy-card p-4">
        <p class="text-[11px] font-medium text-[#94A3B8]">Proyeksi 30 Hari</p>
        <p class="text-base font-extrabold text-[#00E5FF] mt-1 tabular-nums">${estMonthly}</p>
        <p class="text-[10px] text-[#94A3B8] mt-0.5">${tariff.shortLabel}</p>
      </div>
      <div class="energy-card p-4">
        <p class="text-[11px] font-medium text-[#94A3B8]">Total Catatan</p>
        <p class="text-base font-extrabold text-[#F8FAFC] mt-1 tabular-nums">${logs.length}x</p>
        <p class="text-[10px] text-[#94A3B8] mt-0.5">${topUpLogs.length}x isi token</p>
      </div>
      <div class="energy-card p-4">
        <p class="text-[11px] font-medium text-[#94A3B8]">Akurasi Prediksi</p>
        <p class="text-base font-extrabold ${confidenceClass} mt-1">${confidenceText}</p>
        <p class="text-[10px] text-[#94A3B8] mt-0.5">${totalTopUpNominal > 0 ? formatRupiah(totalTopUpNominal) + ' tercatat' : 'Dari siklus aktif'}</p>
      </div>
    </div>
  `;
}

function applyTabLayout(logs) {
  const { heroSection, actionSection, chartSection, historySection } = getSectionElements();

  if (heroSection) heroSection.classList.toggle('hidden', activeTab === 'history');
  if (actionSection) actionSection.classList.toggle('hidden', activeTab !== 'home');
  if (chartSection) chartSection.classList.toggle('hidden', activeTab === 'history');
  if (historySection) historySection.classList.toggle('hidden', activeTab === 'stats');

  if (historySection) {
    const titleEl = historySection.querySelector('h3');
    const viewAllBtn = historySection.querySelector('button');
    if (titleEl) {
      titleEl.textContent = activeTab === 'history'
        ? `Semua Riwayat (${logs.length})`
        : 'Riwayat Terbaru';
    }
    if (viewAllBtn) {
      viewAllBtn.classList.toggle('hidden', activeTab === 'history');
    }
  }

  updateNavButtonsUI(activeTab);
}

function switchTab(tab) {
  if (tab === 'settings') {
    updateNavButtonsUI('settings');
    openSettingsModal(() => updateNavButtonsUI(activeTab));
    return;
  }

  activeTab = tab;
  renderApp();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function renderHeroCard(pred) {
  const heroCard = document.getElementById('hero-card');
  const statusBadge = document.getElementById('status-badge');
  const heroDate = document.getElementById('hero-date');
  const heroSub = document.getElementById('hero-sub');
  const heroKwh = document.getElementById('hero-kwh');
  const heroRate = document.getElementById('hero-rate');

  // Reset inline glow dan kelas dasar kartu gelap #131B2E
  heroCard.className = 'energy-card p-5 transition-all';
  heroCard.style.boxShadow = '0 0 28px rgba(0, 229, 255, 0.12)';
  heroCard.style.borderColor = '#1E293B';

  const badgeBase = 'text-[10px] font-bold px-2.5 py-1 rounded-full border';

  if (pred.status === 'danger') {
    heroCard.style.borderColor = 'rgba(255, 61, 87, 0.45)';
    heroCard.style.boxShadow = '0 0 28px rgba(255, 61, 87, 0.18)';
    if (statusBadge) {
      statusBadge.textContent = 'Kritis';
      statusBadge.className = `${badgeBase} bg-[#FF3D57]/15 text-[#FF3D57] border-[#FF3D57]/30`;
    }
    heroDate.className = 'text-2xl font-extrabold mt-2 text-[#FF3D57] tabular-nums';
  } else if (pred.status === 'warning') {
    heroCard.style.borderColor = 'rgba(255, 179, 0, 0.45)';
    heroCard.style.boxShadow = '0 0 28px rgba(255, 179, 0, 0.15)';
    if (statusBadge) {
      statusBadge.textContent = 'Waspada';
      statusBadge.className = `${badgeBase} bg-[#FFB300]/15 text-[#FFB300] border-[#FFB300]/30`;
    }
    heroDate.className = 'text-2xl font-extrabold mt-2 text-[#FFB300] tabular-nums';
  } else if (pred.status === 'safe') {
    heroCard.style.borderColor = 'rgba(0, 230, 118, 0.40)';
    heroCard.style.boxShadow = '0 0 28px rgba(0, 230, 118, 0.14)';
    if (statusBadge) {
      statusBadge.textContent = 'Aman';
      statusBadge.className = `${badgeBase} bg-[#00E676]/15 text-[#00E676] border-[#00E676]/30`;
    }
    heroDate.className = 'text-2xl font-extrabold mt-2 text-[#00E676] tabular-nums';
  } else if (pred.status === 'need_more') {
    heroCard.style.borderColor = 'rgba(0, 229, 255, 0.35)';
    if (statusBadge) {
      statusBadge.textContent = 'Belajar';
      statusBadge.className = `${badgeBase} bg-[#00E5FF]/10 text-[#00E5FF] border-[#00E5FF]/25`;
    }
    heroDate.className = 'text-2xl font-extrabold mt-2 text-[#F8FAFC] tabular-nums';
  } else {
    if (statusBadge) {
      statusBadge.textContent = 'Siap';
      statusBadge.className = `${badgeBase} bg-[#00E5FF]/10 text-[#00E5FF] border-[#00E5FF]/25`;
    }
    heroDate.className = 'text-2xl font-extrabold mt-2 text-[#F8FAFC] tabular-nums';
  }

  if (pred.status === 'empty') {
    heroDate.textContent = 'Belum ada data';
    heroSub.textContent = 'Catat sisa kWh di meteran pertamamu dulu.';
    heroKwh.textContent = '- kWh';
    heroRate.textContent = '- kWh/hari';
  } else if (pred.status === 'need_more') {
    heroDate.textContent = 'Masih belajar...';
    heroSub.textContent = 'Catat lagi minimal 3 jam kemudian agar prediksi aktif.';
    heroKwh.textContent = `${pred.latestKwh} kWh`;
    heroRate.textContent = 'Menghitung...';
  } else {
    if (pred.confidence === 'low') {
      const minD = Math.max(0, Math.floor(pred.daysLeft * 0.8));
      const maxD = Math.ceil(pred.daysLeft * 1.2);
      heroDate.textContent = `Sekitar ${minD}–${maxD} hari lagi`;
      heroSub.textContent = `Estimasi awal (${formatTanggalIndo(pred.runOutDate)}) • ± ${formatRupiah(pred.costPerDay)}/hari`;
    } else {
      heroDate.textContent = formatTanggalIndo(pred.runOutDate);
      heroSub.textContent = `Perkiraan ${pred.daysLeft} hari lagi • ± ${formatRupiah(pred.costPerDay)}/hari`;
    }
    heroKwh.textContent = `${pred.latestKwh} kWh`;
    heroRate.textContent = `${pred.ratePerDay} kWh/hari`;
  }
}

function renderApp() {
  const settings = getSettings();
  const tariff = PLN_TARIFFS[settings.daya] || PLN_TARIFFS['900_nonsub'];
  const logs = getLogs();
  const pred = computePrediction(logs, settings);
  const { mainEl } = getSectionElements();

  document.getElementById('label-daya').textContent = `${tariff.shortLabel} • PPJ ${settings.ppjPercent}%`;

  applyTabLayout(logs);
  renderHeroCard(pred);
  renderStatsPanel(logs, pred, settings, mainEl);
  updatePeriodButtonsUI();

  if (activeTab !== 'history') {
    const filteredLogs = getFilteredChartLogs(logs, pred, activePeriod);
    drawKwhChart('kwh-chart', { ...pred, cycleLogs: filteredLogs });
  }

  const listEl = document.getElementById('history-list');
  if (!logs.length) {
    listEl.innerHTML = `
      <li class="text-xs text-[#94A3B8] text-center py-6 energy-card border-dashed border-[#1E293B]">
        Belum ada catatan. Tekan tombol di atas untuk mulai!
      </li>`;
    return;
  }

  const latestFirst = [...logs].reverse();
  const visibleLogs = activeTab === 'history' ? latestFirst : latestFirst.slice(0, 15);

  listEl.innerHTML = visibleLogs.map((item) => {
    const topUpLabel = item.nominal > 0
      ? `Isi Rp ${(item.nominal / 1000).toFixed(0)}rb`
      : 'Isi Token';

    return `
      <li class="flex items-center justify-between p-3.5 rounded-2xl bg-[#131B2E] border border-[#1E293B] transition hover:border-[#38BDF8]/30">
        <div>
          <div class="flex items-center gap-2">
            <span class="font-bold text-[#F8FAFC] text-sm tabular-nums">${item.kwh} kWh</span>
            ${item.isTopUp
              ? `<span class="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#00E676]/15 text-[#00E676] border border-[#00E676]/25">${topUpLabel}</span>`
              : `<span class="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-[#00E5FF]/15 text-[#00E5FF] border border-[#00E5FF]/25">Catat</span>`
            }
          </div>
          <p class="text-[11px] text-[#94A3B8] mt-0.5 tabular-nums">${formatWaktuPendek(item.timestamp)}</p>
        </div>
        <div class="flex items-center gap-1">
          <button onclick="handleEditLog(${item.id})" class="text-xs text-[#00E5FF] hover:text-[#38BDF8] hover:bg-[#00E5FF]/10 px-2.5 py-1.5 rounded-lg font-semibold transition">
            Edit
          </button>
          <button onclick="handleDeleteLog(${item.id})" class="text-xs text-[#FF3D57] hover:bg-[#FF3D57]/10 px-2.5 py-1.5 rounded-lg font-semibold transition">
            Hapus
          </button>
        </div>
      </li>
    `;
  }).join('');
}

let activeModalOnClose = null;

function handleEditLog(id) {
  const target = getLogs().find((l) => l.id === id);
  if (!target) return;

  openModal(`
    <div class="flex items-center justify-between mb-4">
      <h3 class="text-lg font-extrabold text-[#F8FAFC]">Edit Catatan</h3>
      <button onclick="closeModal()" class="text-[#94A3B8] hover:text-[#F8FAFC] w-8 h-8 flex items-center justify-center rounded-lg hover:bg-[#1E293B]/60 text-xl font-bold transition">&times;</button>
    </div>
    <p class="text-xs text-[#94A3B8] mb-3">Ubah angka kWh jika sebelumnya salah ketik (bisa pakai koma, contoh: <strong class="text-[#F8FAFC]">45,7</strong>).</p>
    <input id="edit-kwh" type="text" inputmode="decimal" value="${String(target.kwh).replace('.', ',')}"
      class="w-full px-4 py-3.5 rounded-xl bg-[#0B0F19] border border-[#1E293B] focus:border-[#00E5FF] outline-none text-lg font-bold text-[#F8FAFC] tabular-nums mb-4 transition" />
    <button id="btn-save-edit" class="btn-cyan w-full py-3.5 rounded-xl font-bold text-sm transition active:scale-[0.98]">
      Simpan Perubahan
    </button>
  `);

  document.getElementById('btn-save-edit').addEventListener('click', () => {
    const val = parseDecimalInput(document.getElementById('edit-kwh').value);
    if (isNaN(val) || val < 0) return alert('Masukkan angka kWh yang valid.');
    updateLog(id, { kwh: val });
    closeModal();
    renderApp();
  });
}

function handleDeleteLog(id) {
  if (confirm('Hapus catatan ini?')) {
    deleteLog(id);
    renderApp();
  }
}

function openModal(contentHtml, onClose = null) {
  closeModal();
  activeModalOnClose = onClose;

  const wrapper = document.createElement('div');
  wrapper.id = 'active-modal';
  wrapper.className = 'fixed inset-0 z-50 flex items-end sm:items-center justify-center modal-backdrop';
  wrapper.innerHTML = `
    <div class="w-full max-w-md energy-card !rounded-t-3xl !rounded-b-none sm:!rounded-3xl p-5 shadow-2xl border border-[#1E293B] sheet-enter max-h-[90vh] overflow-y-auto">
      <div class="w-10 h-1 bg-[#1E293B] rounded-full mx-auto mb-4 sm:hidden"></div>
      ${contentHtml}
    </div>
  `;
  wrapper.addEventListener('click', (e) => {
    if (e.target === wrapper) closeModal();
  });
  document.body.appendChild(wrapper);
}

function closeModal() {
  const existing = document.getElementById('active-modal');
  if (existing) existing.remove();
  if (typeof activeModalOnClose === 'function') {
    const cb = activeModalOnClose;
    activeModalOnClose = null;
    cb();
  }
}

// Modal 1: Catat Sisa kWh (terima koma desimal)
document.getElementById('btn-open-catat').addEventListener('click', () => {
  const logs = getLogs();
  const lastKwh = logs.length ? String(logs[logs.length - 1].kwh).replace('.', ',') : '';

  openModal(`
    <div class="flex items-center justify-between mb-4">
      <h3 class="text-lg font-extrabold text-[#F8FAFC]">Catat Sisa kWh</h3>
      <button onclick="closeModal()" class="text-[#94A3B8] hover:text-[#F8FAFC] w-8 h-8 flex items-center justify-center rounded-lg hover:bg-[#1E293B]/60 text-xl font-bold transition">&times;</button>
    </div>
    <p class="text-xs text-[#94A3B8] mb-3">Ketik angka sisa kWh di meteran listrik sekarang (boleh pakai koma, misal <strong class="text-[#F8FAFC]">42,5</strong>).</p>
    <input id="input-kwh" type="text" inputmode="decimal"
      placeholder="Contoh: 42,5" value="${lastKwh}"
      class="w-full px-4 py-3.5 rounded-xl bg-[#0B0F19] border border-[#1E293B] focus:border-[#00E5FF] placeholder-[#94A3B8]/50 outline-none text-lg font-bold text-[#F8FAFC] tabular-nums mb-4 transition" />
    <button id="btn-save-catat" class="btn-cyan w-full py-3.5 rounded-xl font-bold text-sm transition active:scale-[0.98]">
      Simpan Catatan
    </button>
  `);

  document.getElementById('btn-save-catat').addEventListener('click', () => {
    const val = parseDecimalInput(document.getElementById('input-kwh').value);
    if (isNaN(val) || val < 0) return alert('Masukkan angka kWh yang valid.');

    let isTopUp = false;
    if (logs.length && val > logs[logs.length - 1].kwh) {
      isTopUp = confirm('Angka lebih besar dari catatan terakhir. Apakah ini setelah isi token baru?');
    }
    addLog({ kwh: val, isTopUp });
    closeModal();
    renderApp();
  });
});

// Modal 2: Isi Token
document.getElementById('btn-open-topup').addEventListener('click', () => {
  const settings = getSettings();
  const logs = getLogs();
  const lastKwh = logs.length ? logs[logs.length - 1].kwh : 0;

  const presetButtons = NOMINAL_PRESETS.map((n) => `
    <button type="button" data-nominal="${n}"
      class="preset-btn py-2.5 px-3 rounded-xl bg-[#0B0F19] border border-[#1E293B] font-bold text-sm text-[#F8FAFC] hover:border-[#00E676]/60 hover:bg-[#00E676]/10 hover:text-[#00E676] transition tabular-nums">
      Rp ${(n / 1000).toLocaleString('id-ID')} rb
    </button>
  `).join('');

  openModal(`
    <div class="flex items-center justify-between mb-4">
      <h3 class="text-lg font-extrabold text-[#F8FAFC]">Isi Token Listrik</h3>
      <button onclick="closeModal()" class="text-[#94A3B8] hover:text-[#F8FAFC] w-8 h-8 flex items-center justify-center rounded-lg hover:bg-[#1E293B]/60 text-xl font-bold transition">&times;</button>
    </div>
    <p class="text-xs text-[#94A3B8] mb-3">Pilih nominal token yang baru dibeli. Estimasi kWh dihitung otomatis berdasarkan golongan dayamu.</p>
    <div class="grid grid-cols-2 gap-2.5 mb-3">${presetButtons}</div>
    <input id="input-nominal" type="number" step="1000" min="10000" value="50000"
      class="w-full px-4 py-3 rounded-xl bg-[#0B0F19] border border-[#1E293B] focus:border-[#00E676] outline-none text-base font-bold text-[#F8FAFC] tabular-nums mb-3 transition" />
    <div id="topup-preview" class="p-3.5 rounded-xl bg-[#00E676]/10 border border-[#00E676]/25 text-xs text-[#F8FAFC] mb-4 font-medium leading-relaxed"></div>
    <button id="btn-save-topup" class="w-full py-3.5 rounded-xl bg-[#00E676] hover:brightness-110 text-[#0B0F19] font-bold text-sm transition active:scale-[0.98]" style="box-shadow: 0 4px 16px rgba(0, 230, 118, 0.22);">
      Tambahkan Token
    </button>
  `);

  const nominalInput = document.getElementById('input-nominal');
  const previewEl = document.getElementById('topup-preview');

  function syncPresetHighlight() {
    const val = String(parseFloat(nominalInput.value) || 0);
    document.querySelectorAll('.preset-btn').forEach((btn) => {
      const selected = btn.dataset.nominal === val;
      btn.className = selected
        ? 'preset-btn py-2.5 px-3 rounded-xl bg-[#00E676]/15 border border-[#00E676] font-bold text-sm text-[#00E676] transition tabular-nums'
        : 'preset-btn py-2.5 px-3 rounded-xl bg-[#0B0F19] border border-[#1E293B] font-bold text-sm text-[#F8FAFC] hover:border-[#00E676]/60 hover:bg-[#00E676]/10 hover:text-[#00E676] transition tabular-nums';
    });
  }

  function updatePreview() {
    const nom = parseFloat(nominalInput.value) || 0;
    const addedKwh = estimateKwhFromRupiah(nom, settings);
    const total = Number((lastKwh + addedKwh).toFixed(2));
    previewEl.innerHTML = `Perkiraan masuk: <strong class="text-[#00E676] tabular-nums">+${addedKwh} kWh</strong><br/>Total sisa menjadi: <strong class="text-[#F8FAFC] tabular-nums">${total} kWh</strong>`;
    syncPresetHighlight();
  }

  document.querySelectorAll('.preset-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      nominalInput.value = btn.dataset.nominal;
      updatePreview();
    });
  });
  nominalInput.addEventListener('input', updatePreview);
  updatePreview();

  document.getElementById('btn-save-topup').addEventListener('click', () => {
    const nom = parseFloat(nominalInput.value) || 0;
    if (nom < 5000) return alert('Nominal minimal Rp 5.000');
    const addedKwh = estimateKwhFromRupiah(nom, settings);
    addLog({ kwh: lastKwh + addedKwh, isTopUp: true, nominal: nom });
    closeModal();
    renderApp();
  });
});

// Modal 3: Pengaturan + Export / Import JSON
function openSettingsModal(onClose = null) {
  const s = getSettings();
  const options = Object.entries(PLN_TARIFFS).map(([key, info]) => `
    <label class="daya-option flex items-start gap-3 p-3 rounded-xl border cursor-pointer transition ${s.daya === key ? 'border-[#00E5FF] bg-[#00E5FF]/10' : 'border-[#1E293B] bg-[#0B0F19] hover:border-[#38BDF8]/40'}">
      <input type="radio" name="daya" value="${key}" ${s.daya === key ? 'checked' : ''} class="mt-1 accent-[#00E5FF]" />
      <div>
        <div class="text-sm font-bold text-[#F8FAFC]">${info.label}</div>
        <div class="text-[11px] text-[#94A3B8]">${info.hint} • Rp ${info.pricePerKwh}/kWh</div>
      </div>
    </label>
  `).join('');

  openModal(`
    <div class="flex items-center justify-between mb-4">
      <h3 class="text-lg font-extrabold text-[#F8FAFC]">Pengaturan</h3>
      <button onclick="closeModal()" class="text-[#94A3B8] hover:text-[#F8FAFC] w-8 h-8 flex items-center justify-center rounded-lg hover:bg-[#1E293B]/60 text-xl font-bold transition">&times;</button>
    </div>
    <div class="space-y-2 mb-4">${options}</div>
    <div class="grid grid-cols-2 gap-3 mb-4">
      <div>
        <label class="block text-[11px] font-bold text-[#94A3B8] mb-1.5">PPJ Daerah (%)</label>
        <input id="input-ppj" type="number" min="0" max="15" step="0.5" value="${s.ppjPercent}"
          class="w-full px-3 py-2.5 rounded-xl bg-[#0B0F19] border border-[#1E293B] focus:border-[#00E5FF] text-[#F8FAFC] text-sm font-bold tabular-nums outline-none transition" />
      </div>
      <div>
        <label class="block text-[11px] font-bold text-[#94A3B8] mb-1.5">Admin Konter (Rp)</label>
        <input id="input-admin" type="number" min="0" step="500" value="${s.adminFee}"
          class="w-full px-3 py-2.5 rounded-xl bg-[#0B0F19] border border-[#1E293B] focus:border-[#00E5FF] text-[#F8FAFC] text-sm font-bold tabular-nums outline-none transition" />
      </div>
    </div>
    <button id="btn-save-settings" class="btn-cyan w-full py-3.5 rounded-xl font-bold text-sm transition active:scale-[0.98] mb-4">
      Simpan Pengaturan
    </button>

    <div class="pt-4 border-t border-[#1E293B] space-y-2.5">
      <p class="text-[11px] font-bold text-[#94A3B8] uppercase tracking-wider">Backup & Data</p>
      <div class="grid grid-cols-2 gap-2.5">
        <button id="btn-export-json" class="py-2.5 px-3 rounded-xl bg-[#0B0F19] border border-[#1E293B] text-xs font-bold text-[#F8FAFC] hover:border-[#00E5FF]/50 hover:text-[#00E5FF] transition">
          Export JSON
        </button>
        <label class="py-2.5 px-3 rounded-xl bg-[#0B0F19] border border-[#1E293B] text-xs font-bold text-[#F8FAFC] hover:border-[#00E5FF]/50 hover:text-[#00E5FF] text-center cursor-pointer transition">
          Import JSON
          <input id="input-import-json" type="file" accept=".json" class="hidden" />
        </label>
      </div>
    </div>
  `, onClose);

  // Perbarui highlight kartu golongan daya saat dipilih
  document.querySelectorAll('input[name="daya"]').forEach((radio) => {
    radio.addEventListener('change', () => {
      document.querySelectorAll('.daya-option').forEach((label) => {
        const input = label.querySelector('input[name="daya"]');
        const checked = input && input.checked;
        label.className = `daya-option flex items-start gap-3 p-3 rounded-xl border cursor-pointer transition ${checked ? 'border-[#00E5FF] bg-[#00E5FF]/10' : 'border-[#1E293B] bg-[#0B0F19] hover:border-[#38BDF8]/40'}`;
      });
    });
  });

  document.getElementById('btn-save-settings').addEventListener('click', () => {
    const selectedDaya = document.querySelector('input[name="daya"]:checked').value;
    saveSettings({
      daya: selectedDaya,
      ppjPercent: parseFloat(document.getElementById('input-ppj').value) || 0,
      adminFee: parseFloat(document.getElementById('input-admin').value) || 0
    });
    closeModal();
    renderApp();
  });

  // Export JSON
  document.getElementById('btn-export-json').addEventListener('click', () => {
    const data = {
      settings: getSettings(),
      logs: getLogs(),
      exportedAt: new Date().toISOString()
    };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ramal-token-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  });

  // Import JSON
  document.getElementById('input-import-json').addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(reader.result);
        if (parsed.settings) saveSettings(parsed.settings);
        if (Array.isArray(parsed.logs)) {
          localStorage.setItem(STORAGE_KEYS.LOGS, JSON.stringify(parsed.logs));
        }
        alert('Backup berhasil dipulihkan!');
        closeModal();
        renderApp();
      } catch {
        alert('File backup tidak valid.');
      }
    };
    reader.readAsText(file);
  });
}

document.getElementById('btn-settings').addEventListener('click', () => {
  openSettingsModal(() => updateNavButtonsUI(activeTab));
});

// Filter periode grafik (7H / 30H / Semua)
document.querySelectorAll('button[data-period]').forEach((btn) => {
  btn.addEventListener('click', () => {
    activePeriod = btn.dataset.period;
    renderApp();
  });
});

// Bottom Navigation (Beranda / Statistik / Riwayat / Pengaturan)
document.querySelectorAll('nav button[data-tab]').forEach((btn) => {
  btn.addEventListener('click', () => {
    switchTab(btn.dataset.tab);
  });
});

// Tombol "Lihat Semua →" di section riwayat
const initialSections = getSectionElements();
if (initialSections.historySection) {
  const viewAllBtn = initialSections.historySection.querySelector('button');
  if (viewAllBtn) {
    viewAllBtn.addEventListener('click', () => switchTab('history'));
  }
}

window.addEventListener('resize', renderApp);
renderApp();
