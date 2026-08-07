import type { Attempt, Confidence, Domain, ProgressData, Question } from "./types";

export const DOMAIN_RANGES: Record<Domain, { min: number; max: number }> = {
  Regulations: { min: 9, max: 15 },
  "Airspace Classification and Operating Requirements": { min: 9, max: 15 },
  Weather: { min: 7, max: 9 },
  "Loading and Performance": { min: 5, max: 6 },
  Operations: { min: 21, max: 27 },
};

export function seededRandom(seed: number) {
  let value = seed >>> 0;
  return () => {
    value += 0x6d2b79f5;
    let result = value;
    result = Math.imul(result ^ (result >>> 15), result | 1);
    result ^= result + Math.imul(result ^ (result >>> 7), result | 61);
    return ((result ^ (result >>> 14)) >>> 0) / 4294967296;
  };
}

export function shuffle<T>(items: readonly T[], seed: number): T[] {
  const random = seededRandom(seed);
  const copy = [...items];
  for (let index = copy.length - 1; index > 0; index -= 1) {
    const target = Math.floor(random() * (index + 1));
    [copy[index], copy[target]] = [copy[target], copy[index]];
  }
  return copy;
}

export function allocateMockDomains(seed: number): Record<Domain, number> {
  const random = seededRandom(seed);
  const domains = Object.keys(DOMAIN_RANGES) as Domain[];
  const counts = Object.fromEntries(domains.map((domain) => [domain, DOMAIN_RANGES[domain].min])) as Record<Domain, number>;
  let remaining = 60 - Object.values(counts).reduce((sum, count) => sum + count, 0);
  while (remaining > 0) {
    const available = domains.filter((domain) => counts[domain] < DOMAIN_RANGES[domain].max);
    const domain = available[Math.floor(random() * available.length)];
    counts[domain] += 1;
    remaining -= 1;
  }
  return counts;
}

export function buildMockExam(bank: Question[], seed: number): Question[] {
  const allocation = allocateMockDomains(seed);
  const selected: Question[] = [];
  for (const [domain, count] of Object.entries(allocation) as [Domain, number][]) {
    const candidates = shuffle(bank.filter((question) => question.domain === domain && question.scoringEligible), seed + selected.length * 17);
    selected.push(...candidates.slice(0, count));
  }
  return shuffle(selected, seed + 991);
}

export function confidenceWeight(correct: boolean, confidence: Confidence): number {
  if (!correct) return confidence === "confident" ? -1.25 : confidence === "unsure" ? -1 : -0.8;
  return confidence === "confident" ? 1 : confidence === "unsure" ? 0.75 : 0.45;
}

export function nextLeitner(box: number, correct: boolean, confidence: Confidence, now = new Date()) {
  const adjustedCorrect = correct && confidence !== "guessed";
  const nextBox = adjustedCorrect ? Math.min(5, box + 1) : 1;
  const intervals = [0, 1, 3, 7, 14, 30];
  const due = new Date(now);
  due.setUTCDate(due.getUTCDate() + intervals[nextBox]);
  return { box: nextBox, dueAt: due.toISOString(), priority: !correct || confidence === "guessed" ? "high" as const : "normal" as const };
}

export function selectAdaptive(bank: Question[], progress: ProgressData, seed: number, count: number): Question[] {
  const now = Date.now();
  const recentIds = new Set(progress.attempts.slice(-20).map((attempt) => attempt.questionId));
  const byCode = new Map<string, Attempt[]>();
  progress.attempts.forEach((attempt) => attempt.acsCodes.forEach((code) => byCode.set(code, [...(byCode.get(code) || []), attempt])));
  const random = seededRandom(seed);
  const scored = bank.filter((question) => question.scoringEligible && !recentIds.has(question.id)).map((question) => {
    const conceptAttempts = progress.attempts.filter((attempt) => attempt.conceptId === question.conceptId);
    const codeAttempts = question.acsCodes.flatMap((code) => byCode.get(code) || []);
    const accuracy = codeAttempts.length ? codeAttempts.filter((attempt) => attempt.correct).length / codeAttempts.length : 0.5;
    const schedule = progress.leitner[question.conceptId];
    const overdue = schedule && Date.parse(schedule.dueAt) <= now ? 4 : 0;
    const unseen = conceptAttempts.length === 0 ? 3 : 0;
    const missed = conceptAttempts.some((attempt) => !attempt.correct) ? 5 : 0;
    const guess = conceptAttempts.some((attempt) => attempt.correct && attempt.confidence === "guessed") ? 3 : 0;
    const weak = (1 - accuracy) * 4;
    const weight = question.domain === "Operations" ? 1.4 : question.domain === "Regulations" ? 1.1 : 1;
    const emphasis = question.acsCodes.includes("UA.I.E.K13") ? 2 : 0;
    return { question, score: overdue + unseen + missed + guess + weak + weight + emphasis + random() };
  });
  return scored.sort((a, b) => b.score - a.score).slice(0, count).map(({ question }) => question);
}

function accuracy(attempts: Attempt[]) {
  return attempts.length ? attempts.filter((attempt) => attempt.correct).length / attempts.length : 0;
}

export function calculateReadiness(progress: ProgressData, allAcsCodes: string[]) {
  const scored = progress.attempts.filter((attempt) => attempt.mode !== "mock");
  const adaptive = scored.filter((attempt) => attempt.mode === "adaptive");
  const domains = Object.keys(DOMAIN_RANGES) as Domain[];
  const recent120 = adaptive.slice(-120);
  const chartWeather = scored.filter((attempt) => attempt.type === "chart" || attempt.type === "weather");
  const completedMocks = progress.mockResults.filter((result) => result.completed);
  const codeStats = new Map<string, Attempt[]>();
  scored.forEach((attempt) => attempt.acsCodes.forEach((code) => codeStats.set(code, [...(codeStats.get(code) || []), attempt])));
  const coveredCodes = new Set(scored.flatMap((attempt) => attempt.acsCodes));
  const now = Date.now();
  const overdueHigh = Object.values(progress.leitner).some((item) => item.priority === "high" && Date.parse(item.dueAt) <= now);
  const conditions = [
    { id: "volume", label: "300 scored practice questions", met: scored.length >= 300, current: `${scored.length} / 300` },
    ...domains.map((domain) => {
      const attempts = scored.filter((attempt) => attempt.domain === domain);
      return { id: `domain-volume-${domain}`, label: `25 questions in ${domain}`, met: attempts.length >= 25, current: `${attempts.length} / 25` };
    }),
    { id: "recent", label: "85% over the most recent 120 adaptive questions", met: recent120.length >= 120 && accuracy(recent120) >= 0.85, current: recent120.length ? `${Math.round(accuracy(recent120) * 100)}% (${recent120.length}/120)` : "No data" },
    ...domains.map((domain) => {
      const attempts = scored.filter((attempt) => attempt.domain === domain);
      return { id: `domain-accuracy-${domain}`, label: `80% in ${domain}`, met: attempts.length >= 25 && accuracy(attempts) >= 0.8, current: attempts.length ? `${Math.round(accuracy(attempts) * 100)}%` : "No data" };
    }),
    { id: "interpretation", label: "80% on chart and weather interpretation", met: chartWeather.length >= 20 && accuracy(chartWeather) >= 0.8, current: chartWeather.length ? `${Math.round(accuracy(chartWeather) * 100)}%` : "No data" },
    { id: "mock-streak", label: "Three consecutive mock exams at 80%+", met: completedMocks.slice(-3).length === 3 && completedMocks.slice(-3).every((result) => result.score >= 80), current: `${completedMocks.slice(-3).filter((result) => result.score >= 80).length} / 3` },
    { id: "mock-recent", label: "85%+ on the two most recent mock exams", met: completedMocks.slice(-2).length === 2 && completedMocks.slice(-2).every((result) => result.score >= 85), current: completedMocks.slice(-2).map((result) => `${result.score}%`).join(", ") || "No data" },
    { id: "weak-codes", label: "No ACS code with 5+ attempts below 75%", met: ![...codeStats.values()].some((attempts) => attempts.length >= 5 && accuracy(attempts) < 0.75), current: `${[...codeStats.values()].filter((attempts) => attempts.length >= 5 && accuracy(attempts) < 0.75).length} below target` },
    { id: "overdue", label: "No overdue high-priority missed concepts", met: !overdueHigh, current: overdueHigh ? "Review due" : "Clear" },
    { id: "coverage", label: "Full ACS coverage", met: allAcsCodes.every((code) => coveredCodes.has(code)), current: `${coveredCodes.size} / ${allAcsCodes.length}` },
  ];
  const metCount = conditions.filter((condition) => condition.met).length;
  const status = scored.length < 60 ? "Not enough data" : metCount === conditions.length ? "Ready to schedule" : metCount >= Math.ceil(conditions.length * 0.72) ? "Nearly ready" : "Building foundation";
  const next = conditions.find((condition) => !condition.met);
  return { status, conditions, metCount, nextAction: next ? `Focus next on: ${next.label}.` : "You meet every conservative readiness condition. Consider scheduling the UAG exam." };
}

export function summarizeProgress(progress: ProgressData) {
  const attempts = progress.attempts;
  const dates = [...new Set(progress.studiedDates)].sort();
  let currentStreak = 0;
  const cursor = new Date();
  for (let offset = 0; offset < 400; offset += 1) {
    const day = cursor.toISOString().slice(0, 10);
    if (dates.includes(day)) currentStreak += 1;
    else if (offset > 0 || dates.length === 0) break;
    cursor.setUTCDate(cursor.getUTCDate() - 1);
  }
  let longestStreak = 0;
  let run = 0;
  let previous: Date | null = null;
  dates.forEach((day) => {
    const current = new Date(`${day}T00:00:00Z`);
    run = previous && current.getTime() - previous.getTime() === 86_400_000 ? run + 1 : 1;
    longestStreak = Math.max(longestStreak, run);
    previous = current;
  });
  return {
    total: attempts.length,
    accuracy: accuracy(attempts),
    rolling30: accuracy(attempts.slice(-30)),
    rolling60: accuracy(attempts.slice(-60)),
    rolling120: accuracy(attempts.slice(-120)),
    averageResponseSeconds: attempts.length ? attempts.reduce((sum, attempt) => sum + attempt.responseTimeMs, 0) / attempts.length / 1000 : 0,
    currentStreak,
    longestStreak,
  };
}
