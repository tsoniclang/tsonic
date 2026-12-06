import assert from "node:assert/strict";
import { accountFailure, createAccount } from "../../../packages/host/dist/dataflow/index.js";
import { checkReachedProofCuts } from "./dataflow-cuts.mjs";
import { callableEndWork, checkFormalFieldRequirements, sdkMinimalComputedNameWork } from "./front/analysis-input.mjs";

const limits = { maximumWork: 1000000, maximumResultEntries: 1000000 };

async function auditRefinementClaims(input, select, change, rule) {
  const { analyzeHostProgram } = await import("../../../packages/host/dist/pipeline/index.js");
  const { pipelineWiring } = await import("../../../packages/host/dist/pipeline/wiring.js");
  const original = pipelineWiring.bodyAnalysis.analyzeBodyRound;
  let reached = false;
  try {
    pipelineWiring.bodyAnalysis.analyzeBodyRound = (deps, body) => {
      const result = original(deps, body);
      if (result.kind !== "complete" || result.value.kind !== "ok" || !("facts" in result.value.value) || !select(body)) return result;
      const pair = result.value.value;
      const refinements = change(pair.facts.refinements.refinements, body);
      reached = true;
      return { ...result, value: { ...result.value, value: { ...pair, facts: { ...pair.facts,
        refinements: { ...pair.facts.refinements, refinements } } } } };
    };
    assert.throws(() => analyzeHostProgram(input), {
      name: "TypeError", message: `The BodyAnalysis producer failed its Facts handoff: ${rule}.`,
    });
    assert.equal(reached, true);
  } finally {
    pipelineWiring.bodyAnalysis.analyzeBodyRound = original;
  }
}

export async function checkSavedLocalRefinementGuard() {
  const { loadFrontFixture } = await import("./front/checked-module.mjs");
  const { analysisInput } = await import("./front/analysis-input.mjs");
  const { analyzeHostProgram } = await import("../../../packages/host/dist/pipeline/index.js");
  const input = analysisInput(await loadFrontFixture(), "sdk-minimal", `
    type Box = { flag: boolean };
    export function read(input: { part: Box | null; sibling: Box | null }): boolean {
      const saved = input.part;
      const peer = input.sibling;
      if (peer !== null) {
        if (saved !== null) return saved.flag;
      }
      return false;
    }
  `, ["read"]);
  assert.equal(analyzeHostProgram(input).kind, "ok");
  await auditRefinementClaims(input, body => body.tir.body.includes(";read];function;0]"), (rows, body) => {
    assert.equal(rows.length, 1);
    const [proof] = rows;
    assert.equal(proof.kind, "proven");
    const peerGuard = body.tir.root.statements.nodes[2].expression.id;
    assert.equal(proof.guards.includes(peerGuard), false);
    return [{ ...proof, guards: [peerGuard] }];
  }, "field-refinement-proof-exact");
}

export async function checkRefinementClaimRoles() {
  const { loadFrontFixture } = await import("./front/checked-module.mjs");
  const { analysisInput } = await import("./front/analysis-input.mjs");
  const { analyzeHostProgram } = await import("../../../packages/host/dist/pipeline/index.js");
  const input = analysisInput(await loadFrontFixture(), "sdk-minimal", "export function simple(): boolean { return true; }", ["simple"]);
  const control = analyzeHostProgram(input);
  assert.equal(control.kind, "ok");
  const isSimple = body => body.tir.body.includes(";simple];function;0]");
  const chapter = control.value.modules.find(row => row.module === input.snapshot.entryPoint);
  const original = chapter.bodies.find(row => row.kind === "selected" && isSimple(row));
  assert.equal(original.mir.blocks.some(row => row.terminator.kind === "check"), false);
  assert.deepEqual(original.facts[0].refinements.refinements, []);
  for (const kind of ["proven", "unproven"]) {
    await auditRefinementClaims(input, isSimple, (rows, body) => {
      assert.deepEqual(rows, []);
      const occurrence = body.tir.root.statements.nodes[0].expression;
      assert.equal(occurrence.kind, "TrueKeyword");
      const common = { node: occurrence.id, guards: [] };
      return [kind === "proven" ? { ...common, kind }
        : { ...common, kind, reason: { kind: "guard-not-proven", detail: "no check" } }];
    }, "refinement-role-exact");
  }
}

async function refinementInput(fixture, source, policy) {
  const { nativeInt32Input } = await import("./native-int32-input.mjs");
  const input = await nativeInt32Input(fixture, source, true);
  const { nativeFacts } = input.snapshot;
  return { ...input, snapshot: { ...input.snapshot, contributions: { ...input.snapshot.contributions,
    externalEntries: [{ module: input.snapshot.entryPoint, name: "read" }],
  }, nativeFacts: { ...nativeFacts,
    arrayIndexFailure: policy?.bounds ?? nativeFacts.arrayIndexFailure,
    absentAccessFailure: policy?.absent ?? nativeFacts.absentAccessFailure,
    integerOverflow: [
      { carrier: "int32", operation: "add", result: "int32", law: "wrap" },
      { carrier: "int64", operation: "add", result: "int64", law: "wrap" },
      { carrier: "int64", operation: "increment", result: "int64", law: "wrap" },
    ] } } };
}

export function nativeRefinementInput(fixture, replace, policy = null) {
  return refinementInput(fixture, `
      function pure(): void {}
      function clear(p: { x: { v: Native } | null }): void { p.x = null; }
      export function read(o: { x: { v: Native } | null }, a: Native[], replacement: Native[]): Native {
        let sum = 0;
        for (let i = 0; i < a.length; i++) { ${replace ? "a = replacement;" : ""} sum += a[i]; }
        if (o.x !== null) { pure(); sum += o.x.v; clear(o); sum += o.x.v; }
        return sum;
      }
    `, policy);
}

function checkWalkthroughLimits(analyze, input, program, workWithoutOffers, recordsBeforeExecutionReuse, checkedCalls, objectFormalUses) {
  const readyCopiesPerCall = 2;
  const verificationPasses = 2;
  const checkedOperandPulls = 2;
  const checkedOperandWork = checkedCalls * readyCopiesPerCall * verificationPasses * checkedOperandPulls;
  const bodySummaryReads = verificationPasses * program.index.summaries.filter(summary => summary.key.kind === "body").length;
  const formalLookupWork = objectFormalUses * (readyCopiesPerCall * verificationPasses + 1);
  const orderingBodies = program.modules.flatMap(module => module.bodies).filter(body =>
    body.tir?.root.kind === "Block" && body.tir.root.statements.nodes.some(statement => statement.kind === "ForStatement"));
  assert.equal(orderingBodies.length, 2);
  for (const { tir } of orderingBodies) {
    const loop = tir.root.statements.nodes.find(statement => statement.kind === "ForStatement");
    const { operands, result, operation } = loop.condition.tsonic.operation.decision.decision;
    assert.equal(operation.kind === "native-operator" && operation.operator === "<" && operands.length === 2 && operands[0] === operands[1], true);
    assert.equal(program.index.types.terms[operands[0]].primitive, operation.carrier);
    assert.equal(program.index.types.terms[result].primitive, "bool");
  }
  const activationWork = checkedCalls * readyCopiesPerCall * verificationPasses * 3;
  const workBeforeOrderingProof = workWithoutOffers + checkedCalls * 8 + checkedOperandWork + activationWork + bodySummaryReads + sdkMinimalComputedNameWork(program) + formalLookupWork;
  const work = workBeforeOrderingProof + orderingBodies.length * verificationPasses * 2 + callableEndWork(program, 8);
  const records = program.modules.reduce((total, module) => module.bodies.reduce((balance, body) =>
    body.kind === "selected" ? balance + 1 - 2 * body.facts.length : balance, total), recordsBeforeExecutionReuse);
  const bounded = (maximumWork, maximumResultEntries) => analyze({ ...input, limits: { ...input.limits,
    dataflow: { maximumWork, maximumResultEntries },
  } });
  assert.equal(bounded(work, records).kind, "ok");
  for (const [limit, maximumWork, maximumResultEntries, maximum] of [
    ["work", workBeforeOrderingProof, records, workBeforeOrderingProof],
    ["work", work - 1, records, work - 1],
    ["result-entries", work, records - 1, records - 1],
  ]) {
    const refused = bounded(maximumWork, maximumResultEntries);
    assert.equal(refused.kind, "refused");
    assert.equal("value" in refused, false);
    assert.deepEqual(refused.diagnostics.map(row => [row.source, row.code.rendered, row.site, row.arguments]), [
      ["pipeline", "TSONIC_COMPILER_RESOURCE_LIMIT", { kind: "none" },
        [{ kind: "text", value: limit }, { kind: "number", value: maximum }]],
    ]);
  }
}

export async function checkDocumentedRefinementWalkthrough() {
  const { loadFrontFixture } = await import("./front/checked-module.mjs");
  const { analyzeHostProgram } = await import("../../../packages/host/dist/pipeline/index.js");
  const input = await refinementInput(await loadFrontFixture(), `
    function pure(): void {}
    function clear(p: { x: { v: Native } | null }): void { p.x = null; }
    export function read(o: { x: { v: Native } | null }, a: Native[]): Native {
      let sum = 0;
      for (let i = 0; i < a.length; i++) sum += a[i];
      if (o.x !== null) { pure(); sum += o.x.v; }
      if (o.x !== null) { clear(o); return o.x.v + sum; }
      return sum;
    }
  `, null);
  const answer = analyzeHostProgram(input);
  assert.equal(answer.kind, "ok", JSON.stringify(answer.diagnostics));
  const chapter = answer.value.modules.find(row => row.module === input.snapshot.entryPoint);
  const body = chapter.bodies.find(row => row.kind === "selected" && row.instance.body.includes(";read];function;0]"));
  const [ , loop, firstGuard, secondGuard] = body.tir.root.statements.nodes;
  const index = loop.statement.expression.right;
  const [pure, firstUse] = firstGuard.thenStatement.statements.nodes;
  const [clear, secondUse] = secondGuard.thenStatement.statements.nodes;
  const first = firstUse.expression.right.expression;
  const second = secondUse.expression.left.expression;
  const operations = body.mir.blocks.map(row => row.terminator);
  assert.deepEqual(operations.filter(row => row.kind === "check").map(row => [row.tir.node, body.mir.places[row.place].base.projection.kind]),
    [[index.id, "index"], [first.id, "refined"], [second.id, "refined"]]);
  assert.deepEqual(operations.filter(row => row.kind === "call" && row.callee.kind === "direct").map(row => row.tir.node),
    [pure.expression.id, clear.expression.id]);
  const { countedLoops, integers, refinements } = body.facts.find(row => row.execution.provided === 2).refinements;
  assert.equal(countedLoops.length, 1);
  assert.equal(countedLoops[0].statement, loop.id);
  assert.deepEqual(integers.filter(row => row.range !== null), [
    { node: index.argumentExpression.id, range: { minimum: 0n, maximum: (1n << 63n) - 2n }, nonnegative: true },
  ]);
  assert.deepEqual(refinements, [
    { kind: "proven", node: index.id, guards: [loop.condition.id] },
    { kind: "proven", node: first.id, guards: [firstGuard.expression.id] },
    { kind: "unproven", node: second.id, guards: [secondGuard.expression.id], reason: {
      kind: "invalidated", sites: [{ kind: "call", at: { body: body.tir.body, node: clear.expression.id } }],
    } },
  ]);
  checkFormalFieldRequirements(answer.value, 4, 0);
  checkWalkthroughLimits(analyzeHostProgram, input, answer.value, 121249, 20648, 2, 6);
}

export async function checkNativeRefinementWalkthrough() {
  const { loadFrontFixture } = await import("./front/checked-module.mjs");
  const fixture = await loadFrontFixture();
  const { analyzeHostProgram } = await import("../../../packages/host/dist/pipeline/index.js");
  for (const [replace, work, records] of [[false, 118026, 20444], [true, 119212, 20786]]) {
    const prepared = await nativeRefinementInput(fixture, replace);
    const result = analyzeHostProgram(prepared);
    assert.equal(result.kind, "ok", JSON.stringify(result.diagnostics));
    const { index, modules } = result.value;
    const chapter = modules.find(row => row.module === prepared.snapshot.entryPoint);
    const selected = chapter.bodies.find(row => row.kind === "selected" && row.instance.body.includes(";read];function;0]"));
    const [declaration, loop, guard] = selected.tir.root.statements.nodes;
    const sum = declaration.declarationList.declarations.nodes[0];
    assert.equal(sum.type, null);
    assert.deepEqual(index.types.terms[sum.tsonic.storage], { kind: "primitive", primitive: "int32" });
    const facts = selected.facts.find(row => row.execution.provided === 3);
    const checks = selected.mir.blocks.map(row => row.terminator).filter(row => row.kind === "check");
    const indexCheck = checks.find(row => selected.mir.places[row.place].base.projection.kind === "index");
    const fieldChecks = checks.filter(row => selected.mir.places[row.place].base.projection.kind === "refined");
    assert.equal(checks.length, 3);
    assert.equal(fieldChecks.length, 2);
    const measured = facts.refinements.countedLoops.find(row => row.statement === loop.id);
    const indexProof = facts.refinements.refinements.find(row => row.node === indexCheck.tir.node);
    if (replace) assert.equal(indexProof, undefined);
    else {
      assert.equal(indexProof.kind, "proven");
      assert.ok(measured);
    }
    const clear = selected.mir.blocks.map(row => row.terminator).find(row => row.kind === "call"
      && row.callee.kind === "direct" && row.callee.resolution.decision.api.declaration.includes(";clear]"));
    assert.ok(clear);
    assert.deepEqual(fieldChecks.map(check => facts.refinements.refinements.find(row => row.node === check.tir.node)), [
      { kind: "proven", node: fieldChecks[0].tir.node, guards: [guard.expression.id] },
      { kind: "unproven", node: fieldChecks[1].tir.node, guards: [guard.expression.id],
        reason: { kind: "invalidated", sites: [{ kind: "call", at: clear.tir }] } },
    ]);
    checkFormalFieldRequirements(result.value, 3, 0);
    checkWalkthroughLimits(analyzeHostProgram, prepared, result.value, work, records, 2, 5);
  }
}

export async function checkOrderedRefinementProofs() {
  const { loadFrontFixture } = await import("./front/checked-module.mjs");
  const { analysisInput } = await import("./front/analysis-input.mjs");
  const { analyzeHostProgram } = await import("../../../packages/host/dist/pipeline/index.js");
  const { captureSourceBarrier } = await import("../../../packages/host/dist/pipeline/source-barrier.js");
  const { sourceOccurrences } = await import("../../../packages/host/dist/analyses/body/source.js");
  const { countedLoopsOf, fieldRefinementsOf } = await import("../../../packages/host/dist/ir-facts/index.js");
  const { InvocationAccount } = await import("../../../packages/host/dist/dataflow/account.js");
  const { sameInstance } = await import("../../../packages/host/dist/ir-types/index.js");
  const fixture = await loadFrontFixture();
  const read = (input, provided) => {
    const result = analyzeHostProgram(input);
    assert.equal(result.kind, "ok", JSON.stringify(result.diagnostics));
    const chapter = result.value.modules.find(row => row.module === input.snapshot.entryPoint);
    const selected = chapter.bodies.find(row => row.kind === "selected" && row.tir.body.includes(";read];function;0]"));
    const facts = selected.facts.find(row => row.execution.provided === provided);
    const source = sourceOccurrences(selected.tir, createAccount(limits));
    assert.equal(source.kind, "complete");
    return { index: result.value.index, chapter, selected, facts, sourceOf: node => source.value.get(node) };
  };
  for (const secondBound of ["right", "left"]) {
    const text = `
      export function read(left: boolean[], right: boolean[]): boolean {
        for (let i = 0; i < left.length; ++i) { if (left[i]) return true; }
        for (let j = 1; j < ${secondBound}.length; ++j) { if (right[j]) return true; }
        return false;
      }
    `;
    const base = analysisInput(fixture, "sdk-minimal", text, ["read"]);
    const snapshot = fixture.projectSnapshot({ sourceFiles: { "main.ts": text },
      libraries: fixture.sdk.getBundledLibraryClosure(["lib.es5.d.ts"]), externalEntries: base.snapshot.contributions.externalEntries });
    const nativeFacts = { ...snapshot.nativeFacts, integerOverflow: [
      { carrier: "int64", operation: "increment", result: "int64", law: "wrap" },
    ] };
    const input = { ...base, snapshot: { ...snapshot, nativeFacts } };
    const { chapter, selected, facts, sourceOf } = read(input, 2);
    const loops = selected.tir.root.statements.nodes.slice(0, 2);
    const checks = loops.map(loop => loop.statement.statements.nodes[0].expression);
    const starts = loops.map(loop => chapter.bodies.find(row => row.kind === "selected"
      && row.tir.body === loop.initializer.declarations.nodes[0].tsonic.initializer));
    assert.notEqual(starts[0].tir.body, starts[1].tir.body);
    const expected = {
      loops: loops.map((loop, index) => ({
        statement: loop.id, counterDeclaration: loop.initializer.declarations.nodes[0].id,
        start: { body: starts[index].tir.body, node: starts[index].tir.root.id }, bound: loop.condition.right.id,
        body: loop.statement.id, direction: "ascending", comparison: "exclusive-upper-bound", step: 1,
      })),
      ranges: checks.map((check, index) => ({ node: check.argumentExpression.id,
        range: { minimum: BigInt(index), maximum: (1n << 63n) - 2n } })),
      refinements: checks.slice(0, secondBound === "right" ? 2 : 1).map((check, index) =>
        ({ kind: "proven", node: check.id, guards: [loops[index].condition.id] })),
    };
    assert.deepEqual(facts.refinements.countedLoops, expected.loops);
    assert.deepEqual(facts.refinements.integers.filter(row => row.range !== null),
      expected.ranges.map(row => ({ ...row, nonnegative: true })));
    assert.deepEqual(facts.refinements.refinements, expected.refinements);
    if (secondBound === "right") {
      const isSelected = body => body.tir.body === selected.tir.body;
      await auditRefinementClaims(input, isSelected, rows => {
        assert.deepEqual(rows, expected.refinements);
        return [...rows].reverse();
      }, "refinements-order");
      await auditRefinementClaims(input, isSelected, rows => {
        assert.deepEqual(rows, expected.refinements);
        const [first, second] = rows;
        return [{ node: first.node, guards: first.guards, kind: "unproven",
          reason: { kind: "guard-not-proven", detail: "no check" } }, second];
      }, "refinement-role-exact");
    }
    assert.deepEqual(selected.mir.blocks.filter(row => row.terminator.kind === "check").map(({ terminator }) =>
      [terminator.tir.node, selected.mir.places[terminator.place].base.projection.kind]), checks.map(row => [row.id, "index"]));
    checkReachedProofCuts(InvocationAccount.stateOf, account => countedLoopsOf(account, selected.mir, 2, {
      nativeFacts, sourceOf,
      summaryAt: () => assert.fail("the two loops make no ordinary calls"),
      mirBody: instance => starts.find(row => sameInstance(row.instance, instance))?.mir ?? assert.fail("actual loop initializer required"),
    }), expected, `two loop proofs: second extent from ${secondBound}`);
  }
  for (const mutate of [false, true]) {
    const input = analysisInput(fixture, "sdk-minimal", `
      type Box = { flag: boolean | undefined };
      function clear(box: Box): void { box.flag = undefined; }
      export function read(box: Box, branch: boolean): boolean {
        if (branch) { if (box.flag === undefined) return false; }
        else { if (box.flag === undefined) return false; }
        ${mutate ? "if (branch) clear(box); else clear(box);" : ""}
        return box.flag;
      }
    `, ["read"]);
    const { index, selected, facts, sourceOf } = read(input, 2);
    const statements = selected.tir.root.statements.nodes;
    const branches = statements[0];
    const guard = body => body.statements.nodes[0].expression.id;
    const guards = [guard(branches.thenStatement), guard(branches.elseStatement)];
    const node = statements.at(-1).expression.id;
    const calls = mutate ? [statements[1].thenStatement.expression, statements[1].elseStatement.expression] : [];
    const expected = mutate ? [{ kind: "unproven", node, guards, reason: { kind: "invalidated", sites: calls.map(call =>
      ({ kind: "call", at: { body: selected.tir.body, node: call.id } })) } }] : [{ kind: "proven", node, guards }];
    assert.deepEqual(facts.refinements.refinements, expected);
    assert.deepEqual(selected.mir.blocks.filter(row => row.terminator.kind === "check").map(({ terminator }) =>
      [terminator.tir.node, selected.mir.places[terminator.place].base.projection.kind]), [[node, "refined"]]);
    const captured = captureSourceBarrier(input);
    assert.equal(captured.kind, "ok");
    checkReachedProofCuts(InvocationAccount.stateOf, account => fieldRefinementsOf(account, selected.mir, 2, {
      sourceOf, callBindings: { lexical: selected.tir.lexicalBindings,
        scopeOf: owner => captured.value.descriptions.get(owner)?.generics ?? null },
      summaryAt: (block, operation) => {
        assert.equal(selected.mir.blocks[block].terminator === operation, true);
        assert.ok(calls.some(call => call.id === operation.tir.node));
        assert.equal(operation.callee.kind, "direct");
        const summary = index.summaries.find(row => row.key.kind === "body" && row.key.execution.provided === 1
          && sameInstance(row.key.execution.instance, operation.callee.resolution.activation));
        assert.ok(summary);
        return { kind: "complete", value: summary };
      },
    }), expected, mutate ? "two separate invalidating calls" : "two reaching guards");
  }
}

export async function checkDisjunctiveFieldProofs() {
  const { loadFrontFixture } = await import("./front/checked-module.mjs");
  const { analysisInput } = await import("./front/analysis-input.mjs");
  const { analyzeHostProgram } = await import("../../../packages/host/dist/pipeline/index.js");
  const { captureSourceBarrier } = await import("../../../packages/host/dist/pipeline/source-barrier.js");
  const { InvocationAccount } = await import("../../../packages/host/dist/dataflow/account.js");
  const { sourceOccurrences } = await import("../../../packages/host/dist/analyses/body/source.js");
  const { fieldRefinementsOf } = await import("../../../packages/host/dist/ir-facts/index.js");
  const { sameInstance } = await import("../../../packages/host/dist/ir-types/index.js");
  const fixture = await loadFrontFixture();
  for (const [variant, left, right] of [
    ["both", "first", "(box.flag !== undefined && second)"],
    ["invalidate", "clear(box)", "(box.flag !== undefined && second)"],
    ["bypass", "first", "second"],
  ]) {
    const input = analysisInput(fixture, "sdk-minimal", `
      type Box = { flag: boolean | undefined };
      function clear(box: Box): boolean { box.flag = undefined; return true; }
      export function read(box: Box, first: boolean, second: boolean): boolean {
        if ((box.flag !== undefined && ${left}) || ${right}) {
          ${variant === "bypass" ? "if (box.flag !== undefined) return box.flag;" : "return box.flag;"}
        }
        return false;
      }
    `, ["read"]);
    const output = analyzeHostProgram(input);
    assert.equal(output.kind, "ok", JSON.stringify(output.diagnostics));
    const chapter = output.value.modules.find(row => row.module === input.snapshot.entryPoint);
    const body = chapter.bodies.find(row => row.kind === "selected" && row.instance.body.includes(";read];function;0]"));
    const [statement] = body.tir.root.statements.nodes;
    const [then] = statement.thenStatement.statements.nodes;
    const guard = statement.expression;
    const guards = variant === "bypass" ? [then.expression.id] : [guard.left.expression.left.id, guard.right.expression.left.id];
    const node = (variant === "bypass" ? then.thenStatement : then).expression.id;
    const call = variant === "invalidate" ? guard.left.expression.right : null;
    const expected = [call === null ? { kind: "proven", node, guards }
      : { kind: "unproven", node, guards,
        reason: { kind: "invalidated", sites: [{ kind: "call", at: { body: body.tir.body, node: call.id } }] } }];
    const facts = body.facts.find(row => row.execution.provided === 3);
    assert.deepEqual(facts.refinements.refinements, expected, variant);
    assert.deepEqual(body.mir.blocks.filter(row => row.terminator.kind === "check").map(({ terminator }) =>
      [terminator.tir.node, body.mir.places[terminator.place].base.projection.kind]), [[node, "refined"]]);
    const captured = captureSourceBarrier(input);
    assert.equal(captured.kind, "ok");
    const indexed = sourceOccurrences(body.tir, createAccount(limits));
    assert.equal(indexed.kind, "complete");
    checkReachedProofCuts(InvocationAccount.stateOf, account => fieldRefinementsOf(account, body.mir, 3, {
      sourceOf: node => indexed.value.get(node),
      callBindings: { lexical: body.tir.lexicalBindings,
        scopeOf: owner => captured.value.descriptions.get(owner)?.generics ?? null },
      summaryAt: (block, operation) => {
        assert.equal(body.mir.blocks[block].terminator === operation, true);
        assert.equal(operation.tir.node, call?.id);
        assert.equal(operation.callee.kind, "direct");
        const summary = output.value.index.summaries.find(row => row.key.kind === "body" && row.key.execution.provided === 1
          && sameInstance(row.key.execution.instance, operation.callee.resolution.activation));
        assert.ok(summary);
        return { kind: "complete", value: summary };
      },
    }), expected, variant);
  }
}

export async function checkParenthesizedCountedProofs() {
  const { loadFrontFixture } = await import("./front/checked-module.mjs");
  const { analysisInput } = await import("./front/analysis-input.mjs");
  const { analyzeHostProgram } = await import("../../../packages/host/dist/pipeline/index.js");
  const { InvocationAccount } = await import("../../../packages/host/dist/dataflow/account.js");
  const { sourceOccurrences } = await import("../../../packages/host/dist/analyses/body/source.js");
  const { countedLoopsOf } = await import("../../../packages/host/dist/ir-facts/index.js");
  const { unparenthesizedExpression } = await import("../../../packages/host/dist/ir-hir/index.js");
  const { sameInstance } = await import("../../../packages/host/dist/ir-types/index.js");
  const fixture = await loadFrontFixture();
  for (const bound of ["array", "other"]) {
    const input = analysisInput(fixture, "sdk-minimal", `
      export function read(array: boolean[], other: boolean[]): boolean {
        for (let i = ((0)); (((i) < ((${bound}).length))); (++(i))) {
          if (((array))[((i))]) return true;
        }
        return false;
      }
    `, ["read"]);
    const nativeFacts = { ...input.snapshot.nativeFacts, integerOverflow: [
      { carrier: "int64", operation: "increment", result: "int64", law: "wrap" },
    ] };
    const output = analyzeHostProgram({ ...input, snapshot: { ...input.snapshot, nativeFacts } });
    assert.equal(output.kind, "ok", JSON.stringify(output.diagnostics));
    const chapter = output.value.modules.find(row => row.module === input.snapshot.entryPoint);
    const body = chapter.bodies.find(row => row.kind === "selected" && row.instance.body.includes(";read];function;0]"));
    const [loop] = body.tir.root.statements.nodes;
    const [counter] = loop.initializer.declarations.nodes;
    const initializer = chapter.bodies.find(row => row.kind === "selected" && row.tir.body === counter.tsonic.initializer);
    assert.ok(initializer);
    const comparison = unparenthesizedExpression(loop.condition);
    const indexed = loop.statement.statements.nodes[0].expression;
    const key = unparenthesizedExpression(indexed.argumentExpression);
    const expected = {
      loops: [{ statement: loop.id, counterDeclaration: counter.id, start: { body: initializer.tir.body, node: initializer.tir.root.id },
        bound: comparison.right.id, body: loop.statement.id, direction: "ascending", comparison: "exclusive-upper-bound", step: 1 }],
      ranges: [{ node: key.id, range: { minimum: 0n, maximum: (1n << 63n) - 2n } }],
      refinements: bound === "array" ? [{ kind: "proven", node: indexed.id, guards: [comparison.id] }] : [],
    };
    const facts = body.facts.find(row => row.execution.provided === 2);
    assert.deepEqual(facts.refinements.countedLoops, expected.loops);
    assert.deepEqual(facts.refinements.integers.filter(row => row.range !== null),
      expected.ranges.map(row => ({ ...row, nonnegative: true })));
    assert.deepEqual(facts.refinements.refinements, expected.refinements);
    assert.deepEqual(body.mir.blocks.filter(row => row.terminator.kind === "check").map(({ terminator }) =>
      [terminator.tir.node, body.mir.places[terminator.place].base.projection.kind]), [[indexed.id, "index"]]);
    const occurrences = sourceOccurrences(body.tir, createAccount(limits));
    assert.equal(occurrences.kind, "complete");
    const run = account => countedLoopsOf(account, body.mir, 2, {
      nativeFacts, sourceOf: node => occurrences.value.get(node),
      summaryAt: () => assert.fail("no ordinary call in this loop"),
      mirBody: instance => {
        assert.equal(sameInstance(instance, initializer.instance), true);
        return initializer.mir;
      },
    });
    if (bound === "array") {
      checkReachedProofCuts(InvocationAccount.stateOf, run, expected, "parenthesized native proof");
      let account = createAccount(limits);
      const reads = [];
      const properties = ["tsonic", "expression"];
      const descriptors = properties.map(property => Object.getOwnPropertyDescriptor(loop.condition, property));
      for (const [index, property] of properties.entries()) Object.defineProperty(loop.condition, property, {
        configurable: true,
        get() {
          assert.equal(accountFailure(account), null);
          reads.push({ property, work: InvocationAccount.stateOf(account).work });
          return descriptors[index].value;
        },
      });
      try {
        assert.deepEqual(run(account), { kind: "complete", value: expected });
        assert.deepEqual(reads.map(read => read.property), properties);
        const exact = reads.map(read => read.work);
        for (const [index, work] of exact.entries()) {
          reads.length = 0;
          account = createAccount({ ...limits, maximumWork: work - 1 });
          const stopped = run(account);
          assert.equal(stopped.kind, "resource-limit");
          assert.equal(stopped, accountFailure(account));
          assert.deepEqual(reads.map(read => read.property), properties.slice(0, index));
          assert.equal(run(account), stopped);
          assert.equal(reads.length, index);
        }
      } finally {
        for (const [index, property] of properties.entries()) Object.defineProperty(loop.condition, property, descriptors[index]);
      }
    }
  }
}

export async function checkNativeCountedLoopProofs() {
  const { sourceOccurrences } = await import("../../../packages/host/dist/analyses/body/source.js");
  const { countedLoopsOf, parseFacts, printFacts } = await import("../../../packages/host/dist/ir-facts/index.js");
  const { InvocationAccount } = await import("../../../packages/host/dist/dataflow/account.js");
  const { analysisInput } = await import("./front/analysis-input.mjs");
  const { analyzeHostProgram } = await import("../../../packages/host/dist/pipeline/index.js");
  const { pipelineWiring } = await import("../../../packages/host/dist/pipeline/wiring.js");
  const { loadFrontFixture } = await import("./front/checked-module.mjs");
  const fixture = await loadFrontFixture();
  for (const { start, write, tail = "", minimum, counted, audit, callee = "", declaration = null, nativeInvoke = false,
    step = "++i", bound = "3", receiver = "values", exit = null, afterLoop = false, proven = false,
    writeChecks = 0, extraParameter = "", writeProjection = null, setup = "", additive = false, stepFailure = null } of [
    { start: 0, write: "", minimum: 0n, counted: true, audit: "integer" },
    { start: 0, write: "", minimum: 0n, counted: true, step: "i++" },
    ...["i += 1", "i = i + 1", "i = 1 + i", "(i) += (1)", "i = ((i) + (1))"].map(step => ({
      start: 0, write: "", minimum: 0n, counted: true, bound: "values.length", proven: true, step, additive: true, audit: "unit-add",
    })),
    { start: 0, write: "", minimum: null, counted: false, step: "i += 2", additive: true },
    { start: 0, write: "", minimum: null, counted: false, setup: "const other = 0;", step: "i = other + 1", additive: true },
    ...["abort", "unwind"].flatMap(stepFailure => [
      { step: "i++", additive: false, audit: stepFailure === "unwind" ? "unit-invoke" : undefined },
      { step: "i += 1", additive: true, audit: stepFailure === "abort" ? "unit-invoke" : undefined },
      { step: "i = 1 + i", additive: true },
    ].map(test => ({ start: 0, write: "", minimum: 0n, counted: true, bound: "values.length", proven: true, stepFailure, ...test }))),
    { start: 0, write: "", minimum: null, counted: false, step: "i += 2", additive: true, stepFailure: "unwind" },
    { start: 0, write: "i = 3;", minimum: null, counted: false },
    { start: 0, write: "values = replacement;", minimum: 0n, counted: true },
    { start: 1, write: "", minimum: 1n, counted: true },
    { start: 3, write: "", minimum: null, counted: true },
    { start: 0, write: "", minimum: 0n, counted: true, bound: "values.length", proven: true, audit: "guard", step: "i++" },
    { start: 0, write: "values = replacement;", minimum: 0n, counted: true, bound: "values.length", audit: "receiver" },
    { start: 0, write: "", tail: "values = replacement;", minimum: 0n, counted: true, bound: "values.length", proven: true, audit: "guard" },
    { start: 0, write: "if (i < 1) values = replacement;", minimum: 0n, counted: true, bound: "values.length" },
    { start: 0, write: "if (i < 1) { values = replacement; continue; }", minimum: 0n, counted: true, bound: "values.length", proven: true },
    { start: 0, write: "if (i < 1) values = values;", minimum: 0n, counted: true, bound: "values.length", proven: true, audit: "self-copy" },
    { start: 0, write: "i = i;", minimum: 0n, counted: true, bound: "values.length", proven: true, audit: "counter-copy" },
    { start: 0, write: "values[0] = true;", minimum: 0n, counted: true, bound: "values.length", proven: true,
      writeChecks: 1, audit: "content-store" },
    { start: 0, write: "replacement[0] = true;", minimum: 0n, counted: true, bound: "values.length", proven: true, writeChecks: 1 },
    { start: 0, write: "write(values);", callee: "function write(value: boolean[]): void { value[0] = true; }", minimum: 0n,
      counted: true, bound: "values.length", proven: true, audit: "content-call", writeProjection: "index" },
    { start: 0, write: "write(replacement);", callee: "function write(value: boolean[]): void { value[0] = true; }", minimum: 0n,
      counted: true, bound: "values.length", proven: true },
    { start: 0, write: "box.flag = true;", extraParameter: ", box: { flag: boolean }", minimum: 0n,
      counted: true, bound: "values.length", proven: true },
    { start: 0, write: "write(box);", callee: "type Box = { flag: boolean }; function write(value: Box): void { value.flag = true; }",
      extraParameter: ", box: Box", minimum: 0n, counted: true, bound: "values.length", proven: true,
      audit: "content-call", writeProjection: "field" },
    { start: 0, write: "observe(values);", callee: "function observe(value: boolean[]): void {}", minimum: 0n,
      counted: true, bound: "values.length", proven: true, audit: "call" },
    { start: 0, write: "observe(values);", callee: 'import { observe } from "./native.js";',
      declaration: "export declare function observe(value: boolean[]): void;", minimum: 0n, counted: true, bound: "values.length" },
    { start: 0, write: "if (i + 1 < 0) return false;", nativeInvoke: true, minimum: 0n, counted: true, bound: "values.length", proven: true },
    { start: 0, write: "", exit: "if (i < 3) return values[i];", minimum: 0n, counted: true,
      bound: "values.length", proven: true, audit: "guard" },
    { start: 0, write: "", exit: "if (i < 3) { i = 42; return values[i]; }", minimum: null, counted: true, bound: "values.length" },
    { start: 0, write: "", exit: "if (values[i]) break;", afterLoop: true, minimum: 0n, counted: true,
      bound: "values.length", proven: true, audit: "bypass" },
    { start: 0, write: "", minimum: 0n, counted: true, bound: "values.length", receiver: "replacement" },
  ]) {
    const source = `${callee}
    export function read(values: boolean[], replacement: boolean[]${extraParameter}): boolean {${setup === "" ? "" : `\n      ${setup}`}
      for (${afterLoop ? "var" : "let"} i = ${start}; i < ${bound}; ${step}) { ${write} ${exit ?? `if (${receiver}[i]) return true;`} ${tail} }
      return ${afterLoop ? "values[i]" : "false"};
    }`;
    const input = analysisInput(fixture, "sdk-minimal", source);
    const snapshot = fixture.projectSnapshot({ sourceFiles: { "main.ts": source,
      ...(declaration === null ? {} : { "native.d.ts": declaration }) },
      libraries: fixture.sdk.getBundledLibraryClosure(["lib.es5.d.ts"]),
      externalEntries: [{ module: input.snapshot.entryPoint, name: "read" }] });
    if (declaration !== null) snapshot.source.input.packages.modules.find(row => row.path.endsWith("/native.d.ts")).role = "declaration";
    const operands = { ...input, snapshot: { ...snapshot, nativeFacts: { ...snapshot.nativeFacts,
      integerOverflow: [...(nativeInvoke || additive ? [{ carrier: "int64", operation: "add", result: "int64", law: nativeInvoke ? "abort" : stepFailure ?? "wrap" }] : []),
        { carrier: "int64", operation: "increment", result: "int64", law: !additive && stepFailure !== null ? stepFailure : "wrap" }] } } };
    const result = analyzeHostProgram(operands);
    assert.equal(result.kind, "ok", JSON.stringify(result.diagnostics));
    const chapter = result.value.modules.find(row => row.module === snapshot.entryPoint);
    const selected = chapter.bodies.find(row => row.kind === "selected" && row.tir.root.kind === "Block"
      && row.tir.params.length === (extraParameter === "" ? 2 : 3));
    const checks = selected.mir.blocks.map(row => row.terminator).filter(row => row.kind === "check");
    assert.equal(checks.length, writeChecks + (afterLoop ? 2 : 1));
    if (nativeInvoke) assert.deepEqual(selected.mir.blocks.map(row => row.terminator).filter(row => row.kind === "invoke")
      .map(row => row.operation.decision.execution), [{ kind: "invocation", writesStorage: false, failure: "abort" }]);
    const [facts] = selected.facts;
    if (stepFailure !== null) {
      const invokes = selected.mir.blocks.map(row => row.terminator).filter(row => row.kind === "invoke");
      assert.equal(invokes.length, 1, step);
      const [invoke] = invokes;
      assert.deepEqual(invoke.operation.decision.execution, { kind: "invocation", writesStorage: false, failure: stepFailure });
      assert.deepEqual(invoke.unwind, { kind: stepFailure === "abort" ? "abort" : "escape" });
      const [commit] = selected.mir.blocks[invoke.next].statements;
      assert.equal(commit.kind, "assign");
      assert.deepEqual(commit.value, { kind: "use", operand: { kind: "place", place: invoke.destination } });
    }
    if (!counted) {
      assert.deepEqual(facts.refinements.refinements, []);
      assert.deepEqual(facts.refinements.countedLoops, []);
      assert.equal(facts.refinements.integers.some(row => row.range !== null), false);
      continue;
    }
    const [loop] = selected.tir.root.statements.nodes;
    const [counter] = loop.initializer.declarations.nodes;
    const initializer = chapter.bodies.find(row => row.kind === "selected" && row.tir.body === counter.tsonic.initializer);
    assert.notEqual(initializer.tir.body, selected.tir.body);
    assert.deepEqual(facts.refinements.countedLoops, [{
      statement: loop.id, counterDeclaration: counter.id, start: { body: initializer.tir.body, node: initializer.tir.root.id },
      bound: loop.condition.right.id, body: loop.statement.id, direction: "ascending", comparison: "exclusive-upper-bound", step: 1,
    }]);
    const printed = printFacts(facts);
    const decoded = parseFacts(printed);
    assert.equal(decoded.kind, "parsed");
    assert.deepEqual(decoded.value.refinements.countedLoops, facts.refinements.countedLoops);
    const indexed = sourceOccurrences(selected.tir, createAccount(limits));
    assert.equal(indexed.kind, "complete");
    for (const checkedWrite of checks.slice(0, writeChecks)) {
      const base = selected.mir.places[checkedWrite.place].base;
      assert.equal(base.kind, "checked");
      assert.equal(base.projection.kind, "index");
      assert.equal(indexed.value.get(checkedWrite.tir.node).tsonic.role, "assignment-target");
      assert.equal(selected.mir.blocks[checkedWrite.next].statements.some(row => row.kind === "assign" && row.place === checkedWrite.place), true);
    }
    const [check, bypassed] = checks.slice(writeChecks);
    const access = indexed.value.get(check.tir.node);
    const range = minimum === null ? null : { minimum, maximum: bound === "3" ? 2n : (1n << 63n) - 2n };
    assert.equal(access.kind, "ElementAccessExpression");
    const expectedRefinements = proven ? [{ kind: "proven", node: access.id, guards: [loop.condition.id] }] : [];
    assert.deepEqual(facts.refinements.refinements, expectedRefinements);
    assert.deepEqual(decoded.value.refinements.refinements, expectedRefinements);
    assert.deepEqual(facts.refinements.integers.filter(row => row.range !== null),
      range === null ? [] : [{ node: access.argumentExpression.id, range, nonnegative: true }]);
    assert.deepEqual(decoded.value.refinements.integers, facts.refinements.integers);
    if (audit === "self-copy") {
      const receiver = selected.tir.params[0].tsonic.local;
      const stores = selected.mir.blocks.flatMap(block => block.statements).filter(row => {
        if (row.kind !== "assign") return false;
        const target = selected.mir.places[row.place].base;
        if (target.kind !== "local") return false;
        const source = selected.mir.locals[target.local].source;
        return source?.body === receiver.body && source.local === receiver.local;
      });
      assert.equal(stores.length, 1);
      assert.equal(stores[0].step, null);
      assert.deepEqual(stores[0].value, { kind: "use", operand: { kind: "place", place: stores[0].place } });
    }
    if (audit === "counter-copy") {
      const assignment = loop.statement.statements.nodes[0].expression;
      const store = selected.mir.blocks.flatMap(block => block.statements)
        .find(row => row.kind === "assign" && row.tir.node === assignment.id);
      assert.equal(store.step, null);
      assert.deepEqual(store.value, { kind: "use", operand: { kind: "place", place: store.place } });
    }
    if (!audit) continue;
    const callAudit = audit === "call" || audit === "content-call";
    const summaryAt = (block, operation) => {
      assert.equal(callAudit, true);
      assert.equal(operation === selected.mir.blocks[block].terminator, true);
      assert.equal(operation.callee.kind, "direct");
      const activation = operation.callee.resolution.activation;
      const summary = result.value.index.summaries.find(row => row.key.kind === "body" && row.key.execution.instance.body === activation.body
        && row.key.execution.provided === 1);
      assert.ok(summary);
      assert.equal(summary.parameters.length, 1);
      if (writeProjection !== null) {
        const [effect] = summary.parameters;
        assert.equal(effect.writes.kind, "complete");
        assert.equal(effect.writes.paths.length, 1);
        const row = summary.arena.projections[effect.writes.paths[0]];
        assert.deepEqual([row.parent, row.projection.kind], [null, writeProjection]);
      }
      return { kind: "complete", value: summary };
    };
    const proofInput = { nativeFacts: operands.snapshot.nativeFacts, sourceOf: node => indexed.value.get(node), summaryAt, mirBody: instance => {
      assert.deepEqual(instance, initializer.instance);
      return initializer.mir;
    } };
    const probe = createAccount(limits);
    const replay = countedLoopsOf(probe, selected.mir, facts.execution.provided, proofInput);
    assert.equal(replay.kind, "complete");
    assert.deepEqual(replay.value, {
      loops: facts.refinements.countedLoops, ranges: [{ node: access.argumentExpression.id, range }], refinements: expectedRefinements,
    });
    if (callAudit) {
      const unavailable = countedLoopsOf(createAccount(limits), selected.mir, facts.execution.provided, {
        ...proofInput, summaryAt: () => ({ kind: "complete", value: null }),
      });
      assert.deepEqual(unavailable, { kind: "complete", value: { ...replay.value, refinements: [] } });
      let lookupWork = null;
      let lookups = 0;
      const observeLookup = account => countedLoopsOf(account, selected.mir, facts.execution.provided, { ...proofInput,
        summaryAt: (block, operation) => {
          lookups += 1;
          lookupWork = InvocationAccount.stateOf(account).work;
          return summaryAt(block, operation);
        } });
      assert.deepEqual(observeLookup(createAccount(limits)), replay);
      assert.equal(lookups, 1);
      assert.ok(lookupWork > 0);
      const firstLookup = lookupWork;
      for (const admitted of [false, true]) {
        lookups = 0;
        const account = createAccount({ ...limits, maximumWork: firstLookup - (admitted ? 0 : 1) });
        const stopped = observeLookup(account);
        assert.equal(stopped.kind, "resource-limit");
        assert.equal(stopped.dimension, "work");
        assert.equal(stopped === accountFailure(account), true);
        assert.equal(observeLookup(account) === stopped, true);
        assert.equal(lookups, admitted ? 1 : 0);
      }
    }
    if (audit === "counter-copy" || audit === "content-store" || audit === "content-call" || audit === "unit-add" || audit === "unit-invoke") {
      checkReachedProofCuts(InvocationAccount.stateOf, account => countedLoopsOf(account, selected.mir, facts.execution.provided, proofInput),
        replay.value, `${audit}: ${stepFailure ?? "wrap"} ${audit === "unit-add" || audit === "unit-invoke" ? step : write}`);
      continue;
    }
    for (const unavailable of [null, selected.mir]) {
      const unbacked = countedLoopsOf(createAccount(limits), selected.mir, facts.execution.provided, {
        ...proofInput, mirBody: () => unavailable,
      });
      assert.equal(unbacked.kind, "complete");
      assert.deepEqual(unbacked.value, { loops: facts.refinements.countedLoops, ranges: [], refinements: [] });
    }
    const round = pipelineWiring.bodyAnalysis.analyzeBodyRound;
    let submittedMaximum = 3n;
    try {
      pipelineWiring.bodyAnalysis.analyzeBodyRound = (deps, input) => {
        const outcome = round(deps, input);
        if (outcome.kind !== "complete" || outcome.value.kind !== "ok" || !("facts" in outcome.value.value)) return outcome;
        const pair = outcome.value.value;
        if (!pair.facts.refinements.integers.some(row => row.range !== null)) return outcome;
        const integers = audit !== "integer" ? pair.facts.refinements.integers
          : pair.facts.refinements.integers.map(row => row.range === null ? row
            : { ...row, range: { ...row.range, maximum: submittedMaximum } });
        const refinements = audit === "integer" ? pair.facts.refinements.refinements
          : audit === "bypass" ? [...pair.facts.refinements.refinements, { kind: "proven", node: bypassed.tir.node, guards: [loop.condition.id] }]
          : [{ kind: "proven", node: access.id, guards: [audit === "receiver" ? loop.condition.id : loop.condition.right.id] }];
        return { ...outcome, value: { ...outcome.value, value: { ...pair, facts: { ...pair.facts,
          refinements: { ...pair.facts.refinements, integers, refinements } } } } };
      };
      if (audit === "integer") {
        assert.throws(() => analyzeHostProgram(operands), /Facts handoff: integer-proof-exact/);
        submittedMaximum = 3;
        assert.throws(() => analyzeHostProgram(operands), /Facts handoff: integer-range-valid/);
      } else {
        assert.throws(() => analyzeHostProgram(operands), /Facts handoff: index-bound-proof-exact/);
      }
    } finally {
      pipelineWiring.bodyAnalysis.analyzeBodyRound = round;
    }
    const { work, entries } = InvocationAccount.stateOf(probe);
    const exact = countedLoopsOf(createAccount({ maximumWork: work, maximumResultEntries: entries }), selected.mir, facts.execution.provided, proofInput);
    assert.equal(exact.kind, "complete");
    const unreadInput = new Proxy({}, { get() { throw new Error("a stopped proof must not read another body"); } });
    const zero = createAccount({ ...limits, maximumWork: 0 });
    assert.equal(countedLoopsOf(zero, unreadInput, facts.execution.provided, proofInput) === accountFailure(zero), true);
    if (audit === "receiver" || audit === "call" || audit === "bypass") continue;
    for (const [dimension, total, key] of [["work", work, "maximumWork"], ["result-entries", entries, "maximumResultEntries"]]) {
      for (let cap = 0; cap < total; cap += 1) {
        const account = createAccount({ ...limits, [key]: cap });
        const stopped = countedLoopsOf(account, selected.mir, facts.execution.provided, proofInput);
        assert.equal(stopped.kind, "resource-limit");
        assert.equal(stopped.dimension, dimension);
        assert.equal(stopped === accountFailure(account), true);
        assert.equal(countedLoopsOf(account, unreadInput, facts.execution.provided, proofInput) === stopped, true);
      }
    }
  }
}

export async function checkSavedExtentReceivers() {
  const { sourceOccurrences } = await import("../../../packages/host/dist/analyses/body/source.js");
  const { InvocationAccount } = await import("../../../packages/host/dist/dataflow/account.js");
  const { countedLoopsOf } = await import("../../../packages/host/dist/ir-facts/index.js");
  const { sameInstance } = await import("../../../packages/host/dist/ir-types/index.js");
  const { analyzeHostProgram } = await import("../../../packages/host/dist/pipeline/index.js");
  const { analysisInput } = await import("./front/analysis-input.mjs");
  const { loadFrontFixture } = await import("./front/checked-module.mjs");
  const fixture = await loadFrontFixture();
  for (const [name, setup, extent, body, proven] of [
    ["original", "const saved = values;", "values", "if (values[i]) return true;", true],
    ["saved", "const saved = values;", "values", "if (saved[i]) return true;", true],
    ["saved extent", "const saved = values;", "saved", "if (values[i]) return true;", true],
    ["foreign", "const saved = replacement;", "values", "if (saved[i]) return true;", false],
    ["source replaced on back edge", "const saved = values;", "values", "values = replacement; if (saved[i]) return true;", false],
    ["source replaced only on exit", "const saved = values;", "values", "if (i < 1) { values = replacement; return saved[i]; }", true],
    ["saved slot replaced", "let saved = values; saved = replacement;", "values", "if (saved[i]) return true;", false],
    ["equality restored", "let saved = replacement; saved = values;", "values", "if (saved[i]) return true;", true],
    ["transitive copy", "const first = values; const saved = first;", "values", "if (saved[i]) return true;", true],
    ["crossed incoming paths", "let saved = values; if (replacement.length === 0) saved = replacement;", "values", "if (saved[i]) return true;", false],
    ["equal incoming paths", "let saved = values; if (replacement.length === 0) { values = replacement; saved = replacement; }", "values", "if (saved[i]) return true;", true],
  ]) {
    const source = `export function read(values: boolean[], replacement: boolean[]): boolean {
      ${setup}
      for (let i = 0; i < ${extent}.length; i++) { ${body} }
      return false;
    }`;
    const input = analysisInput(fixture, "sdk-minimal", source);
    const captured = fixture.projectSnapshot({ sourceFiles: { "main.ts": source },
      libraries: fixture.sdk.getBundledLibraryClosure(["lib.es5.d.ts"]),
      externalEntries: [{ module: input.snapshot.entryPoint, name: "read" }] });
    const nativeFacts = { ...captured.nativeFacts,
      integerOverflow: [{ carrier: "int64", operation: "increment", result: "int64", law: "wrap" }] };
    const result = analyzeHostProgram({ ...input, snapshot: { ...captured, nativeFacts } });
    assert.equal(result.kind, "ok", `${name}: ${JSON.stringify(result.diagnostics)}`);
    const chapter = result.value.modules.find(row => row.module === captured.entryPoint);
    const selected = chapter.bodies.find(row => row.kind === "selected" && row.tir.params.length === 2);
    const [facts] = selected.facts;
    const [declaration] = selected.tir.root.statements.nodes;
    const loop = selected.tir.root.statements.nodes.find(row => row.kind === "ForStatement");
    const copyId = declaration.declarationList.declarations.nodes[0].tsonic.initializer;
    const copy = selected.mir.blocks.map(row => row.terminator).find(term => term.kind === "call" && term.callee.kind === "body"
      && term.callee.instance.body === copyId);
    assert.equal(copy.callee.captures.length, 1, name);
    assert.equal(copy.callee.captures[0].capture, "captured-location", name);
    assert.notEqual(copy.destination, copy.callee.captures[0].place, name);
    const checks = selected.mir.blocks.map(row => row.terminator).filter(term => term.kind === "check");
    assert.equal(checks.length, 1, name);
    const checked = checks[0];
    assert.equal(selected.mir.places[checked.place].base.projection.kind, "index", name);
    const occurrences = sourceOccurrences(selected.tir, createAccount(limits));
    assert.equal(occurrences.kind, "complete");
    const access = occurrences.value.get(checked.tir.node);
    const ranges = [{ node: access.argumentExpression.id, range: { minimum: 0n, maximum: (1n << 63n) - 2n } }];
    assert.equal(facts.refinements.countedLoops.length, 1, name);
    assert.deepEqual(facts.refinements.integers.filter(row => row.range !== null).map(({ node, range }) => ({ node, range })), ranges, name);
    const refinements = proven ? [{ kind: "proven", node: access.id, guards: [loop.condition.id] }] : [];
    assert.deepEqual(facts.refinements.refinements, refinements, name);
    if (name !== "saved" && name !== "source replaced on back edge" && name !== "source replaced only on exit") continue;

    const starting = chapter.bodies.find(row => row.kind === "selected"
      && row.tir.body === loop.initializer.declarations.nodes[0].tsonic.initializer);
    const inputs = { nativeFacts, sourceOf: node => occurrences.value.get(node), mirBody: instance => {
      assert.equal(sameInstance(instance, starting.instance), true);
      return starting.mir;
    } };
    const summary = result.value.index.summaries.find(row => row.key.kind === "body" && row.key.execution.provided === 0
      && sameInstance(row.key.execution.instance, copy.callee.instance));
    assert.ok(summary);
    const returned = summary.arena.origins[summary.result];
    const producer = summary.arena.producers[summary.arena.boundProducers[returned.producers[0]].producer];
    assert.deepEqual([returned.includesAbsence, returned.producers.length, producer.kind, producer.index, producer.path],
      [false, 1, "capture", 0, null]);
    const exact = { loops: facts.refinements.countedLoops, ranges, refinements };
    let firstSummaryRead = null;
    const run = account => countedLoopsOf(account, selected.mir, facts.execution.provided, { ...inputs, summaryAt: (block, term) => {
      assert.equal(term === copy && selected.mir.blocks[block].terminator === term, true);
      firstSummaryRead ??= InvocationAccount.stateOf(account).work;
      return { kind: "complete", value: summary };
    } });
    checkReachedProofCuts(InvocationAccount.stateOf, run, exact, name, () => {
      assert.ok(firstSummaryRead > 0, name);
      const cutoff = createAccount({ ...limits, maximumWork: firstSummaryRead - 1 });
      firstSummaryRead = null;
      const stopped = run(cutoff);
      assert.equal(stopped.kind, "resource-limit", name);
      assert.equal(stopped === accountFailure(cutoff), true, name);
      assert.equal(run(cutoff) === stopped, true, name);
      assert.equal(firstSummaryRead, null, name);
    });
    if (name === "saved") {
      const unavailable = countedLoopsOf(createAccount(limits), selected.mir, facts.execution.provided, {
        ...inputs, summaryAt: () => ({ kind: "complete", value: null }),
      });
      assert.deepEqual(unavailable, { kind: "complete", value: { ...exact, refinements: [] } });
    }
  }
}

export async function checkCopiedFieldSampleTiming() {
  const { loadFrontFixture } = await import("./front/checked-module.mjs");
  const { analysisInput } = await import("./front/analysis-input.mjs");
  const { analyzeHostProgram } = await import("../../../packages/host/dist/pipeline/index.js");
  const { captureSourceBarrier } = await import("../../../packages/host/dist/pipeline/source-barrier.js");
  const { sourceOccurrences } = await import("../../../packages/host/dist/analyses/body/source.js");
  const { fieldRefinementsOf } = await import("../../../packages/host/dist/ir-facts/index.js");
  const { sameInstance } = await import("../../../packages/host/dist/ir-types/index.js");
  const { InvocationAccount } = await import("../../../packages/host/dist/dataflow/account.js");
  const fixture = await loadFrontFixture();
  for (const [phase, nested, field, rebind] of [
    ["after", false, "flag"], ["after", false, "other"],
    ["before-comparison", false, "flag"], ["before-comparison", false, "other"],
    ["after", true, "flag"], ["after", true, "other"],
    ["before-comparison", true, "flag"], ["before-comparison", true, "other"],
    ["after", false, "other", true],
  ]) {
    const types = "flag: boolean | undefined; other: boolean | undefined";
    const root = nested ? "saved.part" : "saved";
    const input = analysisInput(fixture, "sdk-minimal", `
      type Box = { ${nested ? `part: { ${types} }` : types} };
      function write(box: Box, other: Box): void { ${nested ? "box.part" : "box"}.${field} = undefined; }
      export function read(box: Box, other: Box): boolean {
        const saved: Box = box;
        if (${root}.flag !== ${phase === "after" ? "undefined" : "(write(saved, other), undefined)"}) {
          ${rebind ? "box = other;" : ""}
          ${phase !== "after" ? "" : nested ? "write(saved, other);" : "const effect: boolean = (write(saved, other), false);"}
          return ${root}.flag;
        }
        return false;
      }
    `, ["read"]);
    const result = analyzeHostProgram(input);
    assert.equal(result.kind, "ok", JSON.stringify(result.diagnostics));
    const chapter = result.value.modules.find(row => row.module === input.snapshot.entryPoint);
    const body = chapter.bodies.find(row => row.kind === "selected" && row.instance.body.includes(";read];function;0]"));
    const guard = body.tir.root.statements.nodes[1];
    const output = guard.thenStatement.statements.nodes.at(-1);
    const node = output.expression.id;
    const named = field === "flag" && phase === "after";
    const oldSample = field === "flag" && phase === "before-comparison";
    const effect = guard.thenStatement.statements.nodes.at(-2);
    const anchor = !named ? null : nested ? effect.expression : effect.declarationList.declarations.nodes[0];
    const expected = named
      ? { kind: "unproven", node, guards: [guard.expression.id],
        reason: { kind: "invalidated", sites: [{ kind: "call", at: { body: body.tir.body, node: anchor.id } }] } }
      : oldSample ? { kind: "unproven", node, guards: [], reason: {
        kind: "guard-not-proven", detail: "No qualifying presence guard on every reaching path.",
      } } : { kind: "proven", node, guards: [guard.expression.id] };
    const label = `${phase} ${nested ? "nested" : "flat"} ${field}${rebind ? " with original receiver reassigned" : ""}`;
    assert.deepEqual(body.facts[0].refinements.refinements, [expected], label);
    const checks = body.mir.blocks.map(row => row.terminator).filter(row => row.kind === "check");
    assert.deepEqual(checks.map(row => [row.tir.node, body.mir.places[row.place].base.projection.kind]), [[node, "refined"]], label);
    if (!named || nested) continue;
    const captured = captureSourceBarrier(input);
    assert.equal(captured.kind, "ok");
    const occurrences = sourceOccurrences(body.tir, createAccount(limits));
    assert.equal(occurrences.kind, "complete");
    checkReachedProofCuts(InvocationAccount.stateOf, account => fieldRefinementsOf(account, body.mir, 2, {
      sourceOf: node => occurrences.value.get(node),
      callBindings: { lexical: body.tir.lexicalBindings,
        scopeOf: owner => captured.value.descriptions.get(owner)?.generics ?? null },
      summaryAt: (block, operation) => {
        assert.equal(operation, body.mir.blocks[block].terminator);
        assert.equal(operation.callee.kind, "body");
        const summary = result.value.index.summaries.find(row => row.key.kind === "body" && row.key.execution.provided === 0
          && sameInstance(row.key.execution.instance, operation.callee.instance));
        assert.ok(summary);
        return { kind: "complete", value: summary };
      },
    }), [expected], label);
  }
}

export async function checkFieldStoreAcrossCall() {
  const { loadFrontFixture } = await import("./front/checked-module.mjs");
  const { analysisInput } = await import("./front/analysis-input.mjs");
  const { analyzeHostProgram } = await import("../../../packages/host/dist/pipeline/index.js");
  const { captureSourceBarrier } = await import("../../../packages/host/dist/pipeline/source-barrier.js");
  const { sourceOccurrences } = await import("../../../packages/host/dist/analyses/body/source.js");
  const { fieldRefinementsOf } = await import("../../../packages/host/dist/ir-facts/index.js");
  const { sameInstance } = await import("../../../packages/host/dist/ir-types/index.js");
  const { InvocationAccount } = await import("../../../packages/host/dist/dataflow/account.js");
  const fixture = await loadFrontFixture();
  for (const [label, parameter, argument, effect, field, loop, rebind, extraCall = false] of [
    ["read-only call", "box: Box", "box", "", null, false, false],
    ["call writes the guarded field", "box: Box", "box", "box.part.flag = undefined;", "flag", false, false],
    ["call writes a disjoint field", "box: Box", "box", "box.counter = true;", "counter", false, false],
    ["a saved destination survives multiple disjoint calls", "part: Part", "box.part", "part.other = true;", "other", false, false, true],
    ["projected sibling effect in a loop", "part: Part", "box.part", "part.other = true;", "other", true, false],
    ["projected conflicting effect", "part: Part", "box.part", "part.flag = undefined;", "flag", false, false],
    ["possibly aliased rebind in a loop", "part: Part", "chosen.part", "part.flag = undefined;", "flag", true, true],
  ]) {
    const input = analysisInput(fixture, "sdk-minimal", `
      type Part = { flag: boolean | undefined; other: boolean | undefined };
      type Box = { part: Part; counter: boolean };
      ${extraCall ? "function prepare(box: Box): void { box.counter = true; }" : ""}
      function effect(${parameter}): void { ${effect} }
      export function read(box: Box, replacement: Box, iterate: boolean): boolean {
        ${rebind ? "let chosen: Box = box;" : ""}
        if (box.part.flag !== undefined) {
          ${loop ? "while (iterate) {" : ""}
          ${rebind ? "if (replacement.counter) chosen = replacement;" : ""}
          ${rebind ? "chosen" : "box"}.part.other = (${extraCall ? "prepare(box), " : ""}effect(${argument}), undefined);
          ${loop ? "}" : ""}
          return box.part.flag;
        }
        return false;
      }
    `, ["read"]);
    const answer = analyzeHostProgram(input);
    assert.equal(answer.kind, "ok", JSON.stringify(answer.diagnostics));
    const chapter = answer.value.modules.find(row => row.module === input.snapshot.entryPoint);
    const body = chapter.bodies.find(row => row.kind === "selected" && row.instance.body.includes(";read];function;0]"));
    const guard = body.tir.root.statements.nodes.find(row => row.kind === "IfStatement");
    const node = guard.thenStatement.statements.nodes.at(-1).expression.id;
    const [calling] = body.mir.blocks.filter(row => row.terminator.kind === "call" && row.terminator.callee.kind === "direct"
      && row.terminator.callee.resolution.activation.body.includes(";effect];function;0]"));
    const call = calling.terminator;
    assert.equal(call.callee.kind, "direct");
    const summary = answer.value.index.summaries.find(row => row.key.kind === "body" && row.key.execution.provided === call.arguments.length
      && sameInstance(row.key.execution.instance, call.callee.resolution.activation));
    const writes = summary.parameters[0].writes;
    assert.equal(writes.kind, "complete");
    assert.deepEqual(writes.paths.map(path => summary.arena.projections[path].projection.member.decision.key.value), field === null ? [] : [field]);
    const [checked] = body.mir.blocks.filter(row => row.terminator.kind === "check");
    assert.equal(checked.terminator.tir.node, node);
    assert.equal(body.mir.places[checked.terminator.place].base.projection.kind, "refined");
    const fieldAt = place => body.mir.places[place].base.projection?.member?.decision.key.value;
    const store = body.mir.blocks.flatMap(row => row.statements)
      .find(row => row.kind === "assign" && fieldAt(row.place) === "other");
    assert.ok(store);
    const saving = !extraCall ? calling : body.mir.blocks.find(row => row.terminator.kind === "call"
      && row.terminator.callee.kind === "direct" && row.terminator.callee.resolution.activation.body.includes(";prepare];function;0]"));
    if (extraCall) assert.equal(saving.terminator.next, calling.id);
    const saved = saving.statements.find(row => row.kind === "assign" && row.place === body.mir.places[store.place].base.place);
    assert.equal(saved?.value.kind, "use");
    assert.equal(saved.value.operand.kind, "place");
    assert.equal(fieldAt(saved.value.operand.place), "part");
    const rows = body.facts[0].refinements.refinements;
    const [row] = rows;
    assert.equal(rows.length, 1);
    assert.equal(row.node, node);
    assert.deepEqual(row.guards, [guard.expression.id]);
    if (field === "flag") {
      assert.equal(row.kind, "unproven");
      assert.equal(row.reason.kind, "invalidated");
      assert.deepEqual(row.reason.sites, [
        ...(rebind ? [{ kind: "write", at: store.tir }] : []),
        { kind: "call", at: call.tir },
      ]);
    } else {
      assert.equal(row.kind, "proven");
    }
    const captured = captureSourceBarrier(input);
    assert.equal(captured.kind, "ok");
    const occurrences = sourceOccurrences(body.tir, createAccount(limits));
    assert.equal(occurrences.kind, "complete");
    const summaries = new Map();
    for (const block of body.mir.blocks) {
      const operation = block.terminator;
      if (operation.kind !== "call") continue;
      assert.ok(operation.callee.kind === "body" || operation.callee.kind === "direct");
      const instance = operation.callee.kind === "body" ? operation.callee.instance : operation.callee.resolution.activation;
      const provided = operation.callee.kind === "body" ? 0 : operation.arguments.length;
      const completed = answer.value.index.summaries.find(row => row.key.kind === "body" && row.key.execution.provided === provided
        && sameInstance(row.key.execution.instance, instance));
      assert.ok(completed);
      summaries.set(operation, completed);
    }
    checkReachedProofCuts(InvocationAccount.stateOf, account => fieldRefinementsOf(account, body.mir, 3, {
      sourceOf: occurrence => occurrences.value.get(occurrence),
      callBindings: { lexical: body.tir.lexicalBindings,
        scopeOf: owner => captured.value.descriptions.get(owner)?.generics ?? null },
      summaryAt: (block, operation) => {
        assert.equal(accountFailure(account), null);
        assert.equal(body.mir.blocks[block].terminator === operation, true);
        assert.ok(summaries.has(operation));
        return { kind: "complete", value: summaries.get(operation) };
      },
    }), rows, label);
  }
}

export async function checkSavedProjectionWithPlacedCaptures() {
  const { loadFrontFixture } = await import("./front/checked-module.mjs");
  const { analysisInput } = await import("./front/analysis-input.mjs");
  const { analyzeHostProgram } = await import("../../../packages/host/dist/pipeline/index.js");
  const input = analysisInput(await loadFrontFixture(), "sdk-minimal", `
    type Part = { flag: boolean | undefined; other: boolean | undefined };
    type Box = { part: Part; counter: boolean };
    function prepare(box: Box): boolean { box.counter = true; return true; }
    function effect(part: Part, ignored: boolean): void { part.other = true; }
    export function read(box: Box): boolean {
      let changed: boolean = false;
      const placed = (changed = true);
      const copied = !placed;
      if (box.part.flag !== undefined) {
        box.part.other = (effect(box.part, prepare(box)), undefined);
        return box.part.flag && changed;
      }
      return copied;
    }
  `, ["read"]);
  const result = analyzeHostProgram(input);
  assert.equal(result.kind, "ok");
  assert.deepEqual(result.diagnostics, []);
  const chapter = result.value.modules.find(row => row.module === input.snapshot.entryPoint);
  const body = chapter.bodies.find(row => row.kind === "selected" && row.instance.body.includes(";read];function;0]"));
  const { mir, facts: [facts] } = body;
  const operations = mir.blocks.map(row => row.terminator);
  const captures = operations.flatMap(row => row.kind === "call" && row.callee.kind === "body" ? row.callee.captures : []);
  assert.deepEqual(captures.map(row => row.capture), ["captured-location", "captured-value"]);
  const changed = mir.places[captures[0].place].base;
  assert.equal(changed.kind, "local");
  const source = mir.locals[changed.local].source;
  assert.equal(source.body, body.tir.body);
  assert.equal(body.tir.locals[source.local].name, "changed");
  assert.deepEqual(facts.arena.cells.map(row => row.role), [{ kind: "local", local: changed.local }]);

  const call = operations.find(row => row.kind === "call" && row.callee.kind === "direct" &&
    row.callee.resolution.activation.body.includes(";effect];function;0]"));
  const argument = call.arguments[0];
  assert.equal(argument.operand.kind, "place");
  const temporary = argument.operand.place;
  assert.equal(captures.some(row => row.place === temporary), false);
  const assignments = mir.blocks.flatMap(block => block.statements.filter(row => row.kind === "assign" && row.place === temporary));
  assert.equal(assignments.length, 1);
  assert.equal(assignments[0].value.kind, "use");
  assert.equal(assignments[0].value.operand.kind, "place");
  const projection = mir.places[assignments[0].value.operand.place].base;
  assert.equal(projection.kind, "place");
  assert.equal(projection.projection.kind, "field");
  assert.equal(projection.projection.member.decision.key.value, "part");
  const read = facts.origins.reads.find(row => row.place === temporary);
  const origins = facts.arena.origins[read.origins];
  assert.equal(origins.kind, "complete");
  assert.equal(origins.includesAbsence, false);
  assert.equal(origins.producers.length, 1);
  const bound = facts.arena.boundProducers[origins.producers[0]];
  const producer = facts.arena.producers[bound.producer];
  assert.equal(producer.kind, "parameter");
  assert.equal(producer.index, 0);
  assert.equal(facts.arena.projections[producer.path].projection.member.decision.primary, projection.projection.member.decision.primary);
  assert.deepEqual(facts.refinements.refinements.map(row => row.kind), ["proven"]);
}

export async function checkCapturedFieldRefinement() {
  const { sourceOccurrences } = await import("../../../packages/host/dist/analyses/body/source.js");
  const { InvocationAccount } = await import("../../../packages/host/dist/dataflow/account.js");
  const { fieldRefinementsOf } = await import("../../../packages/host/dist/ir-facts/index.js");
  const { checkedSourceObjectFieldsOf } = await import("../../../packages/host/dist/ir-hir/index.js");
  const { readType, sameInstance } = await import("../../../packages/host/dist/ir-types/index.js");
  const { analyzeHostProgram } = await import("../../../packages/host/dist/pipeline/index.js");
  const { captureSourceBarrier } = await import("../../../packages/host/dist/pipeline/source-barrier.js");
  const { analysisInput } = await import("./front/analysis-input.mjs");
  const { loadFrontFixture } = await import("./front/checked-module.mjs");
  const fixture = await loadFrontFixture();
  for (const [initializer, writtenField] of [["box.other = undefined", "other"], ["clearOther(box)", "other"], ["clearFlag(box)", "flag"]]) {
    const input = analysisInput(fixture, "sdk-minimal", `
      type Box = { flag: boolean | undefined; other: boolean | undefined };
      function clearOther(box: Box): void { box.other = undefined; }
      function clearFlag(box: Box): void { box.flag = undefined; }
      export function read(box: Box): boolean {
        if (box.flag !== undefined) { const effect: boolean = (${initializer}, false); return box.flag; }
        return false;
      }
    `, ["read"]);
    const published = analyzeHostProgram(input);
    assert.equal(published.kind, "ok", JSON.stringify(published.diagnostics));
    const chapter = published.value.modules.find(row => row.module === input.snapshot.entryPoint);
    const body = chapter.bodies.find(row => row.kind === "selected" && row.tir.root.statements?.nodes[0]?.kind === "IfStatement");
    const [condition] = body.tir.root.statements.nodes;
    const [declaration, returned] = condition.thenStatement.statements.nodes;
    const placement = declaration.declarationList.declarations.nodes[0];
    const call = body.mir.blocks.find(block => block.terminator.kind === "call" && block.terminator.tir.node === placement.id).terminator;
    assert.equal(call.callee.kind, "body");
    const source = body.tir.params[0].tsonic.local;
    assert.equal(call.callee.captures.length, 1);
    const [capture] = call.callee.captures;
    assert.deepEqual([capture.capture, capture.local], ["captured-location", source]);
    assert.equal(body.mir.locals[body.mir.places[capture.place].base.local].source.local, source.local);
    const effect = published.value.index.summaries.find(row => row.key.kind === "body" && row.key.execution.provided === 0
      && sameInstance(row.key.execution.instance, call.callee.instance));
    const [capturedEffect] = effect.captures;
    assert.deepEqual([effect.writes.length, capturedEffect.index, capturedEffect.writes],
      [0, 0, { kind: "complete", paths: [0] }]);
    const [path] = effect.arena.projections;
    assert.deepEqual([path.parent, path.projection.kind, path.projection.member.decision.key], [null, "field", { kind: "text", value: writtenField }]);
    const checked = body.mir.blocks.find(block => block.terminator.kind === "check" && block.terminator.tir.node === returned.expression.id).terminator;
    assert.equal(body.mir.places[checked.place].base.projection.kind, "refined");
    const positions = { node: checked.tir.node, guards: [condition.expression.id] };
    const expected = writtenField === "flag" ? { ...positions, kind: "unproven",
      reason: { kind: "invalidated", sites: [{ kind: "call", at: call.tir }] } } : { ...positions, kind: "proven" };
    assert.deepEqual(body.facts[0].refinements.refinements, [expected]);

    const captured = captureSourceBarrier(input);
    assert.equal(captured.kind, "ok");
    const domain = captured.value.checked;
    if (initializer.startsWith("box.")) {
      const owned = domain.bodies.get(call.callee.instance.body);
      const access = owned.root.expression.left.left;
      const reads = { nodeOf: domain.nodeOf, itemOf: definition => domain.nodeOf(domain.declarationSourceOf(definition)),
        typeOf: type => readType(captured.value.types, type), bindingOf: captured.value.bindingOf };
      let work = 0;
      let lookup = null;
      const holding = checkedSourceObjectFieldsOf(owned, { ...reads, admit: units => { work += units; return true; }, bodyOf: id => {
        assert.equal(id, source.body);
        assert.equal(lookup, null);
        lookup = work;
        return domain.bodies.get(id) ?? null;
      } }).field(access);
      assert.deepEqual(holding.local, source);
      assert.deepEqual(holding.occurrence, { body: owned.body, node: access.id });
      assert.ok(lookup > 0);
      const cut = lookup - 1;
      work = 0;
      assert.equal(checkedSourceObjectFieldsOf(owned, {
        ...reads, admit: units => { work += units; return work <= cut; }, bodyOf: () => assert.fail("unadmitted owning body"),
      }).field(access), null);
      const foreign = [...domain.bodies.values()].find(row => row.owner.endsWith(";clearOther]"));
      assert.equal(foreign.locals[0].checkerSlot.value, domain.bodies.get(source.body).locals[source.local].checkerSlot.value);
      assert.equal(checkedSourceObjectFieldsOf(owned, { ...reads, admit: () => true, bodyOf: id => {
        assert.equal(id, source.body);
        return foreign;
      } }).field(access), null);
    }
    const indexed = sourceOccurrences(body.tir, createAccount(limits));
    assert.equal(indexed.kind, "complete");
    const run = (account, offered = effect) => fieldRefinementsOf(account, body.mir, body.facts[0].execution.provided, {
      sourceOf: node => indexed.value.get(node), callBindings: { lexical: body.tir.lexicalBindings,
        scopeOf: definition => captured.value.descriptions.get(definition)?.generics ?? null }, summaryAt: (block, term) => {
        assert.equal(term === call && body.mir.blocks[block].terminator === term, true);
        return { kind: "complete", value: offered };
      },
    });
    checkReachedProofCuts(InvocationAccount.stateOf, run, [expected], initializer);
    if (initializer.startsWith("box.")) {
      const crossed = published.value.index.summaries.find(row => row.key.kind === "body"
        && sameInstance(row.key.execution.instance, body.instance));
      assert.ok(crossed);
      const unqualified = run(createAccount(limits), crossed);
      assert.equal(unqualified.kind, "complete");
      assert.equal(unqualified.value[0].kind, "unproven");
    }
  }
}

export async function checkNativeFieldRefinement() {
  const { sourceOccurrences } = await import("../../../packages/host/dist/analyses/body/source.js");
  const { InvocationAccount } = await import("../../../packages/host/dist/dataflow/account.js");
  const { fieldRefinementsOf, parseFacts, printFacts } = await import("../../../packages/host/dist/ir-facts/index.js");
  const { sameInstance } = await import("../../../packages/host/dist/ir-types/index.js");
  const { analysisInput } = await import("./front/analysis-input.mjs");
  const { analyzeHostProgram } = await import("../../../packages/host/dist/pipeline/index.js");
  const { captureSourceBarrier } = await import("../../../packages/host/dist/pipeline/source-barrier.js");
  const { pipelineWiring } = await import("../../../packages/host/dist/pipeline/wiring.js");
  const { loadFrontFixture } = await import("./front/checked-module.mjs");
  const fixture = await loadFrontFixture();
  for (const writtenField of [null, "other", "flag"]) {
    const writes = writtenField === "flag";
    const branch = writtenField === "other"
      ? "if (undefined === box.flag) return false; else { inspect(box); return box.flag; }"
      : "if (box.flag !== undefined) { inspect(box); return box.flag; } return false;";
    const input = analysisInput(fixture, "sdk-minimal", `
      type Box = { flag: boolean | undefined; other: boolean | undefined };
      function inspect(box: Box): void { ${writtenField === null ? "" : `box.${writtenField} = undefined;`} }
      export function read(box: Box): boolean {
        ${branch}
      }
    `, ["read"]);
    const result = analyzeHostProgram(input);
    assert.equal(result.kind, "ok", JSON.stringify(result.diagnostics));
    const chapter = result.value.modules.find(row => row.module === input.snapshot.entryPoint);
    const selected = chapter.bodies.find(row => row.kind === "selected" && row.tir.root.kind === "Block"
      && row.tir.root.statements.nodes[0]?.kind === "IfStatement");
    const conditional = selected.tir.root.statements.nodes[0];
    const iteration = writtenField === "other" ? conditional.elseStatement : conditional.thenStatement;
    const [call, returned] = iteration.statements.nodes;
    const access = returned.expression;
    const check = selected.mir.blocks.find(block => block.terminator.kind === "check" && block.terminator.tir.node === access.id)?.terminator;
    assert.equal(check?.kind, "check");
    assert.equal(selected.mir.places[check.place].base.projection.kind, "refined");
    const positions = { node: access.id, guards: [conditional.expression.id] };
    const expected = writes ? {
      ...positions, kind: "unproven", reason: {
        kind: "invalidated", sites: [{ kind: "call", at: { body: selected.tir.body, node: call.expression.id } }],
      },
    } : { ...positions, kind: "proven" };
    const [facts] = selected.facts;
    assert.deepEqual(facts.refinements.refinements, [expected]);
    const printed = parseFacts(printFacts(facts));
    assert.equal(printed.kind, "parsed");
    assert.deepEqual(printed.value.refinements.refinements, [expected], "the published check proof retains the exact qualified cause");
    if (!writes) continue;
    const round = pipelineWiring.bodyAnalysis.analyzeBodyRound;
    try {
      pipelineWiring.bodyAnalysis.analyzeBodyRound = (deps, roundInput) => {
        const result = round(deps, roundInput);
        if (result.kind !== "complete" || result.value.kind !== "ok" || !("facts" in result.value.value)) return result;
        const pair = result.value.value;
        if (!pair.facts.refinements.refinements.some(row => row.kind === "unproven" && row.reason.kind === "invalidated")) return result;
        const refinements = pair.facts.refinements.refinements.map(row => ({ kind: "proven", node: row.node, guards: row.guards }));
        return { ...result, value: { ...result.value, value: { ...pair, facts: { ...pair.facts,
          refinements: { ...pair.facts.refinements, refinements } } } } };
      };
      assert.throws(() => analyzeHostProgram(input), /Facts handoff: field-refinement-proof-exact/);
    } finally {
      pipelineWiring.bodyAnalysis.analyzeBodyRound = round;
    }
    const source = sourceOccurrences(selected.tir, createAccount(limits));
    assert.equal(source.kind, "complete");
    const captured = captureSourceBarrier(input);
    assert.equal(captured.kind, "ok");
    const proofInput = { sourceOf: node => source.value.get(node),
      callBindings: { lexical: selected.tir.lexicalBindings,
        scopeOf: definition => captured.value.descriptions.get(definition)?.generics ?? null }, summaryAt: (_block, operation) => {
      assert.equal(operation.callee.kind, "direct");
      const activation = operation.callee.resolution.activation;
      const summary = result.value.index.summaries.find(row => row.key.kind === "body"
        && row.key.execution.instance.body === activation.body && row.key.execution.provided === 1);
      assert.ok(summary);
      return { kind: "complete", value: summary };
    } };
    const run = account => fieldRefinementsOf(account, selected.mir, facts.execution.provided, proofInput);
    const probe = createAccount(limits);
    assert.deepEqual(run(probe), { kind: "complete", value: [expected] });
    const { work, entries } = InvocationAccount.stateOf(probe);
    assert.deepEqual(run(createAccount({ maximumWork: work, maximumResultEntries: entries })), { kind: "complete", value: [expected] });
    let callReadAt = null;
    let effectReads = 0;
    const observeCall = account => fieldRefinementsOf(account, selected.mir, facts.execution.provided, { ...proofInput,
      summaryAt: (block, operation) => {
        const offered = proofInput.summaryAt(block, operation);
        const summary = offered.value;
        assert.equal(summary.captures.length, 0);
        assert.equal(summary.parameters.length, 1);
        const [effect] = summary.parameters;
        const parameters = [effect];
        Object.defineProperty(parameters, 0, { get: () => { effectReads += 1; return effect; } });
        callReadAt = InvocationAccount.stateOf(account).work;
        return { ...offered, value: { ...summary, parameters } };
      } });
    const observed = createAccount({ maximumWork: work, maximumResultEntries: entries });
    assert.deepEqual(observeCall(observed), { kind: "complete", value: [expected] });
    assert.equal(effectReads, 1);
    assert.ok(callReadAt !== null);
    const callPrefix = callReadAt;
    for (const paidRow of [false, true]) {
      effectReads = 0;
      const account = createAccount({ maximumWork: callPrefix + (paidRow ? 2 : 1), maximumResultEntries: entries });
      const stopped = observeCall(account);
      assert.equal(callReadAt, callPrefix);
      assert.equal(stopped.kind, "resource-limit");
      assert.equal(stopped.dimension, "work");
      assert.equal(stopped === accountFailure(account), true);
      assert.equal(effectReads, paidRow ? 1 : 0);
      assert.equal(observeCall(account) === stopped, true);
      assert.equal(effectReads, paidRow ? 1 : 0);
    }
    for (const [dimension, caps] of [["work", { maximumWork: work - 1, maximumResultEntries: entries }],
      ["result-entries", { maximumWork: work, maximumResultEntries: entries - 1 }]]) {
      const account = createAccount(caps);
      const stopped = run(account);
      assert.equal(stopped.kind, "resource-limit");
      assert.equal(stopped.dimension, dimension);
      assert.equal(stopped === accountFailure(account), true);
      const unreadInput = new Proxy({}, { get() { throw new Error("a stopped field proof must not read MIR"); } });
      assert.equal(fieldRefinementsOf(account, unreadInput, facts.execution.provided, proofInput) === stopped, true);
    }
  }

  for (const [member, throughCall, proven] of [
    ["left.other", false, true], ["left.other", true, true],
    ["spare", false, true], ["spare", true, true],
    ["left.flag", true, false], ["right.flag", false, false], ["right.flag", true, false],
  ]) {
    const write = `box.${member} = undefined;`;
    const input = analysisInput(fixture, "sdk-minimal", `
      type Box = { left: { flag: boolean | undefined; other: boolean | undefined };
        right: { flag: boolean | undefined; other: boolean | undefined }; spare: boolean | undefined };
      ${throughCall ? `function inspect(box: Box): void { ${write} }` : ""}
      export function read(box: Box): boolean {
        if (box.left.flag !== undefined) { ${throughCall ? "inspect(box);" : write} return box.left.flag; }
        return false;
      }
    `, ["read"]);
    const result = analyzeHostProgram(input);
    assert.equal(result.kind, "ok", `${member}: ${JSON.stringify(result.diagnostics)}`);
    const chapter = result.value.modules.find(row => row.module === input.snapshot.entryPoint);
    const selected = chapter.bodies.find(row => row.kind === "selected" && row.instance.body.includes(";read];function;0]"));
    const [conditional] = selected.tir.root.statements.nodes;
    const [intervention, returned] = conditional.thenStatement.statements.nodes;
    const at = { body: selected.tir.body, node: intervention.expression.id };
    const node = returned.expression.id;
    const checks = selected.mir.blocks.map(block => block.terminator).filter(row => row.kind === "check" && row.tir.node === node);
    assert.equal(checks.length, 1);
    assert.equal(selected.mir.places[checks[0].place].base.projection.kind, "refined");
    const position = { node, guards: [conditional.expression.id] };
    const expected = proven ? { kind: "proven", ...position } : { kind: "unproven", ...position,
      reason: { kind: "invalidated", sites: [{ kind: throughCall ? "call" : "write", at }] } };
    const [facts] = selected.facts;
    assert.deepEqual(facts.refinements.refinements, [expected], `${member}, via call = ${throughCall}`);
    const owner = throughCall ? ";inspect];function;0]" : ";read];function;0]";
    const summary = result.value.index.summaries.find(row => row.key.kind === "body" && row.key.execution.instance.body.includes(owner));
    const [path] = summary.parameters[0].writes.paths;
    const stored = summary.arena.projections[path];
    const writtenFields = stored.parent === null ? [stored] : [summary.arena.projections[stored.parent], stored];
    assert.equal(writtenFields.map(row => row.projection.member.decision.key.value).join("."), member);
    if (member !== "left.other" || !throughCall) continue;

    const source = sourceOccurrences(selected.tir, createAccount(limits));
    assert.equal(source.kind, "complete");
    const captured = captureSourceBarrier(input);
    assert.equal(captured.kind, "ok");
    const proofInput = { sourceOf: node => source.value.get(node), callBindings: { lexical: selected.tir.lexicalBindings,
      scopeOf: definition => captured.value.descriptions.get(definition)?.generics ?? null }, summaryAt: (block, operation) => {
      assert.equal(selected.mir.blocks[block].terminator === operation, true);
      assert.deepEqual(operation.tir, at);
      return { kind: "complete", value: summary };
    } };
    const run = account => fieldRefinementsOf(account, selected.mir, facts.execution.provided, proofInput);
    checkReachedProofCuts(InvocationAccount.stateOf, run, [expected], "nested sibling call write");
  }

  const ancestor = analysisInput(fixture, "sdk-minimal", `
    type Box = { left: { flag: boolean | undefined } | null };
    function clear(box: Box): void { box.left = null; }
    export function read(box: Box): boolean {
      if (box.left !== null) {
        if (box.left.flag !== undefined) { clear(box); return box.left.flag; }
      }
      return false;
    }
  `, ["read"]);
  const result = analyzeHostProgram(ancestor);
  assert.equal(result.kind, "ok", JSON.stringify(result.diagnostics));
  const chapter = result.value.modules.find(row => row.module === ancestor.snapshot.entryPoint);
  const selected = chapter.bodies.find(row => row.kind === "selected" && row.instance.body.includes(";read];function;0]"));
  const [outer] = selected.tir.root.statements.nodes;
  const [inner] = outer.thenStatement.statements.nodes;
  const [clear, returned] = inner.thenStatement.statements.nodes;
  const reason = { kind: "invalidated", sites: [{ kind: "call", at: { body: selected.tir.body, node: clear.expression.id } }] };
  const [facts] = selected.facts;
  const expectedAncestor = [
    { kind: "proven", node: inner.expression.left.expression.id, guards: [outer.expression.id] },
    { kind: "unproven", node: returned.expression.id, guards: [inner.expression.id], reason },
    { kind: "unproven", node: returned.expression.expression.id, guards: [outer.expression.id], reason },
  ];
  assert.deepEqual(facts.refinements.refinements, expectedAncestor);
  const checks = selected.mir.blocks.map(row => row.terminator).filter(row => row.kind === "check");
  assert.deepEqual(new Set(checks.map(check => check.tir.node)), new Set(facts.refinements.refinements.map(row => row.node)));
  const sourceAncestor = sourceOccurrences(selected.tir, createAccount(limits));
  assert.equal(sourceAncestor.kind, "complete");
  const capturedAncestor = captureSourceBarrier(ancestor);
  assert.equal(capturedAncestor.kind, "ok");
  checkReachedProofCuts(InvocationAccount.stateOf, account => fieldRefinementsOf(account, selected.mir, facts.execution.provided, {
    sourceOf: node => sourceAncestor.value.get(node),
    callBindings: { lexical: selected.tir.lexicalBindings,
      scopeOf: definition => capturedAncestor.value.descriptions.get(definition)?.generics ?? null },
    summaryAt: (block, operation) => {
      assert.equal(selected.mir.blocks[block].terminator === operation, true);
      assert.deepEqual(operation.tir, reason.sites[0].at);
      assert.equal(operation.callee.kind, "direct");
      const summary = result.value.index.summaries.find(row => row.key.kind === "body"
        && sameInstance(row.key.execution.instance, operation.callee.resolution.activation) && row.key.execution.provided === 1);
      assert.ok(summary);
      return { kind: "complete", value: summary };
    },
  }), expectedAncestor, "replaced ancestor call write");

  for (const [name, statements, state] of [
    ["exit", "if (choose) { box = replacement; return false; } if (box.flag !== undefined) return box.flag;", "proven"],
    ["before", "box = replacement; if (box.flag !== undefined) return box.flag;", "proven"],
    ["join", "if (choose) box = replacement; if (box.flag !== undefined) return box.flag;", "proven"],
    ["saved", "const saved = box; box = replacement; if (saved.flag !== undefined) return saved.flag;", "proven"],
    ["alias", "const saved = box; box = replacement; if (saved.flag !== undefined) { clear(box); return saved.flag; }", "invalidated"],
    ["loop", "for (let i = 0; i < 2; ++i) { if (choose) box = replacement; if (box.flag !== undefined) return box.flag; }", "proven"],
    ["stale-field", "if (box.flag !== (clear(box), undefined)) return box.flag;", "stale"],
    ["stale-possible-alias", "if (box.flag !== (clear(replacement), undefined)) return box.flag;", "stale"],
    ["pure", "if (box.flag !== (pure(), undefined)) return box.flag;", "proven"],
    ["sibling-during-comparison", "if (box.flag !== (clearOther(box), undefined)) return box.flag;", "proven"],
    ["direct-sibling-during-comparison", "if (box.flag !== (box.other = undefined, undefined)) return box.flag;", "proven"],
    ["direct-same-field-during-comparison", "const saved = box; if (box.flag !== (saved.flag = undefined, undefined)) return box.flag;", "stale"],
    ["stale-receiver", "if (box.flag !== (box = replacement, undefined)) return box.flag;", "stale"],
  ]) {
    const original = analysisInput(fixture, "sdk-minimal", `
      type Box = { flag: boolean | undefined; other: boolean | undefined };
      function clear(box: Box): void { box.flag = undefined; }
      function clearOther(box: Box): void { box.other = undefined; }
      function pure(): void {}
      export function read(box: Box, replacement: Box, choose: boolean): boolean {
        ${statements}
        return false;
      }
    `, ["read"]);
    const native = original.snapshot.nativeFacts;
    const input = { ...original, snapshot: { ...original.snapshot, nativeFacts: { ...native,
      integerOverflow: [{ carrier: "int64", operation: "increment", result: "int64", law: "wrap" }],
    } } };
    const result = analyzeHostProgram(input);
    assert.equal(result.kind, "ok", `${name}: ${JSON.stringify(result.diagnostics)}`);
    const chapter = result.value.modules.find(row => row.module === input.snapshot.entryPoint);
    const selected = chapter.bodies.find(row => row.kind === "selected" && row.instance.body.includes(";read];function;0]"));
    const root = selected.tir.root.statements.nodes;
    const rows = name === "loop" ? root[0].statement.statements.nodes : root;
    const conditional = rows.filter(row => row.kind === "IfStatement").at(-1);
    const returned = conditional.thenStatement.kind === "Block" ? conditional.thenStatement.statements.nodes.at(-1) : conditional.thenStatement;
    const node = returned.expression.id;
    assert.equal(selected.mir.blocks.some(row => row.terminator.kind === "check" && row.terminator.tir.node === node), true, name);
    const callBlock = selected.mir.blocks.find(row => row.terminator.kind === "call" && row.terminator.callee.kind === "direct");
    const guards = state === "stale" ? [] : [conditional.expression.id];
    const reason = state === "invalidated" ? { kind: "invalidated", sites: [{ kind: "call", at: callBlock.terminator.tir }] }
      : { kind: "guard-not-proven", detail: "No qualifying presence guard on every reaching path." };
    const [facts] = selected.facts;
    const expected = state === "proven" ? { kind: "proven", node, guards } : { kind: "unproven", node, guards, reason };
    assert.deepEqual(facts.refinements.refinements, [expected], name);
    if (name === "stale-field" || name === "stale-possible-alias" || name === "pure" || name === "sibling-during-comparison") {
      const guard = conditional.expression;
      const sample = callBlock.statements.find(row => row.kind === "assign" && row.tir.node === guard.left.id);
      assert.equal(sample.value.kind, "use");
      assert.equal(selected.mir.places[sample.value.operand.place].base.tir.node, guard.left.id);
      const compared = selected.mir.blocks[callBlock.terminator.next].statements.find(row => row.kind === "assign" && row.tir.node === guard.id);
      assert.deepEqual(compared.value.left, { kind: "place", place: sample.place });
    } else if (name.startsWith("direct-") && name.endsWith("-during-comparison")) {
      const guard = conditional.expression;
      const authoredWrite = guard.right.expression.left;
      const block = selected.mir.blocks.find(row => row.terminator.kind === "switch" && row.terminator.operand.kind === "place"
        && row.statements.some(statement => statement.kind === "assign" && statement.tir.node === guard.id
          && statement.place === row.terminator.operand.place));
      const sample = block.statements.findIndex(row => row.kind === "assign" && row.tir.node === guard.left.id);
      const write = block.statements.findIndex(row => row.kind === "assign" && row.tir.node === authoredWrite.id);
      assert.equal(sample >= 0 && sample < write, true, name);
      const sampled = block.statements[sample];
      assert.equal(sampled.value.kind, "use");
      assert.equal(selected.mir.places[sampled.value.operand.place].base.tir.node, guard.left.id);
      const written = selected.mir.places[block.statements[write].place].base;
      assert.equal(written.projection.member.decision.key.value, state === "proven" ? "other" : "flag");
      assert.deepEqual(block.statements.at(-1).value.left, { kind: "place", place: sampled.place });
    } else if (name !== "saved" && name !== "loop") continue;

    const source = sourceOccurrences(selected.tir, createAccount(limits));
    assert.equal(source.kind, "complete");
    const captured = captureSourceBarrier(input);
    assert.equal(captured.kind, "ok");
    let firstLookup = null;
    const proofInput = { sourceOf: node => source.value.get(node), callBindings: { lexical: selected.tir.lexicalBindings,
      scopeOf: definition => captured.value.descriptions.get(definition)?.generics ?? null } };
    const run = account => fieldRefinementsOf(account, selected.mir, facts.execution.provided, { ...proofInput, summaryAt: (block, operation) => {
      assert.equal(operation === selected.mir.blocks[block].terminator, true);
      const callee = operation.callee.kind === "body" ? operation.callee.instance : operation.callee.resolution.activation;
      const summary = result.value.index.summaries.find(row => row.key.kind === "body" && sameInstance(row.key.execution.instance, callee)
        && row.key.execution.provided === operation.arguments.length);
      assert.ok(summary);
      firstLookup ??= InvocationAccount.stateOf(account).work;
      return { kind: "complete", value: summary };
    } });
    checkReachedProofCuts(InvocationAccount.stateOf, run, [expected], name, () => {
      if (name !== "stale-field") return;
      assert.ok(firstLookup > 0);
      const cutoff = createAccount({ ...limits, maximumWork: firstLookup - 1 });
      firstLookup = null;
      const stopped = run(cutoff);
      assert.equal(stopped.kind, "resource-limit");
      assert.equal(stopped === accountFailure(cutoff), true);
      assert.equal(firstLookup, null);
      assert.equal(run(cutoff) === stopped, true);
      assert.equal(firstLookup, null);
    });
  }
}
