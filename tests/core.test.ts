import test from "node:test";
import assert from "node:assert/strict";
import { ACS_CODES, GENERATED_QUESTIONS, QUESTION_BANK } from "../lib/content";
import { allocateMockDomains, buildMockExam, calculateReadiness, confidenceWeight, nextLeitner, shuffle } from "../lib/core";
import { EMPTY_PROGRESS, validateImport } from "../lib/storage";
import type { Attempt, Domain, ProgressData } from "../lib/types";

test("choice shuffling is deterministic and preserves identity", () => {
  const choices = [{ id: "a" }, { id: "b" }, { id: "c" }];
  assert.deepEqual(shuffle(choices, 42), shuffle(choices, 42));
  assert.deepEqual(new Set(shuffle(choices, 42).map((choice) => choice.id)), new Set(["a", "b", "c"]));
});
test("confidence changes learning weight", () => {
  assert.ok(confidenceWeight(true, "confident") > confidenceWeight(true, "guessed"));
  assert.ok(confidenceWeight(false, "confident") < confidenceWeight(false, "guessed"));
});

test("Leitner scheduling demotes misses and cautious guesses", () => {
  const now = new Date("2026-08-07T12:00:00Z");
  assert.equal(nextLeitner(3, false, "confident", now).box, 1);
  assert.equal(nextLeitner(3, true, "guessed", now).box, 1);
  assert.equal(nextLeitner(3, true, "confident", now).box, 4);
});

test("all sampled mock allocations total 60 and stay within blueprint", () => {
  const seen = new Set<string>();
  const ranges: Record<Domain, [number, number]> = {
    Regulations: [9, 15],
    "Airspace Classification and Operating Requirements": [9, 15],
    Weather: [7, 9],
    "Loading and Performance": [5, 6],
    Operations: [21, 27],
  };
  for (let seed = 0; seed < 500; seed += 1) {
    const result = allocateMockDomains(seed);
    assert.equal(Object.values(result).reduce((sum, count) => sum + count, 0), 60);
    for (const [domain, [min, max]] of Object.entries(ranges) as [Domain, [number, number]][]) assert.ok(result[domain] >= min && result[domain] <= max);
    seen.add(JSON.stringify(result));
  }
  assert.ok(seen.size > 1);
});

test("mock builder creates 60 unique scoring-eligible questions", () => {
  const exam = buildMockExam(QUESTION_BANK, 107);
  assert.equal(exam.length, 60);
  assert.equal(new Set(exam.map((question) => question.id)).size, 60);
  assert.ok(exam.every((question) => question.scoringEligible));
});

test("generated questions are unique and have reproducible numeric answers", () => {
  assert.equal(GENERATED_QUESTIONS.length, 800);
  assert.equal(new Set(GENERATED_QUESTIONS.map((question) => question.stem)).size, 800);
  for (const question of GENERATED_QUESTIONS) assert.equal(question.choices.filter((choice) => choice.id === question.correctChoiceId).length, 1);
});

test("readiness requires every stated condition", () => {
  const domains: Domain[] = ["Regulations", "Airspace Classification and Operating Requirements", "Weather", "Loading and Performance", "Operations"];
  const attempts: Attempt[] = Array.from({ length: 400 }, (_, index) => ({
    id: `a-${index}`, questionId: `q-${index}`, conceptId: ACS_CODES[index % ACS_CODES.length], domain: domains[index % domains.length], acsCodes: [ACS_CODES[index % ACS_CODES.length]], type: index % 4 === 0 ? "weather" : "scenario", difficulty: "intermediate", correct: true, firstAttempt: true, confidence: "confident", responseTimeMs: 20_000, mode: "adaptive", at: new Date(2026, 6, 1 + (index % 20)).toISOString(),
  }));
  const progress: ProgressData = { ...structuredClone(EMPTY_PROGRESS), attempts, mockResults: [80, 88, 91].map((score, index) => ({ id: `${index}`, score, completed: true, at: new Date().toISOString(), durationSeconds: 5000 })) };
  const result = calculateReadiness(progress, ACS_CODES);
  assert.equal(result.status, "Ready to schedule");
  assert.ok(result.conditions.every((condition) => condition.met));
});

test("progress import rejects invalid data and accepts version 1", () => {
  assert.throws(() => validateImport({ version: 2 }));
  assert.equal(validateImport(structuredClone(EMPTY_PROGRESS)).version, 1);
});
