/**
 * Save migrations. `MIGRATIONS[n]` upgrades a state from version n to n+1.
 * Never edit an existing migration once released; add a new one and bump STATE_VERSION.
 *
 * Version 0 → 1 exists as the template for future steps: pre-release v0 saves lacked
 * `setbacks` and `feed.leaked`.
 * Version 1 → 2 (Playtest Round 2): the five old stamps became two powers and a tray; day records'
 * `stamp` names are mapped (APPROVE/SEAL → RECORD, AMEND/REJECT → CONTEST, REFER → TRAY); the journal
 * and unsent letters start empty. Tool unlock ids are unchanged (the lamp keys off magnifier/uv/carbon).
 */
type RawState = Record<string, unknown>;

export const MIGRATIONS: Record<number, (s: RawState) => RawState> = {
  0: (s) => {
    const feed = (s.feed as RawState | undefined) ?? {};
    return {
      ...s,
      setbacks: typeof s.setbacks === 'number' ? s.setbacks : 0,
      feed: { ...feed, leaked: Array.isArray(feed.leaked) ? feed.leaked : [] },
    };
  },
  1: (s) => {
    const map: Record<string, string> = { APPROVE: 'RECORD', SEAL: 'RECORD', AMEND: 'CONTEST', REJECT: 'CONTEST', REFER: 'TRAY' };
    const history = Array.isArray(s.history) ? (s.history as RawState[]) : [];
    return {
      ...s,
      history: history.map((d) => ({
        ...d,
        cases: (Array.isArray(d.cases) ? (d.cases as RawState[]) : []).map((c) => ({ ...c, stamp: map[String(c.stamp)] ?? c.stamp })),
      })),
      journal: Array.isArray(s.journal) ? s.journal : [],
      unsent: Array.isArray(s.unsent) ? s.unsent : [],
    };
  },
};
