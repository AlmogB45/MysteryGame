/**
 * Save migrations. `MIGRATIONS[n]` upgrades a state from version n to n+1.
 * Never edit an existing migration once released; add a new one and bump STATE_VERSION.
 *
 * Version 0 → 1 exists as the template for future steps: pre-release v0 saves lacked
 * `setbacks` and `feed.leaked`.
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
};
