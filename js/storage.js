const STORAGE_KEYS = {
  SETTINGS: 'rt_settings',
  LOGS: 'rt_logs'
};

function getSettings() {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.SETTINGS);
    return raw ? { ...DEFAULT_SETTINGS, ...JSON.parse(raw) } : { ...DEFAULT_SETTINGS };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

function saveSettings(settings) {
  localStorage.setItem(STORAGE_KEYS.SETTINGS, JSON.stringify(settings));
}

function getLogs() {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.LOGS);
    const logs = raw ? JSON.parse(raw) : [];
    return logs.sort((a, b) => a.timestamp - b.timestamp);
  } catch {
    return [];
  }
}

function addLog({ kwh, isTopUp = false, nominal = 0, timestamp = Date.now() }) {
  const logs = getLogs();
  const newEntry = {
    id: Date.now() + Math.floor(Math.random() * 1000),
    timestamp,
    kwh: Number(parseFloat(kwh).toFixed(2)),
    isTopUp,
    nominal: Number(nominal) || 0
  };
  logs.push(newEntry);
  localStorage.setItem(STORAGE_KEYS.LOGS, JSON.stringify(logs));
  return newEntry;
}

function updateLog(id, updatedFields) {
  const logs = getLogs().map((item) => {
    if (item.id === id) {
      return {
        ...item,
        ...updatedFields,
        kwh: Number(parseFloat(updatedFields.kwh ?? item.kwh).toFixed(2))
      };
    }
    return item;
  });
  localStorage.setItem(STORAGE_KEYS.LOGS, JSON.stringify(logs));
  return logs;
}

function deleteLog(id) {
  const logs = getLogs().filter((item) => item.id !== id);
  localStorage.setItem(STORAGE_KEYS.LOGS, JSON.stringify(logs));
  return logs;
}