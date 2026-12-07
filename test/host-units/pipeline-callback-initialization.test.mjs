import { observeAnalysis } from "./fixtures/analysis-observations.mjs";
import assert from "node:assert/strict";
import { test } from "node:test";
import { analyzeHostProgram } from "../../packages/host/dist/pipeline/index.js";
import { captureSourceBarrier } from "../../packages/host/dist/pipeline/source-barrier.js";
import { nativeInt32Input } from "./fixtures/native-int32-input.mjs";
import { loadFrontFixture } from "./fixtures/front/checked-module.mjs";

const eitherSource = `
import type {int32} from "native-fixture";
let x: int32;
function either(c: boolean, a: () => void, b: () => void): int32 { if (c) a(); else b(); return x; }
export function runEither(c: boolean): int32 { return either(c, () => { x = 1; }, () => { x = 2; }); }
`;

test("WT-8 runEither credits the actual shared write on both reached callback alternatives", async () => {
  const fixture = await loadFrontFixture();
  for (const missing of [false, true]) {
    const source = missing ? eitherSource.replace("() => { x = 2; }", "() => { }") : eitherSource;
    const original = await nativeInt32Input(fixture, source, true, ["runEither"]);
    const input = { ...original, snapshot: { ...original.snapshot, nativeFacts: {
      ...original.snapshot.nativeFacts, captureFreeCallableCreation: "native-value",
    } } };
    const captured = captureSourceBarrier(input);
    assert.equal(captured.kind, "ok", captured.diagnostics[0]?.message);
    const checked = captured.value.modules.find(row => row.module.module === input.snapshot.entryPoint).module;
    const [, , declaration, either, run] = checked.tree.statements.nodes;
    const rootRead = either.body.statements.nodes[1].expression;
    const { result, summaries: resultSummaries, inventory: resultInventory } = observeAnalysis(() => analyzeHostProgram(input));
    if (missing) {
      assert.equal(result.kind, "refused");
      assert.equal("value" in result, false);
      assert.deepEqual(result.diagnostics.map(row => [row.code.name, row.site]), [
        ["TSONIC_STATIC_READ_BEFORE_INITIALIZATION", { kind: "source", origin: rootRead.origin }],
      ]);
      continue;
    }
    assert.equal(result.kind, "ok", result.diagnostics[0]?.message);
    const [first, second] = run.body.statements.nodes[0].expression.arguments.nodes.slice(1);
    const edges = resultInventory.dependencies.filter(row => row.reason === "code" && row.at.body === either.tsonic.body);
    assert.deepEqual(edges.map(row => row.target.execution.instance.body), [first.tsonic.body, second.tsonic.body]);
    assert.equal(edges.every(row => row.target.execution.provided === 0), true);
    const summary = resultSummaries.find(row => row.key.kind === "body" && row.key.execution.instance.body === either.tsonic.body);
    const staticDefinition = declaration.declarationList.declarations.nodes[0].tsonic.declaration.definition;
    const cell = summary.arena.cells.find(row => row.role.kind === "static" && row.role.declaration.definition === staticDefinition);
    const returned = summary.initialization.points.findIndex(row => row.kind === "return");
    const initialized = summary.initialization.rows.find(row => row.point === returned && row.cell === cell.id);
    assert.deepEqual(summary.initialization.conditions[initialized.condition], { alternatives: [[]] });
    assert.equal(summary.initialization.points.some(row => row.kind === "need" && row.witness.read.value.node === rootRead.id), false);
    const chapter = result.value.modules.find(row => row.module === input.snapshot.entryPoint);
    const body = chapter.bodies.find(row => row.kind === "selected" && row.instance.body === either.tsonic.body).mir;
    const calls = body.blocks.map(row => row.terminator).filter(row => row.kind === "call" && row.callee.kind === "indirect");
    assert.equal(calls.length, 2);
    assert.equal(calls.every(call => call.destination === null && call.arguments.length === 0), true);
  }
});
