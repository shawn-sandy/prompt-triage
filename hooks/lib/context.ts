/** The auto-compact window Claude Code 2.1.334 and later default to on 1M models (compaction runs near 367K, after a 33K buffer). */
export const COMPACT_WINDOW = 400_000

/**
 * Whether the session auto-compacts at a 400K window: the breakdown's compaction window (`rawMaxTokens`) is exactly that, and
 * auto-compaction is on. The model's own window stays 1M, so the reported percent cannot say it; only the breakdown can.
 */
export const compactAt400k = (b?: { rawMaxTokens: number; isAutoCompactEnabled: boolean }): boolean =>
  b?.isAutoCompactEnabled === true && b.rawMaxTokens === COMPACT_WINDOW

/** The tokens as a whole percent of the window, or undefined before a first response reports any. */
export const windowShare = (tokens: number | undefined, window: number): number | undefined =>
  tokens === undefined ? undefined : Math.round((tokens / window) * 100)
