import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { resolve } from "node:path";

const root = resolve(import.meta.dirname, "..");
const acsTextPath = resolve(root, process.argv[2] || "tmp/pdfs/uas_acs.txt");
const sampleTextPath = resolve(root, process.argv[3] || "tmp/pdfs/uag_questions.txt");
const outputDirectory = resolve(root, "content");

mkdirSync(outputDirectory, { recursive: true });

const acsText = readFileSync(acsTextPath, "utf8");
const sampleText = readFileSync(sampleTextPath, "utf8");
const elementPattern = /^(UA\.(I|II|III|IV|V)\.[A-F]\.K\d+[a-z]?)\s+(.+)$/gm;
const domains = {
  I: "Regulations",
  II: "Airspace Classification and Operating Requirements",
  III: "Weather",
  IV: "Loading and Performance",
  V: "Operations",
};

const elements = [];
for (const match of acsText.matchAll(elementPattern)) {
  const [, code, roman, initialDescription] = match;
  let description = initialDescription.trim();
  description = description.replace(/\s+/g, " ");
  if (!elements.some((element) => element.code === code)) {
    elements.push({
      code,
      domain: domains[roman],
      description,
      sourceId: "faa-acs-10b",
      lastVerified: "2026-08-07",
    });
  }
}

if (elements.length !== 176) {
  throw new Error(`Expected 176 ACS knowledge elements; extracted ${elements.length}`);
}

const answerKeys = [
  0, 0, 2, 1, 2, 0, 2, 1, 2, 0, 0, 2, 1, 2, 1, 2, 2, 0, 2, 1, 2, 2, 1,
  2, 0, 0, 0, 0, 0, 1, 1, 0, 0, 0, 0, 2, 2, 1, 0, 2, 0, 2, 1, 0, 0, 1,
];

const questionBlocks = [...sampleText.matchAll(/(?:^|\n)(\d+)\.\s+([\s\S]*?)(?=\n\d+\.\s|\n--- PAGE|$)/g)];
const officialSamples = questionBlocks.map((block, index) => {
  const number = Number(block[1]);
  const raw = block[2]
    .replace(/\n\s+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  const choiceMatch = raw.match(/^([\s\S]*?)\s+A\.\s+([\s\S]*?)\s+B\.\s+([\s\S]*?)\s+C\.\s+([\s\S]*?)\s+Metadata:\s+ACSCode\s*:\s*(UA\.[A-Z0-9.]+[a-z]?)/);
  if (!choiceMatch) throw new Error(`Could not parse official sample ${number}`);
  const [, stem, a, b, c, acsCode] = choiceMatch;
  const choices = [a, b, c].map((text, choiceIndex) => ({
    id: `c${choiceIndex + 1}`,
    text: text.trim(),
  }));
  return {
    id: `faa-sample-${String(number).padStart(2, "0")}`,
    number,
    stem: stem.trim(),
    choices,
    correctChoiceId: choices[answerKeys[index]].id,
    acsCodes: [acsCode],
    sourceId: "faa-uag-samples-2021",
    sourceLocator: `question ${number}, pages ${Math.floor((number - 1) / 5) + 2}-${Math.floor((number - 1) / 5) + 2}`,
    label: "Official FAA Sample",
    lastVerified: "2026-08-07",
    version: 1,
    scoringEligible: true,
  };
});

if (officialSamples.length !== 46) {
  throw new Error(`Expected 46 FAA samples; extracted ${officialSamples.length}`);
}

writeFileSync(resolve(outputDirectory, "acs-elements.json"), `${JSON.stringify(elements, null, 2)}\n`);
writeFileSync(resolve(outputDirectory, "official-samples.json"), `${JSON.stringify(officialSamples, null, 2)}\n`);

console.log(`Extracted ${elements.length} ACS elements and ${officialSamples.length} official samples.`);
