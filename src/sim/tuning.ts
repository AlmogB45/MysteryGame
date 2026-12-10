/** All balance numbers in one place. See docs/SYSTEMS.md for meaning. */
export const TUNING = {
  start: { standing: 50, scrutiny: 0, money: 30, fatigue: 10, health: 80 },

  shift: {
    startMinute: 8 * 60,
    endMinute: 17 * 60,
    /** Real milliseconds per game minute at normal timer speed. */
    /** Round 2: a quarter slower — fewer, deeper cases need time to think. */
    msPerGameMinute: 940,
    relaxedMultiplier: 1.5,
    freeWarningsPerDay: 1,
    /** Round 7: while each new permit is being learned (days 1–4), a second wrong verdict is a warning too. */
    learningDays: 4,
    /** Inspecting is cheap, as at a border booth: a check costs a minute, whatever it finds. */
    consistentCheckMinutes: 1,
    wrongAssertionMinutes: 1,
    findingMinutes: 1,
    questionMinutes: 2,
    /** Pulling a thread between two things. */
    threadMinutes: 1,
    noteMinutes: 4,
    queryMinutes: 6,
    restrictedQueryMinutes: 10,
  },

  standing: {
    correct: 1,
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

  /** Stamping feel (docs/DESK_REDESIGN.md §8). */
  feel: {
    hitStopMs: 85,
    cameraDip: 3,
    /** Camera shake on a stamp's impact (ms, intensity); CONTESTED and the Heron Seal shake harder. */
    shakeMs: 130,
    shake: 0.0035,
    /** The carried stamp: a spring after the hand (stiffness, damping). Lower = heavier. */
    carrySpring: 380,
    carryDamping: 34,
  },

  days: {
    /** Scripted quotas and procedural counts are scaled by this (fewer, deeper cases). */
    caseFactor: 0.6,
    minQuota: 3,
    maxQuota: 5,
  },

  /** The two powers (docs/DESK_REDESIGN.md §4). */
  verdict: {
    full: 2,
    partial: 1,
    wrongReason: 0,
    /** A contest with no slip comes back. */
    bounce: -1,
    /** Oske's tray: always safe, never free. */
    trayMinutes: 6,
    trayUnneeded: -1,
    falseContestScrutiny: 3,
  },

  pay: {
    perCorrect: 4,
    /** A contest with the right field, value and source. */
    fullCorrection: 1,
    wrongReason: 2,
    highStandingBonus: 3,
    wrongPenalty: 2,
  },

  costs: {
    rent: 10,
    coal: 5,
    rations: 7,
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
    thresholds: { cool: 25, greyCoat: 35, search: 65, warning: 85, max: 100 },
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
