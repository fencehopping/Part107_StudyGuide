import { writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { ACS_CODES, ACS_ELEMENTS, CONTENT_COUNTS, OFFICIAL_SAMPLES, QUESTION_BANK } from "../lib/content";
import { DOMAIN_RANGES, allocateMockDomains } from "../lib/core";
import { SOURCES } from "../data/sources";
import type { Question } from "../lib/types";

const failures: string[] = [];
const sourceIds = new Set(SOURCES.map((source) => source.id));
const acsCodes = new Set(ACS_CODES);

function fail(message: string) {
  failures.push(message);
}

function expectedNumericAnswer(question: Question): string | null {
  const p = question.parameters || {};
  switch (question.templateId) {
    case "structure-altitude": return `${Number(p.height) + 400} ft AGL`;
    case "time-distance": return `${Math.round((Number(p.distance) / Number(p.speed)) * 60)} min`;
    case "bank-load": return `${Math.round(Number(p.weight) * Number(p.loadFactor))} lb`;
    case "battery-reserve": return `${Math.floor(Number(p.capacity) * (1 - Number(p.reserve) / 100))} min`;
    default: return null;
  }
}

for (const question of QUESTION_BANK) {
  if (!question.sourceIds.length) fail(`${question.id}: missing source`);
  if (question.sourceIds.some((sourceId) => !sourceIds.has(sourceId))) fail(`${question.id}: invalid source reference`);
  if (question.sourceIds.some((sourceId) => SOURCES.find((source) => source.id === sourceId)?.superseded)) fail(`${question.id}: superseded source`);
  if (question.choices.length !== 3) fail(`${question.id}: expected exactly three choices`);
  if (new Set(question.choices.map((choice) => choice.id)).size !== 3) fail(`${question.id}: duplicate choice ids`);
  if (question.choices.filter((choice) => choice.id === question.correctChoiceId).length !== 1) fail(`${question.id}: expected exactly one correct answer`);
  if (question.choices.some((choice) => !choice.explanation.trim())) fail(`${question.id}: missing choice explanation`);
  if (!question.explanation.trim()) fail(`${question.id}: missing question explanation`);
  if (question.acsCodes.some((code) => !acsCodes.has(code))) fail(`${question.id}: invalid ACS code`);
  const expected = expectedNumericAnswer(question);
  if (expected && question.choices.find((choice) => choice.id === question.correctChoiceId)?.text !== expected) fail(`${question.id}: generated calculation mismatch (${expected})`);
}

if (CONTENT_COUNTS.base < 250) fail(`Only ${CONTENT_COUNTS.base} base questions`);
if (CONTENT_COUNTS.generated < 800) fail(`Only ${CONTENT_COUNTS.generated} generated instances`);
if (OFFICIAL_SAMPLES.length !== 46) fail(`Expected 46 official samples, found ${OFFICIAL_SAMPLES.length}`);
if (new Set(QUESTION_BANK.map((question) => question.stem.toLowerCase().replace(/\s+/g, " ").trim())).size !== QUESTION_BANK.length) fail("Duplicate exact stems found");

const coveredCodes = new Set(QUESTION_BANK.flatMap((question) => question.acsCodes));
ACS_CODES.filter((code) => !coveredCodes.has(code)).forEach((code) => fail(`Uncovered ACS element: ${code}`));

const allocations = new Set<string>();
for (let seed = 1; seed <= 2_000; seed += 1) {
  const allocation = allocateMockDomains(seed);
  const total = Object.values(allocation).reduce((sum, count) => sum + count, 0);
  if (total !== 60) fail(`Seed ${seed}: mock allocation totals ${total}`);
  for (const [domain, count] of Object.entries(allocation)) {
    const range = DOMAIN_RANGES[domain as keyof typeof DOMAIN_RANGES];
    if (count < range.min || count > range.max) fail(`Seed ${seed}: ${domain} count ${count} outside ${range.min}-${range.max}`);
  }
  allocations.add(JSON.stringify(allocation));
}
if (allocations.size < 2) fail("Mock allocator produced only one fixed distribution");

const coverageReport = ACS_ELEMENTS.map((element) => {
  const questions = QUESTION_BANK.filter((question) => question.acsCodes.includes(element.code));
  return {
    acsCode: element.code,
    description: element.description,
    domain: element.domain,
    questionCount: questions.length,
    templateCount: new Set(questions.map((question) => question.templateId).filter(Boolean)).size,
    sourceReferences: [...new Set(questions.flatMap((question) => question.sourceIds))],
    lastVerificationDate: "2026-08-07",
    uncovered: questions.length === 0,
    unresolvedSourceConflict: null,
  };
});

const factCatalog = ACS_ELEMENTS.map((element) => ({
  id: `fact-${element.code.toLowerCase().replaceAll(".", "-")}`,
  acsCode: element.code,
  domain: element.domain,
  fact: element.description,
  sourceReferences: [{ sourceId: element.sourceId, locator: `Knowledge element ${element.code}` }],
  lastVerified: element.lastVerified,
  reviewStatus: "reviewed",
}));

writeFileSync(resolve(import.meta.dirname, "../content/coverage-report.json"), `${JSON.stringify({ generatedAt: "2026-08-07", standard: "FAA-S-ACS-10B", totals: CONTENT_COUNTS, uncoveredCount: coverageReport.filter((item) => item.uncovered).length, unresolvedConflictCount: 0, elements: coverageReport }, null, 2)}\n`);
writeFileSync(resolve(import.meta.dirname, "../content/fact-catalog.json"), `${JSON.stringify({ generatedAt: "2026-08-07", authorityOrder: ["current regulations", "current ACS", "active FAA guidance", "official testing advisories", "FAA handbooks"], facts: factCatalog }, null, 2)}\n`);
writeFileSync(resolve(import.meta.dirname, "../content/source-manifest.json"), `${JSON.stringify({ generatedAt: "2026-08-07", sources: SOURCES }, null, 2)}\n`);

if (failures.length) {
  console.error(`Content audit failed with ${failures.length} issue(s):\n${failures.slice(0, 50).map((failure) => `- ${failure}`).join("\n")}`);
  process.exit(1);
}

console.log(`Content audit passed: ${CONTENT_COUNTS.base} base, ${CONTENT_COUNTS.generated} generated, ${CONTENT_COUNTS.official} official, ${CONTENT_COUNTS.acsElements}/176 ACS elements covered, ${allocations.size} mock distributions sampled.`);
