import assert from "node:assert/strict";
import { createAccount } from "../../../packages/host/dist/dataflow/index.js";
import { checkFormalFieldRequirements } from "./front/analysis-input.mjs";

const limits = { maximumWork: 1000000, maximumResultEntries: 1000000 };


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

async function checkWalkthroughLimits(analyze, input, program) {
  const { measureHostAnalysis } = await import("./front/analysis-input.mjs");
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
  const { work, entries: records } = await measureHostAnalysis(input);
  const bounded = (maximumWork, maximumResultEntries) => analyze({ ...input, limits: { ...input.limits,
    dataflow: { maximumWork, maximumResultEntries },
  } });
  assert.equal(bounded(work, records).kind, "ok");
  for (const [limit, maximumWork, maximumResultEntries, maximum] of [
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
  checkFormalFieldRequirements(answer.value, 4, 0);
  await checkWalkthroughLimits(analyzeHostProgram, input, answer.value);
}

export async function checkNativeRefinementWalkthrough() {
  const { loadFrontFixture } = await import("./front/checked-module.mjs");
  const fixture = await loadFrontFixture();
  const { analyzeHostProgram } = await import("../../../packages/host/dist/pipeline/index.js");
  for (const replace of [false, true]) {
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
    const checks = selected.mir.blocks.map(row => row.terminator).filter(row => row.kind === "check");
    const indexCheck = checks.find(row => selected.mir.places[row.place].base.projection.kind === "index");
    const fieldChecks = checks.filter(row => selected.mir.places[row.place].base.projection.kind === "refined");
    assert.equal(checks.length, 3);
    assert.equal(fieldChecks.length, 2);
    const access = loop.statement.statements.nodes.at(-1).expression.right;
    assert.equal(indexCheck.tir.node, access.id);
    const location = selected.mir.places[indexCheck.place].base;
    assert.equal(location.projection.kind, "index");
    const clear = selected.mir.blocks.map(row => row.terminator).find(row => row.kind === "call"
      && row.callee.kind === "direct" && row.callee.resolution.decision.api.declaration.includes(";clear]"));
    assert.ok(clear);
    assert.deepEqual(fieldChecks.map(check => check.tir.node), [
      guard.thenStatement.statements.nodes[1].expression.right.expression.id,
      guard.thenStatement.statements.nodes[3].expression.right.expression.id,
    ]);
    checkFormalFieldRequirements(result.value, 3, 0);
    await checkWalkthroughLimits(analyzeHostProgram, prepared, result.value);
  }
}


export async function checkNativeCountedLoopProofs() {
  const { sourceOccurrences } = await import("../../../packages/host/dist/analyses/body/source.js");
  const { analysisInput } = await import("./front/analysis-input.mjs");
  const { analyzeHostProgram } = await import("../../../packages/host/dist/pipeline/index.js");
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
    const loop = selected.tir.root.statements.nodes.find(node => node.kind === "ForStatement");
    const [counter] = loop.initializer.declarations.nodes;
    const initializer = chapter.bodies.find(row => row.kind === "selected" && row.tir.body === counter.tsonic.initializer);
    assert.notEqual(initializer.tir.body, selected.tir.body);
    const indexed = sourceOccurrences(selected.tir, createAccount(limits));
    assert.equal(indexed.kind, "complete");
    for (const checkedWrite of checks.slice(0, writeChecks)) {
      const base = selected.mir.places[checkedWrite.place].base;
      assert.equal(base.kind, "checked");
      assert.equal(base.projection.kind, "index");
      assert.equal(indexed.value.get(checkedWrite.tir.node).tsonic.role, "assignment-target");
      assert.equal(selected.mir.blocks[checkedWrite.next].statements.some(row => row.kind === "assign" && row.place === checkedWrite.place), true);
    }
    assert.equal(checks.slice(writeChecks).every(check => indexed.value.get(check.tir.node)?.kind === "ElementAccessExpression"), true);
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
    if (writeProjection !== null) {
      const call = selected.mir.blocks.find(row => row.terminator.kind === "call" && row.terminator.callee.kind === "direct").terminator;
      const summary = result.value.index.summaries.find(row => row.key.kind === "body" &&
        row.key.execution.instance.body === call.callee.resolution.activation.body && row.key.execution.provided === 1);
      const [effect] = summary.parameters;
      assert.equal(effect.writes.kind, "complete");
      assert.equal(effect.writes.paths.length, 1);
      const projection = summary.arena.projections[effect.writes.paths[0]];
      assert.deepEqual([projection.parent, projection.projection.kind], [null, writeProjection]);
    }
  }
}


export async function checkSavedExtentReceivers() {
  const { sourceOccurrences } = await import("../../../packages/host/dist/analyses/body/source.js");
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
    const [declaration] = selected.tir.root.statements.nodes;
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
    assert.equal(access.kind, "ElementAccessExpression");
    assert.equal(access.expression.text, body.match(/\b(values|saved)\[i\]/u)?.[1]);
    const summary = result.value.index.summaries.find(row => row.key.kind === "body" && row.key.execution.provided === 0
      && sameInstance(row.key.execution.instance, copy.callee.instance));
    assert.ok(summary);
    const returned = summary.arena.origins[summary.result];
    const producer = summary.arena.producers[summary.arena.boundProducers[returned.producers[0]].producer];
    assert.deepEqual([returned.includesAbsence, returned.producers.length, producer.kind, producer.index, producer.path],
      [false, 1, "capture", 0, null]);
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
}

export async function checkCapturedFieldRefinement() {
  const { sourceOccurrences } = await import("../../../packages/host/dist/analyses/body/source.js");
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
  }
}


export async function checkNativeFieldRefinement() {
  const { sourceOccurrences } = await import("../../../packages/host/dist/analyses/body/source.js");
  const { sameInstance } = await import("../../../packages/host/dist/ir-types/index.js");
  const { analysisInput } = await import("./front/analysis-input.mjs");
  const { analyzeHostProgram } = await import("../../../packages/host/dist/pipeline/index.js");
  const { captureSourceBarrier } = await import("../../../packages/host/dist/pipeline/source-barrier.js");
  const { loadFrontFixture } = await import("./front/checked-module.mjs");
  const fixture = await loadFrontFixture();
  for (const writtenField of [null, "other", "flag"]) {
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
    const invocation = selected.mir.blocks.find(block => block.terminator.kind === "call" &&
      block.terminator.tir.node === call.expression.id);
    assert.ok(invocation);
    const effects = result.value.index.summaries.find(row =>
      row.key.kind === "body" && row.key.execution.instance.body === invocation.terminator.callee.resolution.activation.body);
    const paths = effects.parameters[0].writes.paths;
    assert.deepEqual(paths.map(path => effects.arena.projections[path].projection.member.decision.key.value),
      writtenField === null ? [] : [writtenField]);
  }
}
