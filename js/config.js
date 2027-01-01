const PLN_TARIFFS = {
  '450_sub': {
    label: '450 VA (Subsidi)',
    shortLabel: '450 VA Sub',
    pricePerKwh: 415,
    hint: 'R1 / 450VA'
  },
  '900_sub': {
    label: '900 VA (Subsidi)',
    shortLabel: '900 VA Sub',
    pricePerKwh: 605,
    hint: 'R1 / 900VA (50 rb ≈ 70 kWh)'
  },
  '900_nonsub': {
    label: '900 VA (Non-Subsidi / RTM)',
    shortLabel: '900 VA Non-Sub',
    pricePerKwh: 1352,
    hint: 'R1M / 900VA (50 rb ≈ 33 kWh)'
  },
  '1300_2200': {
    label: '1.300 VA / 2.200 VA',
    shortLabel: '1.300 / 2.200 VA',
    pricePerKwh: 1444.7,
    hint: 'R1 / 1300VA (50 rb ≈ 31 kWh)'
  },
  '3500_plus': {
    label: '3.500 VA ke atas',
    shortLabel: '3.500 VA+',
    pricePerKwh: 1699.53,
    hint: 'R2 / R3 (50 rb ≈ 26 kWh)'
  }
};

const DEFAULT_SETTINGS = {
  daya: '900_nonsub',
  ppjPercent: 5,
  adminFee: 2500
};

const NOMINAL_PRESETS = [20000, 50000, 100000, 200000];