/**
 * Accessibility debts that are known, reported to the owners of the code and not yet fixed. A violation
 * listed here does not fail the suite; it is attached to the test as an annotation instead, so the
 * report keeps showing it. Anything not listed fails. Delete an entry when its fix lands: the list is
 * meant to become empty.
 *
 * Contrast findings are matched by the foreground colour axe measured, which identifies the token.
 */
export interface KnownIssue {
  rule: string;
  /** For `color-contrast`: the foreground colours (hex, lower case) this entry covers. */
  foreground?: string[];
  /** For other rules: what the failing node's own HTML looks like. */
  html?: RegExp;
  owner: string;
  reason: string;
}

export const KNOWN_ISSUES: KnownIssue[] = [];
