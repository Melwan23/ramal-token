if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  });
}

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

function renderApp() {
  const settings = getSettings();
  const tariff = PLN_TARIFFS[settings.daya] || PLN_TARIFFS['900_nonsub'];
  const logs = getLogs();
  const pred = computePrediction(logs, settings);

  document.getElementById('label-daya').textContent = `${tariff.shortLabel} • PPJ ${settings.ppjPercent}%`;

  const heroCard = document.getElementById('hero-card');
  const heroDate = document.getElementById('hero-date');
  const heroSub = document.getElementById('hero-sub');
  const heroKwh = document.getElementById('hero-kwh');
  const heroRate = document.getElementById('hero-rate');

  heroCard.className = 'rounded-2xl p-5 text-white shadow-sm transition-colors';
  if (pred.status === 'danger') heroCard.classList.add('bg-rose-600');
  else if (pred.status === 'warning') heroCard.classList.add('bg-amber-500');
  else if (pred.status === 'safe') heroCard.classList.add('bg-emerald-600');
  else heroCard.classList.add('bg-sky-600');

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

  drawKwhChart('kwh-chart', pred);

  const listEl = document.getElementById('history-list');
  if (!logs.length) {
    listEl.innerHTML = `
      <li class="text-xs text-slate-400 text-center py-6 bg-slate-50 rounded-xl border border-dashed border-slate-200">
        Belum ada catatan. Tekan tombol di atas untuk mulai!
      </li>`;
    return;
  }

  const latestFirst = [...logs].reverse().slice(0, 15);
  listEl.innerHTML = latestFirst.map((item) => `
    <li class="flex items-center justify-between p-3.5 rounded-xl bg-slate-50 border border-slate-100">
      <div>
        <div class="flex items-center gap-2">
          <span class="font-bold text-slate-800 text-sm">${item.kwh} kWh</span>
          ${item.isTopUp
            ? `<span class="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700">Isi Rp ${(item.nominal / 1000).toFixed(0)}rb</span>`
            : `<span class="text-[10px] font-medium px-2 py-0.5 rounded-full bg-sky-100 text-sky-700">Catat</span>`
          }
        </div>
        <p class="text-[11px] text-slate-400 mt-0.5">${formatWaktuPendek(item.timestamp)}</p>
      </div>
      <div class="flex items-center gap-1">
        <button onclick="handleEditLog(${item.id})" class="text-xs text-sky-600 hover:bg-sky-50 px-2 py-1.5 rounded-lg font-medium transition">
          Edit
        </button>
        <button onclick="handleDeleteLog(${item.id})" class="text-xs text-rose-500 hover:bg-rose-50 px-2 py-1.5 rounded-lg font-medium transition">
          Hapus
        </button>
      </div>
    </li>
  `).join('');
}

function handleEditLog(id) {
  const target = getLogs().find((l) => l.id === id);
  if (!target) return;

  openModal(`
    <div class="flex items-center justify-between mb-4">
      <h3 class="text-lg font-extrabold text-slate-800">Edit Catatan</h3>
      <button onclick="closeModal()" class="text-slate-400 hover:text-slate-600 text-xl font-bold">&times;</button>
    </div>
    <p class="text-xs text-slate-500 mb-3">Ubah angka kWh jika sebelumnya salah ketik (bisa pakai koma, contoh: 45,7).</p>
    <input id="edit-kwh" type="text" inputmode="decimal" value="${String(target.kwh).replace('.', ',')}"
      class="w-full px-4 py-3.5 rounded-xl border border-slate-200 focus:border-sky-500 outline-none text-lg font-bold text-slate-800 mb-4" />
    <button id="btn-save-edit" class="w-full py-3.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white font-bold text-sm transition">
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

function openModal(contentHtml) {
  closeModal();
  const wrapper = document.createElement('div');
  wrapper.id = 'active-modal';
  wrapper.className = 'fixed inset-0 z-50 flex items-end sm:items-center justify-center modal-backdrop';
  wrapper.innerHTML = `
    <div class="w-full max-w-md bg-white rounded-t-3xl sm:rounded-3xl p-5 shadow-xl sheet-enter max-h-[90vh] overflow-y-auto">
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
}

// Modal 1: Catat Sisa kWh (terima koma desimal)
document.getElementById('btn-open-catat').addEventListener('click', () => {
  const logs = getLogs();
  const lastKwh = logs.length ? String(logs[logs.length - 1].kwh).replace('.', ',') : '';

  openModal(`
    <div class="flex items-center justify-between mb-4">
      <h3 class="text-lg font-extrabold text-slate-800">Catat Sisa kWh</h3>
      <button onclick="closeModal()" class="text-slate-400 hover:text-slate-600 text-xl font-bold">&times;</button>
    </div>
    <p class="text-xs text-slate-500 mb-3">Ketik angka sisa kWh di meteran listrik sekarang (boleh pakai koma, misal <strong>42,5</strong>).</p>
    <input id="input-kwh" type="text" inputmode="decimal"
      placeholder="Contoh: 42,5" value="${lastKwh}"
      class="w-full px-4 py-3.5 rounded-xl border border-slate-200 focus:border-sky-500 focus:ring-2 focus:ring-sky-100 outline-none text-lg font-bold text-slate-800 mb-4" />
    <button id="btn-save-catat" class="w-full py-3.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white font-bold text-sm transition">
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
      class="preset-btn py-2.5 px-3 rounded-xl border border-slate-200 font-bold text-sm text-slate-700 hover:border-emerald-500 hover:bg-emerald-50 transition">
      Rp ${(n / 1000).toLocaleString('id-ID')} rb
    </button>
  `).join('');

  openModal(`
    <div class="flex items-center justify-between mb-4">
      <h3 class="text-lg font-extrabold text-slate-800">Isi Token Listrik</h3>
      <button onclick="closeModal()" class="text-slate-400 hover:text-slate-600 text-xl font-bold">&times;</button>
    </div>
    <p class="text-xs text-slate-500 mb-3">Pilih nominal token yang baru dibeli. Estimasi kWh dihitung otomatis berdasarkan golongan dayamu.</p>
    <div class="grid grid-cols-2 gap-2.5 mb-3">${presetButtons}</div>
    <input id="input-nominal" type="number" step="1000" min="10000" value="50000"
      class="w-full px-4 py-3 rounded-xl border border-slate-200 focus:border-emerald-500 outline-none text-base font-bold text-slate-800 mb-3" />
    <div id="topup-preview" class="p-3 rounded-xl bg-emerald-50 border border-emerald-100 text-xs text-emerald-800 mb-4 font-medium"></div>
    <button id="btn-save-topup" class="w-full py-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm transition">
      Tambahkan Token
    </button>
  `);

  const nominalInput = document.getElementById('input-nominal');
  const previewEl = document.getElementById('topup-preview');

  function updatePreview() {
    const nom = parseFloat(nominalInput.value) || 0;
    const addedKwh = estimateKwhFromRupiah(nom, settings);
    const total = Number((lastKwh + addedKwh).toFixed(2));
    previewEl.innerHTML = `Perkiraan masuk: <strong>+${addedKwh} kWh</strong><br/>Total sisa menjadi: <strong>${total} kWh</strong>`;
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
document.getElementById('btn-settings').addEventListener('click', () => {
  const s = getSettings();
  const options = Object.entries(PLN_TARIFFS).map(([key, info]) => `
    <label class="flex items-start gap-3 p-3 rounded-xl border cursor-pointer ${s.daya === key ? 'border-sky-500 bg-sky-50' : 'border-slate-200'}">
      <input type="radio" name="daya" value="${key}" ${s.daya === key ? 'checked' : ''} class="mt-1 accent-sky-600" />
      <div>
        <div class="text-sm font-bold text-slate-800">${info.label}</div>
        <div class="text-[11px] text-slate-500">${info.hint} • Rp ${info.pricePerKwh}/kWh</div>
      </div>
    </label>
  `).join('');

  openModal(`
    <div class="flex items-center justify-between mb-4">
      <h3 class="text-lg font-extrabold text-slate-800">Pengaturan</h3>
      <button onclick="closeModal()" class="text-slate-400 hover:text-slate-600 text-xl font-bold">&times;</button>
    </div>
    <div class="space-y-2 mb-4">${options}</div>
    <div class="grid grid-cols-2 gap-3 mb-4">
      <div>
        <label class="block text-[11px] font-bold text-slate-600 mb-1">PPJ Daerah (%)</label>
        <input id="input-ppj" type="number" min="0" max="15" step="0.5" value="${s.ppjPercent}"
          class="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm font-bold" />
      </div>
      <div>
        <label class="block text-[11px] font-bold text-slate-600 mb-1">Admin Konter (Rp)</label>
        <input id="input-admin" type="number" min="0" step="500" value="${s.adminFee}"
          class="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm font-bold" />
      </div>
    </div>
    <button id="btn-save-settings" class="w-full py-3.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white font-bold text-sm transition mb-4">
      Simpan Pengaturan
    </button>

    <div class="pt-4 border-t border-slate-100 space-y-2">
      <p class="text-[11px] font-bold text-slate-500 uppercase tracking-wide">Backup & Data</p>
      <div class="grid grid-cols-2 gap-2">
        <button id="btn-export-json" class="py-2.5 px-3 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 hover:bg-slate-50">
          Export JSON
        </button>
        <label class="py-2.5 px-3 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 hover:bg-slate-50 text-center cursor-pointer">
          Import JSON
          <input id="input-import-json" type="file" accept=".json" class="hidden" />
        </label>
      </div>
    </div>
  `);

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
});

window.addEventListener('resize', renderApp);
renderApp();