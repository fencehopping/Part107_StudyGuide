import acsElementsJson from "@/content/acs-elements.json" with { type: "json" };
import officialSamplesJson from "@/content/official-samples.json" with { type: "json" };
import { SOURCE_BY_ID } from "@/data/sources";
import { shuffle } from "./core";
import type { Choice, Domain, Question, QuestionType } from "./types";

export interface AcsElement {
  code: string;
  domain: Domain;
  description: string;
  sourceId: string;
  lastVerified: string;
}

export const ACS_ELEMENTS = acsElementsJson as AcsElement[];
export const ACS_CODES = ACS_ELEMENTS.map((element) => element.code);
const ELEMENT_BY_CODE = Object.fromEntries(ACS_ELEMENTS.map((element) => [element.code, element]));

interface ReviewedFact {
  id: string;
  stem: string;
  correct: string;
  distractors: [string, string];
  explanation: string;
  code: string;
  sourceId: string;
  locator: string;
  type: QuestionType;
  difficulty?: Question["difficulty"];
}

const REVIEWED_FACTS: ReviewedFact[] = [
  { id: "accident-report", stem: "A Part 107 flight causes serious injury to a bystander. When must the remote PIC report it to the FAA?", correct: "No later than 10 calendar days after the operation", distractors: ["Within 24 hours", "Only if the FAA asks"], explanation: "Section 107.9 requires a report within 10 calendar days for serious injury, loss of consciousness, or qualifying property damage.", code: "UA.I.A.K4", sourceId: "ecfr-107", locator: "§ 107.9", type: "regulation" },
  { id: "damage-threshold", stem: "A drone damages property other than the drone. Which repair-cost threshold can trigger FAA reporting under § 107.9?", correct: "More than $500", distractors: ["More than $100", "Any amount"], explanation: "Property damage is reportable unless repair cost or fair-market value in a total loss does not exceed $500.", code: "UA.I.A.K4", sourceId: "ecfr-107", locator: "§ 107.9(b)", type: "regulation" },
  { id: "rpic-authority", stem: "Who is directly responsible and the final authority for a Part 107 operation?", correct: "The designated remote pilot in command", distractors: ["The aircraft owner", "The visual observer"], explanation: "The remote PIC is directly responsible for and final authority as to the small UAS operation.", code: "UA.I.B.K4", sourceId: "ecfr-107", locator: "§ 107.19", type: "regulation" },
  { id: "moving-vehicle", stem: "Without a waiver, when may controls be manipulated from a moving land vehicle?", correct: "Over a sparsely populated area when not transporting another person's property for compensation or hire", distractors: ["Whenever a visual observer is used", "Only below 200 feet AGL"], explanation: "Section 107.25 permits this limited moving-vehicle case; operating from a moving aircraft is prohibited without a waiver.", code: "UA.I.B.K7", sourceId: "ecfr-107", locator: "§ 107.25", type: "scenario" },
  { id: "night-lights", stem: "What lighting is required for routine Part 107 night operations?", correct: "Anti-collision lighting visible for at least 3 statute miles with a sufficient flash rate", distractors: ["A steady red light visible for 1 statute mile", "Only the manufacturer's factory position lights"], explanation: "Night operations require qualifying anti-collision lighting and the applicable knowledge test or recurrent training.", code: "UA.I.B.K25", sourceId: "ecfr-107", locator: "§ 107.29(a)", type: "regulation" },
  { id: "night-dimming", stem: "May a remote PIC reduce anti-collision light intensity at night?", correct: "Yes, when operating conditions make reduction in the interest of safety, but the light may not be extinguished", distractors: ["No, never", "Yes, whenever battery power is below 30 percent"], explanation: "The remote PIC may reduce intensity for safety but may not extinguish the anti-collision lighting.", code: "UA.I.B.K25", sourceId: "ecfr-107", locator: "§ 107.29(a)(2)", type: "scenario" },
  { id: "vlos-fpv", stem: "A remote PIC wears FPV goggles for the whole flight. What is needed to satisfy VLOS?", correct: "A visual observer who can see the aircraft unaided and fulfills the VLOS function", distractors: ["A video feed with a 5-mile advertised range", "No additional person if telemetry shows position"], explanation: "FPV does not replace the unaided-vision VLOS requirement. A visual observer may exercise the required ability while coordinating with the remote PIC.", code: "UA.I.B.K10", sourceId: "ecfr-107", locator: "§§ 107.31 and 107.33", type: "scenario" },
  { id: "right-of-way", stem: "A crewed helicopter approaches the drone's operating area. Who has right of way?", correct: "The crewed helicopter; the small UAS must yield and remain well clear", distractors: ["The aircraft that arrived first", "The drone if it is below 400 feet AGL"], explanation: "A small UAS must yield to all aircraft, airborne vehicles, and launch and reentry vehicles.", code: "UA.I.B.K14", sourceId: "ecfr-107", locator: "§ 107.37", type: "scenario" },
  { id: "max-speed", stem: "What is the normal Part 107 maximum groundspeed?", correct: "87 knots (100 mph)", distractors: ["70 knots (80 mph)", "100 knots (115 mph)"], explanation: "Section 107.51 limits groundspeed to 87 knots, equivalent to 100 miles per hour, unless waived.", code: "UA.I.B.K21a", sourceId: "ecfr-107", locator: "§ 107.51(a)", type: "regulation" },
  { id: "structure-altitude", stem: "A tower is 600 feet tall. Without a waiver, what is the highest a drone may fly while within 400 feet horizontally of it?", correct: "1,000 feet AGL, if no other rule or airspace limit prevents it", distractors: ["400 feet AGL", "600 feet AGL"], explanation: "Within a 400-foot radius of a structure, the aircraft may be up to 400 feet above the structure's immediate uppermost limit.", code: "UA.I.B.K21b", sourceId: "ecfr-107", locator: "§ 107.51(b)", type: "calculation" },
  { id: "visibility", stem: "What is the minimum Part 107 flight visibility from the control station?", correct: "3 statute miles", distractors: ["1 statute mile", "5 statute miles"], explanation: "The minimum flight visibility observed from the control station is 3 statute miles.", code: "UA.I.B.K21c", sourceId: "ecfr-107", locator: "§ 107.51(c)", type: "weather" },
  { id: "cloud-clearance", stem: "What cloud clearances normally apply under Part 107?", correct: "500 feet below and 2,000 feet horizontally", distractors: ["1,000 feet below and 1 statute mile horizontally", "Clear of clouds only"], explanation: "Section 107.51 requires at least 500 feet below and 2,000 feet horizontally from clouds.", code: "UA.I.B.K21d", sourceId: "ecfr-107", locator: "§ 107.51(d)", type: "weather" },
  { id: "controlled-airspace", stem: "Which airspace requires prior ATC authorization for a Part 107 operation?", correct: "Class B, C, D, and the lateral boundaries of surface Class E designated for an airport", distractors: ["All Class E and Class G airspace", "Only Class B airspace"], explanation: "Section 107.41 identifies B, C, D, and surface Class E designated for an airport.", code: "UA.I.B.K16", sourceId: "ecfr-107", locator: "§ 107.41", type: "regulation" },
  { id: "laanc", stem: "What does an approved LAANC request provide?", correct: "FAA authorization for a specified operation in controlled airspace, subject to its terms", distractors: ["A waiver from VLOS", "Permission to ignore TFRs"], explanation: "LAANC is a route to airspace authorization; it does not waive other Part 107 or flight-restriction requirements.", code: "UA.II.B.K2", sourceId: "faa-laanc", locator: "LAANC overview", type: "scenario" },
  { id: "category1", stem: "Which aircraft can qualify for Category 1 operations over people?", correct: "An aircraft weighing 0.55 lb or less throughout the operation with no exposed rotating parts that would lacerate skin", distractors: ["Any aircraft under 55 lb", "An aircraft under 2 lb if the pilot has a waiver"], explanation: "Category 1 uses the 0.55-pound limit and the no-lacerating-exposed-rotating-parts condition.", code: "UA.I.E.K3a", sourceId: "faa-oop", locator: "Category 1", type: "regulation" },
  { id: "category3", stem: "Which restriction is specific to Category 3 operations over people?", correct: "No operation over an open-air assembly, plus restricted-site or no-sustained-flight conditions", distractors: ["An FAA airworthiness certificate is always required", "The aircraft must weigh 0.55 lb or less"], explanation: "Category 3 carries operating restrictions including no operations over open-air assemblies.", code: "UA.I.E.K3c", sourceId: "faa-oop", locator: "Category 3", type: "scenario" },
  { id: "category4", stem: "What distinguishes a Category 4 aircraft for operations over people?", correct: "It has an FAA airworthiness certificate under Part 21 and is operated within approved limitations", distractors: ["It always weighs less than 0.55 lb", "It needs no maintenance records"], explanation: "Category 4 relies on an airworthiness certificate and continued-airworthiness obligations.", code: "UA.I.E.K3d", sourceId: "faa-oop", locator: "Category 4", type: "regulation" },
  { id: "doc", stem: "Who normally submits a Declaration of Compliance for a Category 2 or Category 3 aircraft design?", correct: "The applicant or producer responsible for showing the aircraft meets the applicable requirements", distractors: ["Each remote PIC before every flight", "The local ATC facility"], explanation: "A DoC is a producer/applicant compliance record accepted by the FAA; it is not a pilot's flight authorization.", code: "UA.I.E.K13", sourceId: "ecfr-107", locator: "§§ 107.155-107.160", type: "regulation", difficulty: "advanced" },
  { id: "doc-purpose", stem: "What does an FAA-accepted Declaration of Compliance establish for Category 2 or 3?", correct: "That the declared aircraft design complies with the applicable performance-based eligibility requirements", distractors: ["That a particular pilot may fly in Class B airspace", "That Remote ID is unnecessary"], explanation: "The DoC concerns aircraft eligibility and compliance; it does not replace pilot, airspace, or Remote ID requirements.", code: "UA.I.E.K13", sourceId: "faa-oop", locator: "UAS Declaration of Compliance system", type: "scenario", difficulty: "advanced" },
  { id: "rid-paths", stem: "Which is a valid way for a registered drone to comply with Remote ID during ordinary operations?", correct: "Use a Standard Remote ID drone or an attached broadcast module, or operate without RID equipment only within a FRIA and VLOS", distractors: ["Turn on ADS-B Out", "File a NOTAM before every flight"], explanation: "Part 89 provides the standard RID, broadcast-module, and FRIA compliance paths.", code: "UA.I.F.K2", sourceId: "faa-remote-id", locator: "Remote ID compliance options", type: "regulation" },
  { id: "rid-failure", stem: "Standard Remote ID stops broadcasting during flight. What should the person manipulating the controls do?", correct: "Land as soon as practicable", distractors: ["Continue if the operation is below 100 feet", "Enable ADS-B Out"], explanation: "A standard RID aircraft that can no longer broadcast must be landed as soon as practicable.", code: "UA.I.F.K1", sourceId: "ecfr-89", locator: "§ 89.110", type: "scenario" },
  { id: "fria", stem: "What is a key operating condition when flying without Remote ID equipment inside a FRIA?", correct: "The aircraft and control station remain within the FRIA and the aircraft is operated within VLOS", distractors: ["The aircraft may fly BVLOS if it remains below 400 feet", "Only recreational pilots may use a FRIA"], explanation: "A FRIA is a geographic exception with location and VLOS conditions; it is not a BVLOS authorization.", code: "UA.I.F.K2", sourceId: "ecfr-89", locator: "§ 89.115", type: "scenario" },
  { id: "metar-wind", stem: "In a METAR, what does 24012G20KT mean?", correct: "Wind from 240° true at 12 knots, gusting to 20 knots", distractors: ["Wind toward 240° magnetic at 20 knots", "Wind from 024° true at 12 mph"], explanation: "METAR wind groups report direction from which the wind blows in true degrees, speed, and gusts in knots.", code: "UA.III.A.K2", sourceId: "faa-ac-107-2a", locator: "Chapter 5, aviation weather", type: "weather" },
  { id: "taf", stem: "What does FM1800 indicate in a TAF?", correct: "A forecast change beginning at 1800Z", distractors: ["Fog and mist through 1800 local time", "A temporary fluctuation lasting 18 minutes"], explanation: "FM marks a rapid forecast transition beginning at the stated UTC time.", code: "UA.III.A.K3", sourceId: "faa-ac-107-2a", locator: "Chapter 5, TAF", type: "weather" },
  { id: "density-altitude", stem: "How does high density altitude generally affect propeller and aircraft performance?", correct: "It reduces performance because the air is less dense", distractors: ["It increases thrust because the propeller turns faster", "It has no effect on electric aircraft"], explanation: "Lower air density reduces propeller efficiency and can reduce lift and cooling performance regardless of power source.", code: "UA.III.B.K1a", sourceId: "faa-ac-107-2a", locator: "Chapter 5, density altitude", type: "weather" },
  { id: "thunderstorm", stem: "What is the safest decision when a thunderstorm threatens the operating area?", correct: "Delay or terminate the operation and remain well clear", distractors: ["Fly below the cloud base to avoid lightning", "Use sport mode to cross the gust front quickly"], explanation: "Thunderstorms can produce severe turbulence, hail, lightning, wind shear, and microbursts well beyond visible precipitation.", code: "UA.III.B.K1e", sourceId: "faa-ac-107-2a", locator: "Chapter 5, thunderstorms", type: "scenario" },
  { id: "cg", stem: "A payload moves aft beyond the manufacturer's CG limit. What is the correct action?", correct: "Do not launch until loading is restored within approved limits", distractors: ["Compensate with additional forward stick", "Launch only in calm wind"], explanation: "Operating outside the approved CG range can compromise stability and control; control input is not a substitute for proper loading.", code: "UA.IV.A.K1b", sourceId: "faa-ac-107-2a", locator: "Chapter 7, loading and performance", type: "scenario" },
  { id: "crm", stem: "When should crew resource management be applied to a small UAS operation?", correct: "Throughout planning, briefing, flight, and postflight activities", distractors: ["Only after an emergency begins", "Only when two remote PICs are present"], explanation: "CRM uses all available resources and clear communication through every phase of the operation.", code: "UA.V.D.K2", sourceId: "faa-ac-107-2a", locator: "Chapter 8, CRM", type: "scenario" },
  { id: "hazardous-attitude", stem: "A pilot says, “The rules do not apply to me.” Which hazardous attitude is this?", correct: "Anti-authority", distractors: ["Resignation", "Macho"], explanation: "Anti-authority rejects rules or guidance; the antidote is to follow the rules because they are usually right.", code: "UA.V.D.K4", sourceId: "faa-ac-107-2a", locator: "Chapter 8, hazardous attitudes", type: "scenario" },
  { id: "lost-link", stem: "Before launch, how should a remote PIC handle a possible lost command-and-control link?", correct: "Configure and brief a predictable lost-link response appropriate to the site", distractors: ["Assume return-to-home will always be obstacle-free", "Disable all automated responses"], explanation: "Preflight planning should account for loss of link, including altitude, route, obstacles, airspace, and recovery contingencies.", code: "UA.V.C.K3", sourceId: "faa-ac-107-2a", locator: "Chapter 7, emergency procedures", type: "scenario" },
  { id: "battery-fire", stem: "A lithium battery is swollen and unusually warm before flight. What should the crew do?", correct: "Remove it from service and follow safe isolation and disposal procedures", distractors: ["Cool it in a household freezer and fly", "Puncture it to release pressure"], explanation: "Damage, swelling, heat, or leakage are warning signs. Do not charge or use the battery; follow manufacturer and hazardous-material handling guidance.", code: "UA.V.C.K2", sourceId: "faa-ac-107-2a", locator: "Chapter 7, lithium batteries", type: "scenario" },
  { id: "fatigue", stem: "After a long drive, the remote PIC has slowed reactions and difficulty focusing. What is the safest choice?", correct: "Postpone the operation or replace the remote PIC with a fit crewmember", distractors: ["Drink coffee and launch immediately", "Use automated flight so fitness no longer matters"], explanation: "Fatigue is an impaired state and automation does not remove the fitness-for-flight requirement.", code: "UA.V.E.K5", sourceId: "faa-ac-107-2a", locator: "Chapter 8, fatigue", type: "scenario" },
];

function makeChoices(correct: string, distractors: [string, string], explanation: string, seed: number): Choice[] {
  const choices: Choice[] = [
    { id: "correct", text: correct, explanation },
    ...distractors.map((text, index) => ({ id: `wrong-${index + 1}`, text, explanation: `“${text}” does not satisfy the cited rule or operational principle.` })),
  ];
  return shuffle(choices, seed);
}

const coverageQuestions: Question[] = ACS_ELEMENTS.map((element, index) => {
  const peers = ACS_ELEMENTS.filter((candidate) => candidate.domain === element.domain && candidate.code !== element.code);
  const distractors: [string, string] = [peers[(index * 7) % peers.length].description, peers[(index * 11 + 3) % peers.length].description];
  const explanation = `${element.code} covers ${element.description.charAt(0).toLowerCase()}${element.description.slice(1)}`;
  return {
    id: `coverage-${element.code.toLowerCase().replaceAll(".", "-")}`,
    conceptId: element.code,
    stem: `Which knowledge topic is assigned to ${element.code} in the current Remote Pilot ACS?`,
    choices: makeChoices(element.description, distractors, explanation, index + 101),
    correctChoiceId: "correct",
    explanation,
    domain: element.domain,
    acsCodes: [element.code],
    difficulty: "foundation",
    type: "acs-coverage",
    sourceIds: ["faa-acs-10b"],
    sourceLocator: `Knowledge element ${element.code}`,
    lastVerified: "2026-08-07",
    label: "Original practice question",
    version: 1,
    scoringEligible: true,
  };
});

const variantLeads = ["", "Operational check: ", "Scenario review: "];
const reviewedQuestions: Question[] = REVIEWED_FACTS.flatMap((fact, factIndex) => variantLeads.map((lead, variantIndex) => {
  const element = ELEMENT_BY_CODE[fact.code];
  return {
    id: `reviewed-${fact.id}-${variantIndex + 1}`,
    conceptId: fact.code,
    stem: `${lead}${fact.stem}`,
    choices: makeChoices(fact.correct, fact.distractors, fact.explanation, factIndex * 17 + variantIndex),
    correctChoiceId: "correct",
    explanation: fact.explanation,
    domain: element.domain,
    acsCodes: [fact.code],
    difficulty: fact.difficulty || (variantIndex === 0 ? "foundation" : "intermediate"),
    type: fact.type,
    sourceIds: [fact.sourceId, "faa-acs-10b"],
    sourceLocator: fact.locator,
    lastVerified: "2026-08-07",
    label: "Original practice question",
    parameters: { reviewedVariant: variantIndex + 1 },
    version: 1,
    scoringEligible: true,
  } satisfies Question;
}));

export const BASE_QUESTIONS = [...coverageQuestions, ...reviewedQuestions];

function numericChoices(correct: number, unit: string, alternatives: number[], explanation: string, seed: number) {
  return shuffle([
    { id: "correct", text: `${correct}${unit}`, explanation },
    ...alternatives.map((value, index) => ({ id: `wrong-${index + 1}`, text: `${value}${unit}`, explanation: `This result comes from using the wrong limit or calculation step.` })),
  ], seed);
}

export function generateQuestion(seed: number): Question {
  const template = seed % 8;
  const ordinal = Math.floor((seed - 10_000) / 8);
  const common = { lastVerified: "2026-08-07", label: "Original practice question" as const, version: 1, scoringEligible: true, seed };
  if (template === 0) {
    const height = 100 + ordinal * 10;
    const correct = height + 400;
    const explanation = `Within 400 feet horizontally of the ${height}-foot structure, § 107.51(b) permits up to 400 feet above its uppermost limit: ${height} + 400 = ${correct} feet AGL.`;
    return { ...common, id: `generated-structure-${seed}`, templateId: "structure-altitude", conceptId: "UA.I.B.K21b", stem: `A ${height}-foot structure stands in Class G airspace. If the drone remains within 400 feet horizontally of it, what is the highest altitude allowed by the structure exception, assuming no other restriction?`, choices: numericChoices(correct, " ft AGL", [400, height], explanation, seed), correctChoiceId: "correct", explanation, domain: "Regulations", acsCodes: ["UA.I.B.K21b"], difficulty: "intermediate", type: "calculation", sourceIds: ["ecfr-107"], sourceLocator: "§ 107.51(b)", parameters: { height } };
  }
  if (template === 1) {
    const distance = 2 + (ordinal % 20);
    const speed = 12 + Math.floor(ordinal / 20) * 4;
    const minutes = Math.round((distance / speed) * 60);
    const explanation = `Time = distance ÷ groundspeed. ${distance} NM ÷ ${speed} knots × 60 = approximately ${minutes} minutes.`;
    return { ...common, id: `generated-time-${seed}`, templateId: "time-distance", conceptId: "UA.IV.A.K2", stem: `At a constant groundspeed of ${speed} knots, approximately how long will a ${distance}-nautical-mile survey leg take?`, choices: numericChoices(minutes, " min", [Math.round(minutes * 1.5), Math.max(1, Math.round(minutes / 2))], explanation, seed), correctChoiceId: "correct", explanation, domain: "Loading and Performance", acsCodes: ["UA.IV.A.K2"], difficulty: "intermediate", type: "calculation", sourceIds: ["faa-ac-107-2a"], sourceLocator: "Chapter 7, performance planning", parameters: { distance, speed } };
  }
  if (template === 2) {
    const direction = (ordinal * 30) % 360;
    const speed = 4 + (ordinal % 25);
    const gust = speed + 4 + Math.floor(ordinal / 25);
    const group = `${String(direction).padStart(3, "0")}${String(speed).padStart(2, "0")}G${String(gust).padStart(2, "0")}KT`;
    const correct = `From ${String(direction).padStart(3, "0")}° true at ${speed} kt, gusting ${gust} kt`;
    const explanation = `${group} reports the direction the wind comes from in true degrees, sustained speed, and gust speed, all in knots.`;
    const choices = makeChoices(correct, [`Toward ${String(direction).padStart(3, "0")}° magnetic at ${gust} kt`, `From ${String((direction + 180) % 360).padStart(3, "0")}° true at ${speed} mph`], explanation, seed);
    return { ...common, id: `generated-metar-${seed}`, templateId: "metar-wind", conceptId: "UA.III.A.K2", stem: `Decode the METAR wind group ${group}.`, choices, correctChoiceId: "correct", explanation, domain: "Weather", acsCodes: ["UA.III.A.K2"], difficulty: "intermediate", type: "weather", sourceIds: ["faa-ac-107-2a"], sourceLocator: "Chapter 5, METAR", parameters: { direction, speed, gust, token: group } };
  }
  if (template === 3) {
    const weight = 10 + (ordinal % 50);
    const bank = ordinal < 50 ? 30 : 45;
    const loadFactor = 1 / Math.cos((bank * Math.PI) / 180);
    const supported = Math.round(weight * loadFactor);
    const explanation = `In a level turn, load factor is 1 ÷ cos(bank angle). ${weight} × ${loadFactor.toFixed(2)} ≈ ${supported} pounds.`;
    return { ...common, id: `generated-load-${seed}`, templateId: "bank-load", conceptId: "UA.IV.A.K1a", stem: `An unmanned airplane weighs ${weight} pounds. Approximately how much load must its structure support in a level ${bank}° bank?`, choices: numericChoices(supported, " lb", [weight, Math.round(weight * (1 + bank / 100))], explanation, seed), correctChoiceId: "correct", explanation, domain: "Loading and Performance", acsCodes: ["UA.IV.A.K1a"], difficulty: "advanced", type: "calculation", sourceIds: ["faa-testing-supplement", "faa-ac-107-2a"], sourceLocator: "FAA-CT-8080-2H Figure 2; AC 107-2A loading", parameters: { weight, bank, loadFactor: Number(loadFactor.toFixed(4)) } };
  }
  if (template === 4) {
    const below = 300 + (ordinal % 20) * 25;
    const horizontal = 1000 + Math.floor(ordinal / 20) * 300;
    const compliant = below >= 500 && horizontal >= 2000;
    const correct = compliant ? "Yes, both required cloud clearances are met" : "No, at least one required cloud clearance is not met";
    const explanation = `Part 107 requires at least 500 feet below and 2,000 feet horizontally from clouds. The planned ${below}/ ${horizontal}-foot clearances are ${compliant ? "both sufficient" : "not both sufficient"}.`;
    const choices = makeChoices(correct, compliant ? ["No, 1,000 feet below is always required", "No, the drone must remain 5 statute miles from clouds"] : ["Yes, remaining clear of the cloud itself is enough", "Yes, only visibility matters below 400 feet AGL"], explanation, seed);
    return { ...common, id: `generated-cloud-${seed}`, templateId: "cloud-clearance", conceptId: "UA.I.B.K21d", stem: `A planned route stays ${below} feet below a cloud and ${horizontal.toLocaleString()} feet horizontally from it. Does this meet the normal Part 107 cloud-clearance rule?`, choices, correctChoiceId: "correct", explanation, domain: "Weather", acsCodes: ["UA.I.B.K21d", "UA.II.B.K1"], difficulty: "intermediate", type: "weather", sourceIds: ["ecfr-107"], sourceLocator: "§ 107.51(d)", parameters: { below, horizontal, compliant: String(compliant) } };
  }
  if (template === 5) {
    const capacity = 20 + (ordinal % 50);
    const reserve = ordinal < 50 ? 20 : 30;
    const usable = Math.floor(capacity * (1 - reserve / 100));
    const explanation = `Applying the planned ${reserve}% reserve leaves ${capacity} × ${(1 - reserve / 100).toFixed(2)} ≈ ${usable} minutes for the planned operation.`;
    return { ...common, id: `generated-reserve-${seed}`, templateId: "battery-reserve", conceptId: "UA.IV.A.K2", stem: `Manufacturer data predicts ${capacity} minutes in today's conditions. The operator requires a ${reserve}% reserve. What is the maximum planned flight time, rounded down?`, choices: numericChoices(usable, " min", [capacity - reserve, Math.round(capacity * (reserve / 100))], explanation, seed), correctChoiceId: "correct", explanation, domain: "Loading and Performance", acsCodes: ["UA.IV.A.K2", "UA.I.B.K20"], difficulty: "intermediate", type: "calculation", sourceIds: ["faa-ac-107-2a"], sourceLocator: "Chapter 7, performance and preflight planning", parameters: { capacity, reserve } };
  }
  if (template === 6) {
    const feet = 100 + ordinal * 10;
    const correct = feet <= 400 ? "The altitude is within the normal 400-foot AGL limit, subject to airspace and other rules" : "A waiver or the structure exception would be needed, along with compliance with all other rules";
    const explanation = `The normal limit is 400 feet AGL. A planned ${feet}-foot altitude is ${feet <= 400 ? "within" : "above"} that limit.`;
    const choices = makeChoices(correct, feet <= 400 ? ["Any flight below 500 feet AGL is automatically legal", "ATC authorization is always required in Class G"] : ["It is automatically allowed because the drone weighs less than 55 pounds", "A visual observer alone authorizes the higher altitude"], explanation, seed);
    return { ...common, id: `generated-limit-${seed}`, templateId: "altitude-limit", conceptId: "UA.I.B.K21b", stem: `A pilot plans to fly at ${feet} feet AGL in open terrain, away from a structure. Which statement is correct?`, choices, correctChoiceId: "correct", explanation, domain: "Regulations", acsCodes: ["UA.I.B.K21b"], difficulty: "foundation", type: "regulation", sourceIds: ["ecfr-107"], sourceLocator: "§ 107.51(b)", parameters: { feet } };
  }
  const elapsed = 1 + ordinal;
  const afterSunset = elapsed <= 30;
  const correct = afterSunset ? "Civil twilight: anti-collision lighting is required" : "Night: qualifying training/knowledge currency and anti-collision lighting are required";
  const explanation = `Except in Alaska, civil twilight ends 30 minutes after official sunset. ${elapsed} minutes after sunset is ${afterSunset ? "within civil twilight" : "night"}.`;
  const choices = makeChoices(correct, ["Daylight: no lighting requirement applies", "The operation is prohibited under Part 107 in all cases"], explanation, seed);
  return { ...common, id: `generated-night-${seed}`, templateId: "twilight", conceptId: "UA.I.B.K24", stem: `A flight occurs ${elapsed} minutes after official sunset outside Alaska. How is this period treated under § 107.29?`, choices, correctChoiceId: "correct", explanation, domain: "Regulations", acsCodes: [afterSunset ? "UA.I.B.K24" : "UA.I.B.K25"], difficulty: "intermediate", type: "scenario", sourceIds: ["ecfr-107"], sourceLocator: "§ 107.29", parameters: { elapsed } };
}

export const GENERATED_QUESTIONS = Array.from({ length: 800 }, (_, index) => generateQuestion(10_000 + index));

interface OfficialSampleRaw {
  id: string;
  stem: string;
  choices: { id: string; text: string }[];
  correctChoiceId: string;
  acsCodes: string[];
  sourceLocator: string;
  lastVerified: string;
  label: "Official FAA Sample";
  version: number;
  scoringEligible: boolean;
}

export const OFFICIAL_SAMPLES: Question[] = (officialSamplesJson as OfficialSampleRaw[]).map((sample, index) => {
  const element = ELEMENT_BY_CODE[sample.acsCodes[0]];
  const correct = sample.choices.find((choice) => choice.id === sample.correctChoiceId)?.text || "";
  const explanation = `The validated answer is “${correct}” under ${element?.description || sample.acsCodes[0]}.`;
  const legacyImage = sample.stem.includes("Figure 22") ? { src: "/faa-ct-8080-2h-figure-22.png", alt: "FAA-CT-8080-2H Figure 22 public sectional chart excerpt" } : undefined;
  return {
    ...sample,
    conceptId: `official-${sample.acsCodes[0]}`,
    choices: sample.choices.map((choice) => ({ ...choice, explanation: choice.id === sample.correctChoiceId ? explanation : `“${choice.text}” is inconsistent with the governing FAA source for this sample.` })),
    explanation,
    domain: element.domain,
    difficulty: index < 12 ? "foundation" : "intermediate",
    type: sample.stem.includes("Refer to FAA-CT") ? "chart" : sample.acsCodes[0].startsWith("UA.III") ? "weather" : "scenario",
    sourceIds: ["faa-uag-samples-2021", "faa-acs-10b", sample.acsCodes[0].startsWith("UA.I") ? "ecfr-107" : "faa-ac-107-2a"],
    image: legacyImage,
  };
});

const chartImage = { src: "/boston-tac-2026-coastal-excerpt.png", alt: "Official FAA Boston Terminal Area Chart excerpt, effective July 9, 2026, showing Boston Class B shelf markings and the Massachusetts coast" };
const chartFacts = [
  { id: "70-30", stem: "On the current Boston TAC excerpt, what vertical limits are encoded by the blue Class B marking 70/30?", correct: "A 3,000-foot MSL floor and a 7,000-foot MSL ceiling", distractors: ["A 700-foot AGL floor and a 3,000-foot MSL ceiling", "A 7,000-foot MSL floor and a 30,000-foot MSL ceiling"], explanation: "On a sectional or TAC, the top number is the ceiling and the bottom number is the floor, in hundreds of feet MSL. 70/30 means 7,000 over 3,000 feet MSL." },
  { id: "70-sfc", stem: "The Boston Class B sector marked 70/SFC extends vertically between which limits?", correct: "From the surface to 7,000 feet MSL", distractors: ["From 700 feet AGL to the surface", "From 7,000 feet MSL upward"], explanation: "SFC means the Class B begins at the surface; 70 indicates a 7,000-foot MSL ceiling." },
  { id: "70-20", stem: "A blue Class B shelf is marked 70/20 on the chart. What is its floor?", correct: "2,000 feet MSL", distractors: ["700 feet MSL", "2,000 feet AGL"], explanation: "The lower figure gives the floor in hundreds of feet MSL: 20 means 2,000 feet MSL." },
  { id: "class-b", stem: "What does the solid blue airspace boundary and blue stacked altitude fraction around Boston depict?", correct: "Class B controlled airspace", distractors: ["A military operations area", "Class G uncontrolled airspace"], explanation: "Solid blue boundaries and blue shelf fractions depict Class B airspace on FAA VFR charts." },
  { id: "authorization", stem: "A survey point lies below the Boston Class B shelf marked 70/30, and the drone will remain at 300 feet AGL. What must the remote PIC still determine?", correct: "Whether the flight is inside any surface controlled-airspace area and whether § 107.41 authorization is required at the operating altitude", distractors: ["Nothing; being below a Class B shelf always removes every authorization requirement", "Only whether the drone has ADS-B Out enabled"], explanation: "A chart shelf marking must be read with all overlapping surface areas and the actual operating altitude. Part 107 authorization is required when the operation is within controlled airspace named in § 107.41." },
  { id: "chart-date", stem: "Why should a learner verify the effective date printed on a VFR chart before using it for flight planning?", correct: "Airspace, obstacles, frequencies, and airport data can change on the chart cycle", distractors: ["The chart becomes illegal to possess after its next edition date", "Only the magnetic variation changes between editions"], explanation: "FAA raster charts are updated on published cycles. Use the current effective chart and current NOTAM/TFR information for operational planning." },
];

export const CURRENT_CHART_QUESTIONS: Question[] = chartFacts.map((fact, index) => ({
  id: `current-chart-boston-${fact.id}`,
  templateId: "current-vfr-chart",
  conceptId: index === 4 ? "UA.II.B.K2" : "UA.V.B.K6a",
  stem: fact.stem,
  choices: makeChoices(fact.correct, fact.distractors as [string, string], fact.explanation, 7_000 + index),
  correctChoiceId: "correct",
  explanation: fact.explanation,
  domain: index === 4 ? "Airspace Classification and Operating Requirements" : "Operations",
  acsCodes: [index === 4 ? "UA.II.B.K2" : "UA.V.B.K6a"],
  difficulty: index < 2 ? "foundation" : "intermediate",
  type: "chart",
  sourceIds: ["faa-vfr-charts", "faa-acs-10b", ...(index === 4 ? ["ecfr-107"] : [])],
  sourceLocator: "Boston VFR Terminal Area Chart, effective July 9, 2026; coastal/Class B excerpt",
  lastVerified: "2026-08-07",
  label: "Original practice question",
  parameters: { chartEdition: "2026-07-09", publicStudyImage: "true" },
  version: 1,
  scoringEligible: true,
  image: chartImage,
}));

export const QUESTION_BANK = [...reviewedQuestions, ...GENERATED_QUESTIONS, ...coverageQuestions, ...CURRENT_CHART_QUESTIONS, ...OFFICIAL_SAMPLES];

export function sourceForQuestion(question: Question) {
  return question.sourceIds.map((sourceId) => SOURCE_BY_ID[sourceId]).filter(Boolean);
}

export const CONTENT_COUNTS = {
  base: BASE_QUESTIONS.length,
  generated: GENERATED_QUESTIONS.length,
  official: OFFICIAL_SAMPLES.length,
  total: QUESTION_BANK.length,
  acsElements: ACS_ELEMENTS.length,
};
