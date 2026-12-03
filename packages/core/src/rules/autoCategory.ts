export interface AutoCategoryRuleInput {
  readonly id: string;
  readonly pattern: string;
  readonly matchType: 'contains' | 'regex';
  readonly categoryId: string;
  readonly priority: number;
  readonly hitCount: number;
  readonly isEnabled: boolean;
  readonly deletedAt?: string | null;
}

export interface AutoCategoryMatch {
  readonly ruleId: string;
  readonly categoryId: string;
}

const MAX_REGEX_PATTERN_LENGTH = 128;

// Rejects nested quantifiers that can cause catastrophic backtracking on untrusted user regexes.
export function isSafeUserRegex(pattern: string): boolean {
  if (!pattern || pattern.length > MAX_REGEX_PATTERN_LENGTH) {
    return false;
  }
  if (/(\+|\*|\{[^}]+\})\s*(\+|\*|\?|\{[^}]+\})/.test(pattern)) {
    return false;
  }
  if (/\([^)]*(\+|\*)[^)]*\)\s*(\+|\*|\{)/.test(pattern)) {
    return false;
  }
  try {
    new RegExp(pattern, 'i');
    return true;
  } catch {
    return false;
  }
}

export function matchAutoCategoryRule(
  text: string,
  rules: readonly AutoCategoryRuleInput[],
): AutoCategoryMatch | null {
  const normalizedInput = text.trim();
  if (!normalizedInput) {
    return null;
  }

  const activeSorted = rules
    .filter((r) => r.isEnabled && !r.deletedAt && r.pattern.trim().length > 0)
    .slice()
    .sort((a, b) => {
      if (a.priority !== b.priority) {
        return a.priority - b.priority;
      }
      return b.hitCount - a.hitCount;
    });

  const lowerInput = normalizedInput.toLowerCase();

  for (const rule of activeSorted) {
    if (rule.matchType === 'contains') {
      if (lowerInput.includes(rule.pattern.trim().toLowerCase())) {
        return { ruleId: rule.id, categoryId: rule.categoryId };
      }
      continue;
    }

    if (!isSafeUserRegex(rule.pattern)) {
      continue;
    }
    const regex = new RegExp(rule.pattern, 'i');
    if (regex.test(normalizedInput)) {
      return { ruleId: rule.id, categoryId: rule.categoryId };
    }
  }

  return null;
}
