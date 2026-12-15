/** All balance numbers in one place. See docs/SYSTEMS.md for meaning. */
export const TUNING = {
  start: { standing: 50, scrutiny: 0, money: 30, fatigue: 10, health: 80 },

  shift: {
    startMinute: 8 * 60,
    /** Round 14: the bell at half past four (was five): a shorter day that flows better. */
    endMinute: 16 * 60 + 30,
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
  /** Round 16: taking liberties. */
  round16: {
    /** Opening a sealed letter in the Deputy Registrar's tray. */
    trayLetterScrutiny: 3,
  },

  /** Round 17 (D-089): trouble at the window (src/sim/story/incidents.ts). */
  /** Round 18 (docs/ROUND18.md §3, D-093): the share of generated permit cases a notice in force is about. */
  round18: { noticeFocus: 0.4, noticeFault: 0.35 },
  round17: {
    incidentsPerShift: 2,
    /** Per refusal (or per old person, for a faint): the chance it comes to more than words. */
    chance: { gun: 0.03, faint: 0.07, snatch: 0.3, ink: 0.08, fist: 0.12, tear: 0.08, sitdown: 0.08 },
    /** What each way of ending it costs: meters, and minutes off the shift. */
    incident: {
      gun: { 'shutter-alarm': { fatigue: 8, standing: 1, minutes: 8 }, shutter: { fatigue: 10, minutes: 4 }, alarm: { fatigue: 14, minutes: 8 }, none: { fatigue: 18, standing: -1, scrutiny: 2, minutes: 10 } },
      ink: { wipe: { minutes: 2 }, none: {} },
      fist: { none: { fatigue: 3 } },
      tear: { none: { fatigue: 1 } },
      snatch: { alarm: { standing: 1, minutes: 3 }, none: { scrutiny: 2 } },
      faint: { alarm: { standing: 1, minutes: 4 }, none: { standing: -1, minutes: 10 } },
      sitdown: { alarm: { minutes: 4 }, wait: { minutes: 20 } },
    } as Record<string, Record<string, { fatigue?: number; standing?: number; scrutiny?: number; minutes?: number }>>,
  },


  days: {
    /** Scripted quotas and procedural counts are scaled by this (fewer, deeper cases). */
    caseFactor: 0.6,
    minQuota: 3,
    /** Round 14: four at most (was five). */
    maxQuota: 4,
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

  /**
   * Round 11 (docs/ROUND11.md): the flat and the street. Breakfast at the stove and tea at the kiosk take
   * the edge off fatigue (which blurs papers and hurries the clock at the desk); each once a morning.
   */
  round11: {
    breakfast: { cost: 1, fatigue: -6, health: 1 },
    teaAtHome: { fatigue: -2 },
    kioskTea: { cost: 1, fatigue: -4 },
  },

  /** Round 9's day mechanics (docs/ROUND9.md §2). */
  round9: {
    /** The generator starts (power cut); Oske goes back in (watched). */
    noon: 12 * 60,
    /** Mr Fell's par: a two-paper case, more per extra paper, more for a story's set piece. */
    parBase: 13,
    parPerPaper: 3,
    parStory: 8,
    fellCrosses: 3,
    fellScrutiny: 3,
    fellCleanStanding: 2,
    /** Mr Fell's hatch on the pocket day: open this many minutes in every so many. */
    hatchEvery: 30,
    hatchOpen: 7,
    pocketCaught: 8,
  },

  /** The Customs House after hours (Round 9, docs/ROUND9.md §3). */
  night: {
    fatigue: 8,
    /** Found by Arno (the first time; again), and by the grey coat. */
    caught: 5,
    caughtAgain: 9,
    caughtAshe: 16,
    /** From day 24, the grey coat may walk the round himself above this much Scrutiny. */
    asheScrutiny: 40,
    /** Lifting the Heron stamp from the strongroom by night instead of from Oske's drawer by day. */
    heronStampScrutiny: 3,
    /** Minutes with Brannock in the archive. */
    archiveMinutes: 12,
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

  /**
   * Petitioners with a story of their own (Round 8): how many a day, and the mix of tones by act — the
   * first week mostly mundane and comic, the story's share growing as it does.
   */
  vignettes: {
    perDay: { first: 1, act1: 2, later: 3 },
    tones: {
      1: { mundane: 45, comic: 35, tragic: 14, lore: 6 },
      2: { mundane: 30, comic: 25, tragic: 28, lore: 17 },
      3: { mundane: 20, comic: 20, tragic: 28, lore: 32 },
      4: { mundane: 14, comic: 14, tragic: 32, lore: 40 },
      5: { mundane: 10, comic: 15, tragic: 30, lore: 45 },
    } as Record<number, Record<'mundane' | 'comic' | 'tragic' | 'lore', number>>,
  },

  fatigue: {
    sleepRecovery: 45,
    coldSleepRecovery: 25,
    archiveVisit: 20,
    // The board is the evening itself now (Round 8): an evening at it costs nothing extra.
    pinboardSession: 0,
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
