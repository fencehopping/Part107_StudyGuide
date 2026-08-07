# Updating and revalidating content

## 1. Refresh official source files

Check the URLs in `content/source-manifest.json`, beginning with the eCFR, ACS page, FAA testing advisory, testing matrix, testing supplements, and chart-product page. Record new publication/effective and retrieval dates in `data/sources.ts`.

For a new ACS PDF, extract page-aware text and run:

```bash
node scripts/extract-official-content.mjs path/to/uas_acs.txt path/to/uag_questions.txt
```

The extractor intentionally fails unless it finds the expected ACS elements and 46 public sample questions. If a new ACS changes those counts, review the differences before updating the guardrails.

## 2. Revalidate facts and samples

Review every changed regulation, ACS element, and affected fact. Update question explanations and individual distractor explanations. Never silently retain a superseded source. A historically useful but now inaccurate FAA sample must be marked non-scoring and moved to an outdated-sample review area before release.

## 3. Refresh chart assets

Use the FAA VFR Raster Charts page and the edition legend. Update the local excerpt, its accessible description, edition parameters, and source locator. Do not call a public practice excerpt an active-exam image.

## 4. Run validation

```bash
npm run content:audit
npm run test
npm run lint
```

Inspect `content/coverage-report.json` for uncovered elements or unresolved conflicts. The audit must pass with zero uncovered ACS elements and zero unresolved source conflicts.

## 5. Visual QA

Inspect desktop, tablet, and iPhone sizes; light and dark themes; long questions; chart zoom/pan; correct and incorrect feedback; the mock timer/navigator; readiness conditions; import/export; and offline reload behavior.
