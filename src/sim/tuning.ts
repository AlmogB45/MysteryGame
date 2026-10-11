/** All balance numbers in one place. See docs/SYSTEMS.md for meaning. */
export const TUNING = {
  start: { standing: 50, scrutiny: 0, money: 30, fatigue: 10, health: 80 },

  shift: {
    startMinute: 8 * 60,
    endMinute: 17 * 60,
    /** Real milliseconds per game minute at normal timer speed. */
    msPerGameMinute: 750,
    relaxedMultiplier: 1.5,
    freeWarningsPerDay: 2,
    /** Inspecting is cheap, as at a border booth: a check costs a minute, whatever it finds. */
    consistentCheckMinutes: 1,
    wrongAssertionMinutes: 1,
    findingMinutes: 1,
    questionMinutes: 2,
    noteMinutes: 4,
    queryMinutes: 6,
    restrictedQueryMinutes: 10,
  },

  standing: {
    correct: 2,
    citedFinding: 1,
    maxCitedPerCase: 2,
    wrong: -3,
    wrongAssertion: 0,
    quotaMissed: -5,
    perExtraCase: 1,
    bonusThreshold: 70,
  },

  rewards: {
    /** Crowns a grateful petitioner leaves (min, max). */
    tip: [1, 3] as [number, number],
    /** Bribe offers (min, max crowns). */
    bribe: [5, 14] as [number, number],
    /** A clean run of correct verdicts earns a small bonus every N in a row. */
    streakEvery: 5,
    streakBonus: 2,
  },

  pay: {
    perCorrect: 4,
    highStandingBonus: 3,
    wrongPenalty: 2,
  },

  costs: {
    rent: 10,
    coal: 5,
    rations: 5,
    medicine: 8,
    linctus: 5,
    choirDonation: 3,
    heronStampFromFisk: 40,
    cartBribe: 20,
  },

  scrutiny: {
    dailyDecay: 3,
    restrictedQuery: 3,
    qclassQuery: 4,
    unauthorizedClearance: 8,
    falsifiedLogRefund: 5,
    disobeyRefer: 4,
    pinCensored: 1,
    pocketDocument: 2,
    bribe: 5,
    thresholds: { cool: 25, greyCoat: 45, search: 65, warning: 85, max: 100 },
  },

  fatigue: {
    sleepRecovery: 45,
    coldSleepRecovery: 25,
    archiveVisit: 20,
    pinboardSession: 8,
    letterReading: 2,
    blurThreshold: 60,
    collapseThreshold: 90,
    collapseHealthLoss: 15,
    fastClockFactor: 0.9,
  },

  health: {
    cold: -10,
    hungry: -5,
    exhausted: -5,
    exhaustedThreshold: 80,
    medicine: 15,
    naturalRecovery: 2,
  },

  money: {
    debtFloor: -20,
    evictionDays: 3,
  },

  deduction: {
    batchSize: 3,
  },

  archive: {
    tubeMinHours: 2,
    tubeMaxHours: 6,
  },

  population: {
    householdsPerDistrict: {
      corrow: 150,
      saltmere: 120,
      kessmoor: 130,
      fennick: 110,
      hallow: 80,
      varrow: 100,
      ostrel: 240,
    } as Record<string, number>,
  },
} as const;
