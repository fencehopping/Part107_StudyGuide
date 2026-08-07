import assert from "node:assert/strict";
import { access, readFile } from "node:fs/promises";
import test from "node:test";

async function render() {
  const workerUrl = new URL("../dist/server/index.js", import.meta.url);
  workerUrl.searchParams.set("test", `${process.pid}-${Date.now()}`);
  const { default: worker } = await import(workerUrl.href);
  return worker.fetch(new Request("http://localhost/", { headers: { accept: "text/html" } }), { ASSETS: { fetch: async () => new Response("Not found", { status: 404 }) } }, { waitUntil() {}, passThroughOnException() {} });
}

test("server-renders the FAA Remote Pilot Certificate Prep shell", async () => {
  const response = await render();
  assert.equal(response.status, 200);
  assert.match(response.headers.get("content-type") ?? "", /^text\/html\b/i);
  const html = await response.text();
  assert.match(html, /<title>FAA Remote Pilot Certificate Prep<\/title>/i);
  assert.match(html, /Prepare for your FAA Remote Pilot Certificate\./);
  assert.match(html, /Not affiliated with or/);
  assert.match(html, /manifest\.webmanifest/);
  assert.doesNotMatch(html, /codex-preview|Your site is taking shape|react-loading-skeleton/i);
});

test("ships installable offline metadata and source-backed artifacts", async () => {
  const [manifest, worker, coverage, sources] = await Promise.all([
    readFile(new URL("../public/manifest.webmanifest", import.meta.url), "utf8"),
    readFile(new URL("../public/sw.js", import.meta.url), "utf8"),
    readFile(new URL("../content/coverage-report.json", import.meta.url), "utf8"),
    readFile(new URL("../content/source-manifest.json", import.meta.url), "utf8"),
  ]);
  assert.equal(JSON.parse(manifest).display, "standalone");
  assert.match(worker, /part107-study-coach-v2/);
  assert.equal(JSON.parse(coverage).uncoveredCount, 0);
  assert.ok(JSON.parse(sources).sources.length >= 15);
  await access(new URL("../public/icons/icon-192.png", import.meta.url));
  await access(new URL("../public/icons/icon-512.png", import.meta.url));
  await access(new URL("../public/boston-tac-2026-coastal-excerpt.png", import.meta.url));
  await access(new URL("../public/faa-ct-8080-2h-figure-22.png", import.meta.url));
});
