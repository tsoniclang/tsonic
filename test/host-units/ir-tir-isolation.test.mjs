import assert from "node:assert/strict";
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { hostCatalogue } from "../architecture/host/catalogue.mjs";
import { compileIsolated, isolationDeps } from "../architecture/host/isolation.mjs";
import { sourceFiles } from "./fixtures/tir-owner-sources.mjs";

const repository = fileURLToPath(new URL("../../", import.meta.url));
const tooling = process.env.TSONIC_HOST_TOOLING_ROOT ?? repository;
const areas = JSON.parse(readFileSync(resolve(repository, "test/architecture/quarantine/areas.json"), "utf8"));
const roots = areas.areas.map(area => area.directory);

test("fresh strict whole-owner isolation includes every current executable TIR module", async () => {
  const module = hostCatalogue.find(item => item.name === "ir-tir");
  const candidates = [...sourceFiles];
  for (const name of ["ids", "diag", "ir-types", "ir-hir", "ir-infer", "step"]) {
    for (const file of readdirSync(resolve(repository, `packages/host/src/${name}`)).filter(path => path.endsWith(".ts"))) {
      candidates.push(`packages/host/src/${name}/${file}`);
    }
  }
  const files = new Map(candidates.map(path => [path, readFileSync(resolve(repository, path), "utf8")]));
  const deps = isolationDeps(tooling, roots);
  const graph = await deps.graph(files);
  const interfaceSources = [...new Set(graph.filter(edge => sourceFiles.includes(edge.source) && edge.target !== null &&
    !sourceFiles.includes(edge.target)).map(edge => edge.target))];
  const closure = new Set(interfaceSources);
  for (const path of closure) for (const edge of graph) {
    if (edge.source === path && edge.target !== null) closure.add(edge.target);
  }
  const report = await compileIsolated(deps, module, { root: repository, sourceFiles,
    interfaceSources, declarationSources: [...closure].sort(), outputDirectory: ".temp/ir-tir-isolation" });
  writeFileSync(resolve(repository, ".temp/ir-tir-isolation-report.json"), `${JSON.stringify(report, null, 2)}\n`);
  assert.equal(report.status, "passed", JSON.stringify(report.findings).slice(0, 5000));
  assert.equal(report.sourceInventory.filter(item => item.path.includes("/src/ir-tir/")).length, sourceFiles.length);
  assert.equal(report.provenance.length > 0, true, "real dependency declarations were freshly produced from their actual source closure");
  assert.equal(report.loadedInventory.every(path => report.expectedInventory.includes(path)), true);
});
