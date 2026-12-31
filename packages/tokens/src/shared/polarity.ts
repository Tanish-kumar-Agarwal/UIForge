/**
 * Clause- and double-negation-aware polarity helpers shared across Phase 09.1–09.5
 * (decision-gate, layout, and motion constraint extraction).
 *
 * Distinguishes genuine exclusions ("no animations", "disable animations",
 * "avoid 12-column grids") from double negations and permissive statements
 * ("do not disable animations", "not zero motion", "without animation limits",
 * "do not avoid 12-column grids").
 */

const CLAUSE_SPLIT_RE = /[.;!\n|]+|\b(?:but|however|whereas|while|although|yet)\b/i;

/** Leading negation phrases that invert an immediately following prohibition verb/term. */
const DOUBLE_NEG_PREFIX_RE =
  /\b(?:do\s+not|don'?t|never|avoid|cannot|can'?t|should\s+not|shouldn'?t|must\s+not|not)\s+(?:ever\s+)?(?:disable|remove|avoid|forbid|prohibit|ban|exclude|eliminate|suppress|skip|zero)\s*$/i;

const ZERO_MOTION_DIRECT_RE =
  /\b(?:zero[- ]motion|static\s+(?:ui|interface)\s+only|0ms\s+only|(?:animations?|motion)\s+(?:are|is)\s+(?:prohibited|forbidden|banned|disabled|not\s+allowed|disallowed))\b/gi;

const ZERO_MOTION_VERB_RE =
  /\b(no|never|avoid|disable|without|forbid|prohibit|ban|eliminate|suppress)\s+(?:any\s+|all\s+)?(animations?|motion)\b(?!\s+(?:limits?|constraints?|restrictions?|caps?|budgets?|delays?|settings?|controls?|preferences?|rules?|policies?|warnings?))/gi;

/**
 * Returns true if any clause actively requests zero-motion / prohibited animations
 * without being negated by a preceding double-negation or contrastive marker.
 */
export function detectZeroMotionIntent(corpus: string): boolean {
  const clauses = corpus.split(CLAUSE_SPLIT_RE);
  for (const raw of clauses) {
    const clause = raw.trim();
    if (!clause) continue;

    // 1. Check direct phrases like "zero motion", "static UI only", "animations are prohibited"
    for (const m of clause.matchAll(ZERO_MOTION_DIRECT_RE)) {
      const idx = m.index ?? 0;
      const before = clause.slice(Math.max(0, idx - 32), idx);
      // Reject "not zero motion", "never static UI only", "avoid zero motion"
      if (/\b(?:not|never|no|avoid|without|don'?t\s+(?:want|use|force))\s+$/i.test(before)) {
        continue;
      }
      return true;
    }

    // 2. Check "<negator> <animations|motion>" unless preceded by double negation
    //    or followed by a qualifier noun ("without animation limits").
    for (const m of clause.matchAll(ZERO_MOTION_VERB_RE)) {
      const idx = m.index ?? 0;
      const before = clause.slice(Math.max(0, idx - 32), idx);
      if (DOUBLE_NEG_PREFIX_RE.test(before)) continue;
      if (/\b(?:do\s+not|don'?t|never|not)\s+$/i.test(before)) continue;
      return true;
    }
  }
  return false;
}

/**
 * Returns true when a clause actively excludes `subjectPattern` (e.g. "no 12-column grid",
 * "avoid full-bleed") while rejecting double negations ("do not avoid 12-column grids",
 * "do not forbid full-bleed") and negated noun modifiers ("without full-bleed restrictions").
 */
export function hasActiveExclusion(corpus: string, subjectPattern: RegExp): boolean {
  const negVerbs =
    /\b(?:no|never|avoid|exclude|forbid|prohibit|ban|without|do\s+not(?:\s+use)?|don'?t(?:\s+use)?)\b/gi;
  const clauses = corpus.split(CLAUSE_SPLIT_RE);

  for (const raw of clauses) {
    const clause = raw.trim();
    if (!clause) continue;

    for (const m of clause.matchAll(negVerbs)) {
      const idx = m.index ?? 0;
      const negWord = m[0];
      const before = clause.slice(Math.max(0, idx - 32), idx);
      const after = clause.slice(idx + negWord.length, idx + negWord.length + 40);

      // Double negation immediately before the negative verb: "do not avoid ...", "never forbid ..."
      if (DOUBLE_NEG_PREFIX_RE.test(before)) continue;
      if (/\b(?:do\s+not|don'?t|never|not)\s+$/i.test(before)) continue;

      // Skip "do not <avoid|forbid|prohibit|ban|exclude|disable|remove> <subject>"
      if (
        /^do\s+not$|^don'?t$/i.test(negWord) &&
        /^\s+(?:ever\s+)?(?:avoid|forbid|prohibit|ban|exclude|disable|remove|eliminate)\b/i.test(
          after,
        )
      ) {
        continue;
      }

      const matchSubject = subjectPattern.exec(after);
      if (!matchSubject) continue;

      // Guard against "without <subject> limits/restrictions/rules"
      const tail = after.slice(matchSubject.index + matchSubject[0].length);
      if (/^\s+(?:limits?|constraints?|restrictions?|caps?|rules?|warnings?|bans?)\b/i.test(tail)) {
        continue;
      }

      return true;
    }
  }
  return false;
}
